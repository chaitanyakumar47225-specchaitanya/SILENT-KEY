/**
 * Silent Key — Message Retention & Ephemerality Engine
 * Handles client-side message expiration and retention policy display.
 * 
 * CORE ARCHITECTURAL RULE:
 * The retention timer MUST NOT start at message send time (createdAt).
 * The timer strictly begins when the recipient actually sees/reads the message (seenAt).
 */

export const DEFAULT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days default

export const RETENTION_OPTIONS = [
  { value: 30 * 1000, label: "30 seconds" },
  { value: 60 * 1000, label: "1 minute" },
  { value: 5 * 60 * 1000, label: "5 minutes" },
  { value: 60 * 60 * 1000, label: "1 hour" },
  { value: 24 * 60 * 60 * 1000, label: "24 hours" },
  { value: 7 * 24 * 60 * 60 * 1000, label: "7 days" }
];

/**
 * Computes expiration timestamp based on when the message was actually seen.
 * Before seenAt, a message MUST NOT expire.
 */
export function computeExpiryFromSeen(seenAtMs, customMs) {
  if (!seenAtMs) return null;
  const duration = typeof customMs === 'number' && customMs > 0 ? customMs : DEFAULT_RETENTION_MS;
  return new Date(seenAtMs + duration);
}

/**
 * Backwards-compatible helper for initial creation.
 * Returns null if not yet seen, or seenAt + duration.
 */
export function computeMessageExpiry(customMs, seenAtMs = null) {
  if (!seenAtMs) return null;
  const duration = typeof customMs === 'number' && customMs > 0 ? customMs : DEFAULT_RETENTION_MS;
  return new Date(seenAtMs + duration);
}

/**
 * Human-friendly duration label supporting seconds, minutes, hours, and days.
 */
export function formatRetentionLabel(ms) {
  if (!ms || ms >= 7 * 24 * 60 * 60 * 1000) return "7 days";
  if (ms >= 24 * 60 * 60 * 1000) {
    const days = Math.round(ms / (24 * 60 * 60 * 1000));
    return `${days} day${days === 1 ? '' : 's'}`;
  }
  if (ms >= 60 * 60 * 1000) {
    const hours = Math.round(ms / (60 * 60 * 1000));
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  if (ms >= 60 * 1000) {
    const mins = Math.round(ms / 60000);
    return `${mins} minute${mins === 1 ? '' : 's'}`;
  }
  const secs = Math.max(1, Math.round(ms / 1000));
  return `${secs} second${secs === 1 ? '' : 's'}`;
}

const retentionModule = {
  DEFAULT_RETENTION_MS,
  RETENTION_OPTIONS,
  computeExpiryFromSeen,
  computeMessageExpiry,
  formatRetentionLabel
};

export default retentionModule;

export function getMessageExpiry(customMs = DEFAULT_RETENTION_MS) {
  return new Date(Date.now() + (typeof customMs === "number" && customMs > 0 ? customMs : DEFAULT_RETENTION_MS));
}
