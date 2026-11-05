/**
 * Silent Key v14.11.20 — Platform & Group Moderation Engine
 * Provides deterministic user status evaluation, group admin message moderation,
 * report & one-time appeal schema validation, and anti-flood spam protection.
 */

export const ACTIVE_WINDOW_MS = 12 * 60 * 1000;
export const EDIT_WINDOW_MS = 15 * 60 * 1000;

export const MODERATION_REASONS = [
  "Harassment or bullying",
  "Spam or unsolicited messages",
  "Abusive or inappropriate content",
  "Impersonation or misleading identity",
  "Security concern",
  "Repeated rule violations",
  "Other"
];

export const SUSPEND_OPTIONS = [
  { label: "1 Hour", ms: 1000 * 60 * 60 },
  { label: "24 Hours", ms: 1000 * 60 * 60 * 24 },
  { label: "3 Days", ms: 1000 * 60 * 60 * 24 * 3 },
  { label: "7 Days", ms: 1000 * 60 * 60 * 24 * 7 },
  { label: "30 Days", ms: 1000 * 60 * 60 * 24 * 30 }
];

function extractMillis(val) {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val.toMillis === "function") return val.toMillis();
  if (typeof val.toDate === "function") return val.toDate().getTime();
  if (typeof val.seconds === "number") return val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1e6);
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Evaluates a user's live moderation and presence state.
 */
export function evaluateUserModerationStatus(userDoc, nowMs = Date.now()) {
  if (!userDoc || typeof userDoc !== "object") {
    return { blocked: false, suspended: false, active: false, allowed: false, label: "inactive" };
  }
  const blocked = userDoc.blocked === true;
  const suspendedUntilMs = extractMillis(userDoc.suspendedUntil);
  const suspended = !blocked && suspendedUntilMs > nowMs;
  const lastSeenMs = extractMillis(userDoc.lastSeen);
  const active = !blocked && !suspended && lastSeenMs > 0 && (nowMs - lastSeenMs < ACTIVE_WINDOW_MS);
  const allowed = !blocked && !suspended;
  const label = blocked ? "blocked" : suspended ? "suspended" : active ? "active" : "inactive";
  return {
    blocked,
    suspended,
    suspendedUntilMs: suspended ? suspendedUntilMs : 0,
    active,
    allowed,
    label
  };
}

/**
 * Determines whether an actor can edit or unsend/moderate a message in 1-to-1 or Group chat.
 * Group Admins and Group Owners can remove any non-unsent message in their group for moderation.
 */
export function canModerateGroupMessage(conversation, actorUid, message, nowMs = Date.now(), editWindowMs = EDIT_WINDOW_MS) {
  if (!actorUid || !message || message.unsent === true) {
    return { canEdit: false, canUnsend: false, isGroupAdminAction: false };
  }
  const isSender = message.senderId === actorUid;
  const createdMs = extractMillis(message.createdAt);
  const withinWindow = createdMs > 0 && (nowMs - createdMs) <= editWindowMs;

  const isGroup = conversation?.type === "group" || conversation?.isGroup === true;
  const admins = Array.isArray(conversation?.admins) ? conversation.admins : [];
  const isGroupAdmin = Boolean(
    isGroup && (conversation?.createdBy === actorUid || admins.includes(actorUid))
  );

  const canEdit = isSender && withinWindow;
  const canUnsend = (isSender && withinWindow) || isGroupAdmin;
  const isGroupAdminAction = !isSender && isGroupAdmin;

  return { canEdit, canUnsend, isGroupAdminAction };
}

/**
 * Validates a user report payload before submission.
 */
export function validateReportPayload(report) {
  if (!report || typeof report !== "object") {
    return { valid: false, error: "Invalid report object" };
  }
  if (!report.reporterId || typeof report.reporterId !== "string") {
    return { valid: false, error: "Missing reporterId" };
  }
  if (!report.conversationId || typeof report.conversationId !== "string") {
    return { valid: false, error: "Missing conversationId" };
  }
  if (!report.reason || typeof report.reason !== "string" || report.reason.trim().length < 3 || report.reason.length > 200) {
    return { valid: false, error: "Invalid report reason" };
  }
  if (report.note !== undefined && report.note !== null) {
    if (typeof report.note !== "string" || report.note.length > 1000) {
      return { valid: false, error: "Report note exceeds 1000 characters" };
    }
  }
  if (report.status && report.status !== "pending") {
    return { valid: false, error: "Initial report status must be pending" };
  }
  return { valid: true, error: null };
}

/**
 * Validates a one-time moderation appeal against the active moderation action.
 */
export function validateAppealSubmission(appeal, moderationAction, existingAppeal = null) {
  if (existingAppeal) {
    return { valid: false, error: "An appeal has already been submitted for this moderation action" };
  }
  if (!appeal || typeof appeal !== "object") {
    return { valid: false, error: "Invalid appeal payload" };
  }
  if (!moderationAction || moderationAction.status !== "active") {
    return { valid: false, error: "Moderation action is not active" };
  }
  if (!appeal.actionId || appeal.actionId !== moderationAction.actionId) {
    return { valid: false, error: "Mismatched actionId" };
  }
  if (!appeal.userId || appeal.userId !== moderationAction.userId) {
    return { valid: false, error: "Appeal userId does not match moderated user" };
  }
  const msg = typeof appeal.message === "string" ? appeal.message.trim() : "";
  if (msg.length < 20 || msg.length > 1000) {
    return { valid: false, error: "Appeal message must be between 20 and 1000 characters" };
  }
  if (appeal.status !== "pending" || appeal.reviewedAt !== null || appeal.reviewedBy !== null || appeal.adminResponse !== "") {
    return { valid: false, error: "Invalid initial appeal state" };
  }
  return { valid: true, error: null };
}

/**
 * Sliding-window flood guard to prevent automated message spam bursts.
 */
export function checkMessageFloodGuard(recentTimestamps = [], nowMs = Date.now(), windowMs = 10000, maxMessages = 15) {
  const cutoff = nowMs - windowMs;
  const active = recentTimestamps.filter((ts) => typeof ts === "number" && ts > cutoff && ts <= nowMs + 1000);
  if (active.length >= maxMessages) {
    return { allowed: false, countInWindow: active.length, retryAfterMs: Math.max(250, active[0] + windowMs - nowMs) };
  }
  return { allowed: true, countInWindow: active.length + 1, retryAfterMs: 0 };
}
