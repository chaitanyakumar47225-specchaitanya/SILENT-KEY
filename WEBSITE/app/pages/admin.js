import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { doc, getDoc, updateDoc, setDoc, collection, getDocs, deleteDoc, query, where, writeBatch, Timestamp, serverTimestamp, limit, } from "firebase/firestore";
import { db, auth } from "../firebase.js";
import withTimeout from "../utils/withTimeout.js";
import Avatar from "../components/Avatar.js";
import Toast from "../components/Toast.js";
import ConfirmModal from "../components/ConfirmModal.js";
import { normalizeSkId, isValidSkId } from "../utils/skid.js";
import { toMillis, formatDateTime, formatMessageDateTime } from "../utils/time.js";
import { firebaseErrorCode } from "../utils/firebaseError.js";
const ACTIVE_WINDOW_MS = 12 * 60 * 1000;
const MESSAGE_RETENTION_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const MESSAGE_RETENTION_MS = MESSAGE_RETENTION_DAYS * DAY_MS;
function zeroUnreadForParticipants(participants = []) {
    return Object.fromEntries([...new Set((participants || []).filter(Boolean))].map((participantUid) => [participantUid, 0]));
}
function previewTextForMessage(message) {
    if (!message)
        return "";
    return message.unsent ? "Message unsent" : (message.text || "");
}
function sortMessagesNewestFirst(messages) {
    return [...messages].sort((a, b) => {
        const timeDiff = toMillis(b.createdAt) - toMillis(a.createdAt);
        return timeDiff || b.id.localeCompare(a.id);
    });
}
function isPastMessageRetention(message, nowMs = Date.now()) {
    const expiresAtMs = toMillis(message?.expiresAt);
    if (expiresAtMs)
        return expiresAtMs <= nowMs;
    const createdAtMs = toMillis(message?.createdAt);
    return Boolean(createdAtMs && createdAtMs + MESSAGE_RETENTION_MS <= nowMs);
}
async function loadConversationMessages(conversationId) {
    const messagesQuery = query(collection(db, "messages"), where("conversationId", "==", conversationId));
    const snap = await withTimeout(getDocs(messagesQuery), 30000, "conversation summary rebuild");
    return sortMessagesNewestFirst(snap.docs.map((messageDoc) => ({ id: messageDoc.id, ...messageDoc.data() })));
}
function unreadCountsFromMessages(conversation, messages) {
    const unread = zeroUnreadForParticipants(conversation?.participants || []);
    for (const participantUid of conversation?.participants || []) {
        const readAtMs = toMillis(conversation?.readAt?.[participantUid]);
        unread[participantUid] = messages.reduce((count, message) => {
            if (message.senderId === participantUid)
                return count;
            if (Array.isArray(message.deletedFor) && message.deletedFor.includes(participantUid))
                return count;
            const createdAtMs = toMillis(message.createdAt);
            return createdAtMs > readAtMs ? count + 1 : count;
        }, 0);
    }
    return unread;
}
/**
 * Rebuilds conversation-card metadata after admin or maintenance deletion.
 * The conversation document is deliberately preserved, even when zero
 * messages remain. A small retry avoids overwriting a message that arrived
 * while the cleanup query was running.
 */
async function rebuildConversationSummary(conversationId, removedMessageIds = []) {
    const removedIds = new Set(removedMessageIds);
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const remainingMessages = await loadConversationMessages(conversationId);
        const conversationRef = doc(db, "conversations", conversationId);
        const conversationSnap = await withTimeout(getDoc(conversationRef), 10000, "conversation summary metadata");
        if (!conversationSnap.exists()) {
            return { exists: false, remainingCount: remainingMessages.length, patch: null };
        }
        const conversation = conversationSnap.data();
        const remainingIds = new Set(remainingMessages.map((message) => message.id));
        const currentLastMessageId = conversation.lastMessageId || "";
        const concurrentMessageDetected = Boolean(currentLastMessageId
            && !removedIds.has(currentLastMessageId)
            && !remainingIds.has(currentLastMessageId));
        if (concurrentMessageDetected) {
            if (attempt === 0)
                continue;
            return {
                exists: true,
                remainingCount: remainingMessages.length,
                patch: null,
                skippedForConcurrentMessage: true,
            };
        }
        const activeMessages = remainingMessages.filter((message) => !isPastMessageRetention(message));
        const latest = activeMessages[0] || null;
        const patch = latest
            ? {
                lastMessage: previewTextForMessage(latest),
                lastMessageAt: latest.createdAt || null,
                lastMessageId: latest.id,
                lastSenderId: latest.senderId || "",
                unread: unreadCountsFromMessages(conversation, activeMessages),
            }
            : {
                lastMessage: "",
                lastMessageAt: null,
                lastMessageId: "",
                lastSenderId: "",
                unread: zeroUnreadForParticipants(conversation.participants || []),
            };
        await withTimeout(updateDoc(conversationRef, patch), 15000, "conversation summary update");
        return { exists: true, remainingCount: remainingMessages.length, patch };
    }
    return { exists: true, remainingCount: 0, patch: null };
}
let expiredCleanupPromise = null;
/**
 * Deletes one bounded batch of expired messages and then repairs every
 * affected conversation preview. The shared promise prevents the automatic
 * admin-open check and a manual click from racing each other.
 */
function runExpiredMessageCleanupBatch() {
    if (expiredCleanupPromise)
        return expiredCleanupPromise;
    expiredCleanupPromise = (async () => {
        const expiredQuery = query(collection(db, "messages"), where("expiresAt", "<=", Timestamp.now()), limit(250));
        const snap = await withTimeout(getDocs(expiredQuery), 30000, "expired message cleanup scan");
        const batch = writeBatch(db);
        const removedByConversation = new Map();
        let scanned = 0;
        let deleted = 0;
        for (const messageDoc of snap.docs) {
            scanned += 1;
            const message = messageDoc.data();
            const conversationId = message.conversationId || "";
            if (conversationId) {
                const removedIds = removedByConversation.get(conversationId) || [];
                removedIds.push(messageDoc.id);
                removedByConversation.set(conversationId, removedIds);
            }
            batch.delete(messageDoc.ref);
            deleted += 1;
        }
        if (deleted > 0)
            await batch.commit();
        let summariesUpdated = 0;
        let summariesSkipped = 0;
        for (const [conversationId, removedIds] of removedByConversation.entries()) {
            try {
                const summary = await rebuildConversationSummary(conversationId, removedIds);
                if (summary?.patch)
                    summariesUpdated += 1;
                else
                    summariesSkipped += 1;
            }
            catch (summaryError) {
                summariesSkipped += 1;
                console.error("Conversation preview repair failed:", conversationId, summaryError);
            }
        }
        return {
            scanned,
            deleted,
            conversationsChecked: removedByConversation.size,
            summariesUpdated,
            summariesSkipped,
        };
    })();
    return expiredCleanupPromise.finally(() => {
        expiredCleanupPromise = null;
    });
}
const SUSPEND_OPTIONS = [
    { label: "1 Hour", ms: 1000 * 60 * 60 },
    { label: "24 Hours", ms: 1000 * 60 * 60 * 24 },
    { label: "3 Days", ms: 1000 * 60 * 60 * 24 * 3 },
    { label: "7 Days", ms: 1000 * 60 * 60 * 24 * 7 },
    { label: "30 Days", ms: 1000 * 60 * 60 * 24 * 30 },
];
const MODERATION_REASONS = [
    "Harassment or bullying",
    "Spam or unsolicited messages",
    "Abusive or inappropriate content",
    "Impersonation or misleading identity",
    "Security concern",
    "Repeated rule violations",
    "Other",
];
function buildModerationAction({ actionRef, target, actionType, reason, note, suspendedUntil = null }) {
    return {
        userId: target._docId || target.uid,
        userSkid: target.skid || "",
        userNickname: target.nickname || "",
        actionType,
        reason,
        note: note.trim(),
        suspendedUntil,
        status: "active",
        createdAt: serverTimestamp(),
        createdBy: auth.currentUser?.uid || "admin",
        createdByEmail: auth.currentUser?.email || "admin",
        actionId: actionRef.id,
    };
}
export default function Admin() {
    const [tab, setTab] = useState("users"); // users | announcement | chats | reports | reviews | appeals | maintenance
    useEffect(() => {
        // Run one real server cleanup whenever the admin panel opens, regardless
        // of which tab is selected. Errors stay in the console so admin access is
        // never blocked by a temporary cleanup failure.
        runExpiredMessageCleanupBatch().catch((err) => {
            console.error("Automatic admin-open message cleanup failed:", err);
        });
    }, []);
    return (_jsxs("div", { className: "admin-page", children: [_jsx("div", { className: "admin-page-title", children: "Admin Panel" }), _jsxs("div", { className: "admin-page-sub", children: ["Signed in as ", auth.currentUser?.email] }), _jsx("div", { className: "admin-warning", children: "\u26A0\uFE0F Actions here are server-enforced via Firestore rules and apply immediately." }), _jsxs("div", { className: "admin-tabs", children: [_jsx("button", { className: `admin-tab-btn ${tab === "users" ? "active" : ""}`, onClick: () => setTab("users"), children: "\uD83D\uDC64 Users" }), _jsx("button", { className: `admin-tab-btn ${tab === "announcement" ? "active" : ""}`, onClick: () => setTab("announcement"), children: "\uD83D\uDCE2 Announcement" }), _jsx("button", { className: `admin-tab-btn ${tab === "chats" ? "active" : ""}`, onClick: () => setTab("chats"), children: "\uD83D\uDCAC Conversations" }), _jsx("button", { className: `admin-tab-btn ${tab === "reports" ? "active" : ""}`, onClick: () => setTab("reports"), children: "\uD83D\uDEA9 Reports" }), _jsx("button", { className: `admin-tab-btn ${tab === "reviews" ? "active" : ""}`, onClick: () => setTab("reviews"), children: "\u2B50 Reviews" }), _jsx("button", { className: `admin-tab-btn ${tab === "appeals" ? "active" : ""}`, onClick: () => setTab("appeals"), children: "\u2696\uFE0F Appeals" }), _jsx("button", { className: `admin-tab-btn ${tab === "maintenance" ? "active" : ""}`, onClick: () => setTab("maintenance"), children: "\uD83E\uDDF9 Maintenance" })] }), tab === "users" && _jsx(UsersTab, {}), tab === "announcement" && _jsx(AnnouncementTab, {}), tab === "chats" && _jsx(ChatsTab, {}), tab === "reports" && _jsx(ReportsTab, {}), tab === "reviews" && _jsx(ReviewsTab, {}), tab === "appeals" && _jsx(AppealsTab, {}), tab === "maintenance" && _jsx(MaintenanceTab, {})] }));
}

const ANNOUNCEMENT_TYPES = ["info", "success", "warning", "danger"];
function AnnouncementTab() {
    const [message, setMessage] = useState("");
    const [type, setType] = useState("info");
    const [enabled, setEnabled] = useState(true);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState(null);
    const announcementRef = doc(db, "appConfig", "announcement");
    const loadAnnouncement = async () => {
        setLoading(true);
        try {
            const snap = await withTimeout(getDoc(announcementRef), 10000, "announcement load");
            if (snap.exists()) {
                const data = snap.data() || {};
                const loadedType = String(data.type || "info").toLowerCase();
                setMessage(String(data.message || "").slice(0, 500));
                setType(ANNOUNCEMENT_TYPES.includes(loadedType) ? loadedType : "info");
                setEnabled(data.enabled === true);
            }
            else {
                setMessage("");
                setType("info");
                setEnabled(false);
            }
        }
        catch (err) {
            console.error("Announcement load failed:", err);
            setToast({ type: "error", message: "Could not load the announcement." });
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        loadAnnouncement();
    }, []);
    const saveAnnouncement = async (nextEnabled = enabled) => {
        if (saving)
            return;
        const cleanMessage = message.replace(/\s+/g, " ").trim();
        if (nextEnabled && !cleanMessage) {
            setToast({ type: "error", message: "Enter a message before enabling the announcement." });
            return;
        }
        if (cleanMessage.length > 500) {
            setToast({ type: "error", message: "Announcement must be 500 characters or fewer." });
            return;
        }
        if (!ANNOUNCEMENT_TYPES.includes(type)) {
            setToast({ type: "error", message: "Select a valid announcement type." });
            return;
        }
        setSaving(true);
        try {
            await withTimeout(setDoc(announcementRef, {
                enabled: nextEnabled,
                message: cleanMessage,
                type,
            }), 15000, "announcement save");
            setMessage(cleanMessage);
            setEnabled(nextEnabled);
            setToast({
                type: "success",
                message: nextEnabled ? "Announcement saved and enabled." : "Announcement disabled.",
            });
        }
        catch (err) {
            console.error("Announcement save failed:", err);
            setToast({
                type: "error",
                message: firebaseErrorCode(err) === "permission-denied"
                    ? "Firestore rules denied this change. Publish the V5.5 rules included with this build."
                    : (err.message || "Could not save the announcement."),
            });
        }
        finally {
            setSaving(false);
        }
    };
    if (loading)
        return _jsx("div", { className: "loading-center admin-tab-loading", children: _jsx("div", { className: "spinner" }) });
    const previewMessage = message.replace(/\s+/g, " ").trim();
    return (_jsxs("div", { className: "admin-announcement-card", children: [
        _jsx("div", { className: "admin-section-label", children: "App Announcement" }),
        _jsx("p", { className: "admin-announcement-help", children: "This message appears live inside the signed-in Silent Key app. Changes are stored in Firestore, so GitHub and redeployment are not required." }),
        _jsxs("div", { className: "admin-announcement-grid", children: [
            _jsxs("div", { children: [
                _jsx("label", { htmlFor: "announcement-type", children: "Type" }),
                _jsxs("select", { id: "announcement-type", value: type, disabled: saving, onChange: (event) => setType(event.target.value), children: [
                    _jsx("option", { value: "info", children: "Info" }),
                    _jsx("option", { value: "success", children: "Success" }),
                    _jsx("option", { value: "warning", children: "Warning" }),
                    _jsx("option", { value: "danger", children: "Danger" }),
                ] }),
            ] }),
            _jsxs("label", { className: "admin-announcement-toggle", children: [
                _jsx("input", { type: "checkbox", checked: enabled, disabled: saving, onChange: (event) => setEnabled(event.target.checked) }),
                _jsx("span", { children: enabled ? "Enabled" : "Disabled" }),
            ] }),
        ] }),
        _jsx("label", { htmlFor: "announcement-message", children: "Message" }),
        _jsx("textarea", { id: "announcement-message", value: message, disabled: saving, maxLength: 500, rows: 5, placeholder: "Write the announcement shown to signed-in users…", onChange: (event) => setMessage(event.target.value) }),
        _jsxs("div", { className: "admin-announcement-meta", children: [
            _jsx("span", { children: enabled ? "Visible after saving" : "Hidden after saving" }),
            _jsxs("span", { children: [message.length, "/500"] }),
        ] }),
        _jsx("div", { className: "admin-section-label", children: "Preview" }),
        _jsxs("div", { className: `announcement-bar announcement-${type} admin-announcement-preview`, children: [
            _jsx("div", { className: "announcement-icon", children: "📢" }),
            _jsx("div", { className: "announcement-text", children: previewMessage || "Your announcement preview appears here." }),
        ] }),
        _jsxs("div", { className: "admin-action-row", children: [
            _jsx("button", { type: "button", disabled: saving || (enabled && !previewMessage), onClick: () => saveAnnouncement(enabled), children: saving ? "Saving…" : "Save Announcement" }),
            _jsx("button", { type: "button", className: "warning", disabled: saving || !enabled, onClick: () => saveAnnouncement(false), children: "Disable" }),
            _jsx("button", { type: "button", className: "ghost", disabled: saving, onClick: loadAnnouncement, children: "Reload" }),
        ] }),
        toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) }),
    ] }));
}

/* ════════════════════════════════════════════════════════════
   USERS TAB — search by UID or SK-ID, block/suspend, edit SK-ID
   ════════════════════════════════════════════════════════════ */
function UsersTab() {
    const [searchVal, setSearchVal] = useState("");
    const [searching, setSearching] = useState(false);
    const [user, setUser] = useState(null); // { uid, ...userData }
    const [newSkid, setNewSkid] = useState("");
    const [savingSkid, setSavingSkid] = useState(false);
    const [toast, setToast] = useState(null);
    const [confirmAction, setConfirmAction] = useState(null); // { title, body, confirmText, run, danger }
    const [suspendPicker, setSuspendPicker] = useState(false);
    const [moderationReason, setModerationReason] = useState("");
    const [moderationNote, setModerationNote] = useState("");
    const [allUsers, setAllUsers] = useState([]);
    const [loadingUsers, setLoadingUsers] = useState(true);
    // Single source of truth for a user's status — inactive users are no longer
    // mislabeled as active just because they are not blocked/suspended.
    const getStatus = (u) => {
        const blocked = u.blocked === true;
        const suspended = toMillis(u.suspendedUntil) > Date.now();
        const lastSeenMs = toMillis(u.lastSeen);
        const active = !blocked && !suspended && Boolean(lastSeenMs) && Date.now() - lastSeenMs < ACTIVE_WINDOW_MS;
        return {
            blocked,
            suspended,
            active,
            label: blocked ? "blocked" : suspended ? "suspended" : active ? "active" : "inactive",
        };
    };
    useEffect(() => {
        const loadAllUsers = async () => {
            try {
                const snap = await withTimeout(getDocs(collection(db, "users")), 10000, "user list load");
                const arr = [];
                snap.forEach((d) => arr.push({ ...d.data(), uid: d.id, _docId: d.id }));
                arr.sort((a, b) => toMillis(b.lastSeen) - toMillis(a.lastSeen));
                setAllUsers(arr);
            }
            catch (err) {
                console.error(err);
            }
            setLoadingUsers(false);
        };
        loadAllUsers();
    }, []);
    const totalUsers = allUsers.length;
    const activeUsers = allUsers.filter((u) => getStatus(u).active).length;
    const openUserFromList = (u) => {
        setUser(u);
        setNewSkid(u.skid || "");
        setSearchVal(u.skid || u.uid);
        setModerationReason("");
        setModerationNote("");
    };
    const search = async () => {
        const val = searchVal.trim();
        if (!val) {
            setToast({ type: "error", message: "Enter a UID or SK-ID to search." });
            return;
        }
        setSearching(true);
        setUser(null);
        try {
            let uid = val;
            const maybeSkid = normalizeSkId(val);
            if (isValidSkId(maybeSkid)) {
                const skidRef = doc(db, "skids", maybeSkid);
                const skidSnap = await withTimeout(getDoc(skidRef), 10000, "SK-ID lookup");
                if (skidSnap.exists()) {
                    uid = skidSnap.data().uid;
                }
                else {
                    // Repair legacy users whose profile has an SK-ID but whose index doc
                    // was never created or was accidentally removed.
                    const fallbackQuery = query(collection(db, "users"), where("skid", "==", maybeSkid), limit(2));
                    const fallbackSnap = await withTimeout(getDocs(fallbackQuery), 10000, "SK-ID fallback lookup");
                    if (fallbackSnap.empty) {
                        setToast({ type: "error", message: "No user found with that SK-ID." });
                        return;
                    }
                    uid = fallbackSnap.docs[0].id;
                    await setDoc(skidRef, { uid, skid: maybeSkid });
                }
            }
            let userSnap = await withTimeout(getDoc(doc(db, "users", uid)), 10000, "user lookup");
            if (!userSnap.exists() && isValidSkId(maybeSkid)) {
                const fallbackQuery = query(collection(db, "users"), where("skid", "==", maybeSkid), limit(2));
                const fallbackSnap = await withTimeout(getDocs(fallbackQuery), 10000, "stale SK-ID recovery");
                if (!fallbackSnap.empty) {
                    uid = fallbackSnap.docs[0].id;
                    userSnap = fallbackSnap.docs[0];
                    await setDoc(doc(db, "skids", maybeSkid), { uid, skid: maybeSkid });
                }
            }
            if (!userSnap.exists()) {
                setToast({ type: "error", message: "No user found with that UID." });
                return;
            }
            const data = userSnap.data();
            setUser({ ...data, uid, _docId: uid });
            setNewSkid(data.skid || "");
            setModerationReason("");
            setModerationNote("");
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Search failed. Please try again." });
        }
        finally {
            setSearching(false);
        }
    };
    const refreshUser = async () => {
        if (!user)
            return;
        const snap = await withTimeout(getDoc(doc(db, "users", user._docId || user.uid)), 10000, "user refresh");
        if (snap.exists()) {
            const targetUid = user._docId || user.uid;
            const fresh = { ...snap.data(), uid: targetUid, _docId: targetUid };
            setUser(fresh);
            // Keep the full list + stats in sync without a full reload
            setAllUsers((list) => list.map((u) => (u.uid === fresh.uid ? fresh : u)));
        }
    };
    /* ── SK-ID change ──────────────────────────────────────── */
    const saveNewSkid = async () => {
        const cleaned = normalizeSkId(newSkid);
        const targetUid = user?._docId || user?.uid;
        let oldSkid = normalizeSkId(user?.skid || "");
        if (!cleaned || !targetUid || cleaned === oldSkid)
            return;
        if (!isValidSkId(cleaned)) {
            setToast({ type: "error", message: "SK-ID must look like SK-ABC123." });
            return;
        }
        setSavingSkid(true);
        let stage = "checking the target user";
        let newMappingCreated = false;
        let cleanupWarning = false;
        try {
            const userRef = doc(db, "users", targetUid);
            const newSkidRef = doc(db, "skids", cleaned);
            const targetUserSnap = await withTimeout(getDoc(userRef), 10000, "target user verification");
            if (!targetUserSnap.exists()) {
                throw new Error(`Target user document does not exist: users/${targetUid}`);
            }
            // Use the server value in case the admin list was loaded before another
            // change was made in a different tab or session.
            oldSkid = normalizeSkId(targetUserSnap.data()?.skid || oldSkid);
            stage = "checking SK-ID availability";
            const existingNewMapping = await withTimeout(getDoc(newSkidRef), 10000, "SK-ID availability check");
            if (existingNewMapping.exists() && existingNewMapping.data()?.uid !== targetUid) {
                setToast({ type: "error", message: "That SK-ID is already assigned to another user." });
                return;
            }
            // Perform each write separately so failures identify the exact denied path.
            // This also avoids one legacy alias cancelling the whole change.
            stage = `writing skids/${cleaned}`;
            await withTimeout(setDoc(newSkidRef, { uid: targetUid, skid: cleaned }), 15000, "new SK-ID mapping write");
            newMappingCreated = !existingNewMapping.exists();
            stage = `updating users/${targetUid}`;
            await withTimeout(updateDoc(userRef, { skid: cleaned }), 15000, "user SK-ID write");
            stage = "verifying the update";
            const [verifiedUser, verifiedMapping] = await Promise.all([
                getDoc(userRef),
                getDoc(newSkidRef),
            ]);
            if (!verifiedUser.exists()
                || verifiedUser.data()?.skid !== cleaned
                || !verifiedMapping.exists()
                || verifiedMapping.data()?.uid !== targetUid) {
                throw new Error("Firestore did not return the expected SK-ID after writing.");
            }
            if (oldSkid && oldSkid !== cleaned) {
                stage = `cleaning old mapping ${oldSkid}`;
                try {
                    const oldRef = doc(db, "skids", oldSkid);
                    const oldSnap = await getDoc(oldRef);
                    // Never delete an alias if it has already been reassigned elsewhere.
                    if (oldSnap.exists() && oldSnap.data()?.uid === targetUid) {
                        await deleteDoc(oldRef);
                    }
                }
                catch (cleanupError) {
                    console.warn("Old SK-ID cleanup failed:", cleanupError);
                    cleanupWarning = true;
                }
            }
            setUser((current) => ({ ...current, uid: targetUid, _docId: targetUid, skid: cleaned }));
            setAllUsers((list) => list.map((item) => (item._docId || item.uid) === targetUid
                ? { ...item, uid: targetUid, _docId: targetUid, skid: cleaned }
                : item));
            setNewSkid(cleaned);
            setToast({
                type: cleanupWarning ? "info" : "success",
                message: cleanupWarning
                    ? `SK-ID changed to ${cleaned}, but the old alias could not be removed.`
                    : `SK-ID changed to ${cleaned}.`,
            });
        }
        catch (err) {
            console.error(`SK-ID change failed while ${stage}:`, err);
            // Roll back only the fresh mapping we created. Never remove a mapping
            // that existed before this operation.
            if (newMappingCreated) {
                try {
                    await deleteDoc(doc(db, "skids", cleaned));
                }
                catch (rollbackError) {
                    console.warn("SK-ID rollback failed:", rollbackError);
                }
            }
            const code = firebaseErrorCode(err);
            setToast({
                type: "error",
                message: `SK-ID update failed while ${stage} (${code}).`,
            });
        }
        finally {
            setSavingSkid(false);
        }
    };
    /* ── Moderation actions with user-visible reason + one appeal ── */
    const applyModeration = async (actionType, suspendedUntil = null) => {
        if (!user)
            return false;
        if (!moderationReason) {
            setToast({ type: "error", message: "Choose a moderation reason first." });
            return false;
        }
        try {
            const targetUid = user._docId || user.uid;
            const actionRef = doc(collection(db, "moderationActions"));
            const action = buildModerationAction({
                actionRef,
                target: user,
                actionType,
                reason: moderationReason,
                note: moderationNote,
                suspendedUntil,
            });
            const batch = writeBatch(db);
            batch.set(actionRef, action);
            batch.update(doc(db, "users", targetUid), {
                blocked: actionType === "block",
                suspendedUntil: actionType === "suspension" ? suspendedUntil : null,
                moderationActionId: actionRef.id,
                moderationActionType: actionType,
                moderationReason,
                moderationNote: moderationNote.trim(),
                moderationCreatedAt: serverTimestamp(),
            });
            await batch.commit();
            setModerationReason("");
            setModerationNote("");
            await refreshUser();
            setToast({
                type: "success",
                message: actionType === "block" ? "User blocked with a recorded reason." : "User suspended with a recorded reason.",
            });
            return true;
        }
        catch (err) {
            console.error("Moderation action failed:", err);
            setToast({ type: "error", message: `Moderation failed (${firebaseErrorCode(err)}).` });
            return false;
        }
    };
    const block = async () => {
        await applyModeration("block", null);
        setConfirmAction(null);
    };
    const clearModeration = async (successMessage) => {
        if (!user)
            return;
        try {
            const targetUid = user._docId || user.uid;
            const actionId = user.moderationActionId || "";
            const batch = writeBatch(db);
            batch.update(doc(db, "users", targetUid), {
                blocked: false,
                suspendedUntil: null,
                moderationActionId: null,
                moderationActionType: null,
                moderationReason: null,
                moderationNote: null,
                moderationCreatedAt: null,
            });
            if (actionId) {
                batch.set(doc(db, "moderationActions", actionId), {
                    status: "lifted",
                    resolvedAt: serverTimestamp(),
                    resolvedBy: auth.currentUser?.uid || "admin",
                }, { merge: true });
            }
            await batch.commit();
            await refreshUser();
            setToast({ type: "success", message: successMessage });
        }
        catch (err) {
            console.error("Moderation clear failed:", err);
            setToast({ type: "error", message: `Could not restore access (${firebaseErrorCode(err)}).` });
        }
        setConfirmAction(null);
    };
    const unblock = async () => clearModeration("User unblocked.");
    const suspend = async (ms) => {
        const until = Timestamp.fromMillis(Date.now() + ms);
        const applied = await applyModeration("suspension", until);
        if (applied)
            setSuspendPicker(false);
    };
    const unsuspend = async () => clearModeration("Suspension lifted.");
    const isBlocked = user?.blocked === true;
    const suspendedUntilMs = user?.suspendedUntil?.toDate
        ? user.suspendedUntil.toDate().getTime()
        : user?.suspendedUntil;
    const isSuspended = Boolean(suspendedUntilMs && suspendedUntilMs > Date.now());
    const status = user ? getStatus(user) : { label: "inactive", active: false };
    const statusLabel = status.label;
    return (_jsxs("div", { children: [_jsxs("div", { className: "admin-search-bar", children: [_jsx("input", { value: searchVal, onChange: (e) => setSearchVal(e.target.value), onKeyDown: (e) => e.key === "Enter" && search(), placeholder: "Enter SK-ID (SK-AAA111), AAA111, or Firebase UID" }), _jsx("button", { onClick: search, disabled: searching, children: searching ? "Searching…" : "Search" })] }), _jsxs("div", { className: "admin-stats-row", children: [_jsxs("div", { className: "admin-stat-card", children: [_jsx("div", { className: "admin-stat-value", children: loadingUsers ? "…" : totalUsers }), _jsx("div", { className: "admin-stat-label", children: "Total Users" })] }), _jsxs("div", { className: "admin-stat-card", children: [_jsx("div", { className: "admin-stat-value admin-stat-active", children: loadingUsers ? "…" : activeUsers }), _jsx("div", { className: "admin-stat-label", children: "Active Recently" })] })] }), _jsxs("div", { className: "admin-section-label", children: ["All Users (", loadingUsers ? "…" : totalUsers, ")"] }), _jsx("div", { className: "admin-userlist-wrap", children: loadingUsers ? (_jsx("div", { className: "admin-empty-row", children: "Loading users\u2026" })) : allUsers.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No users have signed up yet." })) : (allUsers.map((u) => {
                    const status = getStatus(u);
                    return (_jsxs("div", { className: "admin-userlist-row", onClick: () => openUserFromList(u), children: [_jsx(Avatar, { photoURL: u.photoURL, nickname: u.nickname, size: 36, online: status.active }), _jsxs("div", { className: "admin-userlist-info", children: [_jsx("div", { className: "admin-userlist-name", children: u.nickname || "(no name)" }), _jsx("div", { className: "admin-userlist-skid", children: u.skid || u.uid.slice(0, 10) }), _jsxs("div", { className: "admin-userlist-meta", children: ["Last seen: ", formatDateTime(u.lastSeen)] }), _jsxs("div", { className: "admin-userlist-meta", children: ["Last login: ", formatDateTime(u.lastLogin)] })] }), _jsxs("span", { className: `status-pill ${status.label}`, children: [status.label === "active" && "● Active", status.label === "inactive" && "○ Inactive", status.label === "blocked" && "⛔ Blocked", status.label === "suspended" && "⏸ Suspended"] })] }, u.uid));
                })) }), _jsx("div", { className: "admin-section-label", children: "Look Up a Specific User" }), user && (_jsxs("div", { className: "admin-user-card", children: [_jsxs("div", { className: "admin-user-header", children: [_jsx(Avatar, { photoURL: user.photoURL, nickname: user.nickname, size: 56 }), _jsxs("div", { className: "admin-user-details", children: [_jsx("div", { className: "admin-user-name", children: user.nickname || "(no name)" }), _jsx("div", { className: "admin-user-email", children: user.email || "—" }), _jsx("div", { className: "admin-user-uid", children: user.uid })] }), _jsxs("span", { className: `status-pill ${statusLabel}`, children: [statusLabel === "active" && "● Active", statusLabel === "inactive" && "○ Inactive", statusLabel === "blocked" && "⛔ Blocked", statusLabel === "suspended" && "⏸ Suspended"] })] }), isSuspended && (_jsxs("div", { className: "admin-suspend-note", children: ["Suspended until ", new Date(suspendedUntilMs).toLocaleString()] })), _jsxs("div", { className: "admin-user-meta-grid", children: [_jsxs("div", { children: [_jsx("strong", { children: "Last seen:" }), " ", formatDateTime(user.lastSeen)] }), _jsxs("div", { children: [_jsx("strong", { children: "Last login:" }), " ", formatDateTime(user.lastLogin)] })] }), _jsx("div", { className: "admin-section-label", children: "SK-ID" }), _jsxs("div", { className: "admin-skid-edit", children: [_jsx("input", { value: newSkid, onChange: (e) => setNewSkid(e.target.value.toUpperCase().replace(/\s+/g, "")), onBlur: () => setNewSkid((v) => normalizeSkId(v)), maxLength: 9 }), _jsx("button", { onClick: saveNewSkid, disabled: savingSkid || newSkid.trim().toUpperCase() === user.skid, children: savingSkid ? "Saving…" : "Update" })] }), _jsx("div", { className: "admin-section-label", children: "Moderation" }), (isBlocked || isSuspended) && (_jsxs("div", { className: "admin-moderation-current", children: [_jsxs("div", { children: [_jsx("strong", { children: "Current reason:" }), " ", user.moderationReason || "Not recorded"] }), user.moderationNote && _jsxs("div", { children: [_jsx("strong", { children: "Details:" }), " ", user.moderationNote] }), user.moderationActionId && _jsxs("div", { children: [_jsx("strong", { children: "Action ID:" }), " ", user.moderationActionId] })] })), !isBlocked && !isSuspended && (_jsxs("div", { className: "admin-moderation-form", children: [_jsx("label", { htmlFor: "moderation-reason", children: "Reason shown to the user" }), _jsxs("select", { id: "moderation-reason", value: moderationReason, onChange: (e) => setModerationReason(e.target.value), children: [_jsx("option", { value: "", children: "Choose a reason\u2026" }), MODERATION_REASONS.map((reason) => _jsx("option", { value: reason, children: reason }, reason))] }), _jsx("label", { htmlFor: "moderation-note", children: "Additional details (optional)" }), _jsx("textarea", { id: "moderation-note", value: moderationNote, onChange: (e) => setModerationNote(e.target.value), maxLength: 500, placeholder: "A short explanation the user will see\u2026" }), _jsxs("div", { className: "appeal-counter", children: [moderationNote.length, "/500"] })] })), _jsxs("div", { className: "admin-action-row", children: [!isBlocked && !isSuspended && (_jsx("button", { className: "danger", disabled: !moderationReason, onClick: () => setConfirmAction({
                                    title: "Block this user permanently?",
                                    body: `${user.nickname} will be immediately and permanently denied access to Silent Key, enforced at the database level. You can unblock them later if needed.`,
                                    confirmText: "Block Permanently",
                                    danger: true,
                                    run: block,
                                }), children: "\u26D4 Block (Permanent)" })), isBlocked && (_jsx("button", { className: "success", onClick: () => setConfirmAction({
                                    title: "Unblock this user?",
                                    body: `${user.nickname} will regain full access to Silent Key immediately.`,
                                    confirmText: "Unblock",
                                    danger: false,
                                    run: unblock,
                                }), children: "\u2705 Unblock" })), !isSuspended && !isBlocked && (_jsx("button", { className: "warning", disabled: !moderationReason, onClick: () => setSuspendPicker(true), children: "\u23F8 Suspend (Temporary)" })), isSuspended && (_jsx("button", { className: "success", onClick: () => setConfirmAction({
                                    title: "Lift this suspension?",
                                    body: `${user.nickname} will regain access to Silent Key immediately instead of waiting for the suspension to expire.`,
                                    confirmText: "Unsuspend",
                                    danger: false,
                                    run: unsuspend,
                                }), children: "\u25B6\uFE0F Unsuspend" }))] })] })), suspendPicker && (_jsx("div", { className: "modal-overlay", onClick: () => setSuspendPicker(false), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "modal-title", children: ["Suspend ", user?.nickname] }), _jsx("div", { className: "modal-body", children: "Choose how long this suspension should last." }), _jsx("div", { className: "suspend-options", children: SUSPEND_OPTIONS.map((opt) => (_jsx("button", { className: "ghost suspend-option-btn", onClick: () => suspend(opt.ms), children: opt.label }, opt.label))) }), _jsx("div", { className: "modal-actions", children: _jsx("button", { className: "ghost", onClick: () => setSuspendPicker(false), children: "Cancel" }) })] }) })), confirmAction && (_jsx(ConfirmModal, { title: confirmAction.title, body: confirmAction.body, confirmText: confirmAction.confirmText, danger: confirmAction.danger, onConfirm: confirmAction.run, onCancel: () => setConfirmAction(null) })), toast && (_jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) }))] }));
}
/* ════════════════════════════════════════════════════════════
   CHATS TAB — list conversations and delete messages without removing connections
   ════════════════════════════════════════════════════════════ */
function ChatsTab() {
    const [conversations, setConversations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [openConvo, setOpenConvo] = useState(null); // { id, messages, participantNames }
    const [confirmDelete, setConfirmDelete] = useState(null); // { type, conversationId, messageId? }
    const [deleting, setDeleting] = useState(false);
    const [toast, setToast] = useState(null);
    const adminMessagesRef = useRef(null);
    useLayoutEffect(() => {
        const box = adminMessagesRef.current;
        if (!box || !openConvo)
            return undefined;
        const scrollToNewest = () => {
            const current = adminMessagesRef.current;
            if (current)
                current.scrollTop = current.scrollHeight;
        };
        scrollToNewest();
        const frame = requestAnimationFrame(scrollToNewest);
        const timer = window.setTimeout(scrollToNewest, 80);
        return () => {
            cancelAnimationFrame(frame);
            window.clearTimeout(timer);
        };
    }, [openConvo?.id, openConvo?.messages?.length]);
    useEffect(() => {
        const load = async () => {
            try {
                const [conversationSnap, userSnap] = await Promise.all([
                    withTimeout(getDocs(collection(db, "conversations")), 10000, "conversation list load"),
                    withTimeout(getDocs(collection(db, "users")), 10000, "conversation profile load"),
                ]);
                const userProfiles = {};
                userSnap.forEach((userDoc) => {
                    userProfiles[userDoc.id] = { uid: userDoc.id, ...userDoc.data() };
                });
                const arr = conversationSnap.docs.map((conversationDoc) => {
                    const data = conversationDoc.data();
                    const participantProfiles = {};
                    const participantNames = (data.participants || []).map((uid) => {
                        const profile = userProfiles[uid] || null;
                        if (profile)
                            participantProfiles[uid] = profile;
                        return profile?.nickname?.trim() || "Unknown user";
                    });
                    return {
                        id: conversationDoc.id,
                        ...data,
                        participantNames,
                        participantProfiles,
                    };
                });
                arr.sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt));
                setConversations(arr);
            }
            catch (err) {
                console.error(err);
            }
            setLoading(false);
        };
        load();
    }, []);
    const openConversation = async (convo) => {
        try {
            const q = query(collection(db, "messages"), where("conversationId", "==", convo.id));
            const snap = await withTimeout(getDocs(q), 10000, "conversation messages load");
            const msgs = [];
            snap.forEach((messageDoc) => msgs.push({ id: messageDoc.id, ...messageDoc.data() }));
            msgs.sort((a, b) => {
                const timeDiff = toMillis(a.createdAt) - toMillis(b.createdAt);
                return timeDiff || a.id.localeCompare(b.id);
            });
            const participantProfiles = { ...(convo.participantProfiles || {}) };
            const missingSenderIds = [...new Set(msgs.map((message) => message.senderId).filter(Boolean))]
                .filter((uid) => !participantProfiles[uid]);
            await Promise.all(missingSenderIds.map(async (uid) => {
                try {
                    const userDoc = await withTimeout(getDoc(doc(db, "users", uid)), 10000, "message sender profile load");
                    if (userDoc.exists())
                        participantProfiles[uid] = { uid, ...userDoc.data() };
                }
                catch (err) {
                    console.error("Message sender profile load failed:", uid, err);
                }
            }));
            setOpenConvo({ ...convo, participantProfiles, messages: msgs });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not load this conversation." });
        }
    };
    const senderNickname = (conversation, message) => conversation?.participantProfiles?.[message.senderId]?.nickname?.trim() || "Unknown user";
    const adminSeenText = (conversation, message) => {
        const createdMs = toMillis(message.createdAt);
        if (!createdMs || !message.senderId)
            return "";
        const recipients = (conversation.participants || []).filter((uid) => uid !== message.senderId);
        const seenTimes = recipients
            .map((uid) => toMillis(conversation.readAt?.[uid]))
            .filter((readMs) => readMs >= createdMs);
        if (seenTimes.length === 0)
            return "Not seen";
        const latestSeenMs = Math.max(...seenTimes);
        if (recipients.length <= 1)
            return `Seen ${formatMessageDateTime(latestSeenMs)}`;
        return `Seen by ${seenTimes.length}/${recipients.length} · latest ${formatMessageDateTime(latestSeenMs)}`;
    };
    const applySummaryPatchLocally = (conversationId, summary) => {
        if (!summary?.patch)
            return;
        setConversations((list) => list.map((conversation) => (conversation.id === conversationId
            ? { ...conversation, ...summary.patch }
            : conversation)));
    };
    // Admin deletion removes message documents only. The conversation document
    // remains permanently available to participants, with an empty preview when
    // no messages remain.
    const clearAllMessages = async (conversationId) => {
        setDeleting(true);
        try {
            const messagesQuery = query(collection(db, "messages"), where("conversationId", "==", conversationId));
            const messageSnap = await withTimeout(getDocs(messagesQuery), 30000, "messages lookup for admin clear");
            const messageDocs = [...messageSnap.docs];
            const removedIds = messageDocs.map((messageDoc) => messageDoc.id);
            for (let index = 0; index < messageDocs.length; index += 400) {
                const batch = writeBatch(db);
                messageDocs.slice(index, index + 400).forEach((messageDoc) => batch.delete(messageDoc.ref));
                await batch.commit();
            }
            const summary = await rebuildConversationSummary(conversationId, removedIds);
            applySummaryPatchLocally(conversationId, summary);
            setOpenConvo((current) => (current?.id === conversationId
                ? { ...current, messages: [] }
                : current));
            setToast({
                type: "success",
                message: messageDocs.length > 0
                    ? `Deleted ${messageDocs.length} message(s). The conversation remains connected.`
                    : "This conversation already has no messages. The connection remains.",
            });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Failed to clear conversation messages." });
        }
        finally {
            setDeleting(false);
            setConfirmDelete(null);
        }
    };
    const deleteSingleMessage = async (conversationId, messageId) => {
        setDeleting(true);
        try {
            await withTimeout(deleteDoc(doc(db, "messages", messageId)), 15000, "admin message delete");
            const summary = await rebuildConversationSummary(conversationId, [messageId]);
            applySummaryPatchLocally(conversationId, summary);
            setOpenConvo((current) => (current?.id === conversationId
                ? { ...current, messages: current.messages.filter((message) => message.id !== messageId) }
                : current));
            setToast({ type: "success", message: "Message permanently deleted. The conversation remains." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Failed to delete this message." });
        }
        finally {
            setDeleting(false);
            setConfirmDelete(null);
        }
    };
    const confirmAdminDelete = () => {
        if (!confirmDelete)
            return;
        if (confirmDelete.type === "message") {
            deleteSingleMessage(confirmDelete.conversationId, confirmDelete.messageId);
            return;
        }
        clearAllMessages(confirmDelete.conversationId);
    };
    if (loading) {
        return _jsx("div", { className: "loading-center", children: _jsx("div", { className: "spinner" }) });
    }
    return (_jsxs("div", { children: [_jsxs("div", { className: "admin-section-label", children: ["All Conversations (", conversations.length, ")"] }), _jsx("div", { className: "admin-chats-wrap", children: conversations.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No conversations exist yet." })) : (conversations.map((c) => (_jsxs("div", { className: "admin-chat-row", children: [_jsxs("div", { className: "admin-chat-row-info", children: [_jsx("div", { className: "admin-chat-participants", children: c.participantNames?.join("  ↔  ") }), _jsx("div", { className: "admin-chat-id", children: c.id })] }), _jsx("button", { className: "ghost sm", onClick: () => openConversation(c), children: "View" }), _jsx("button", { className: "danger sm", onClick: () => setConfirmDelete({ type: "all", conversationId: c.id }), children: "Clear Messages" })] }, c.id)))) }), openConvo && (_jsx("div", { className: "modal-overlay", onClick: () => setOpenConvo(null), children: _jsxs("div", { className: "modal admin-convo-modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: openConvo.type === "group"
                                ? (openConvo.name || "Group conversation")
                                : openConvo.participantNames?.join(" ↔ ") }), _jsx("div", { className: "admin-convo-messages", ref: adminMessagesRef, children: openConvo.messages.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No messages in this conversation." })) : (openConvo.messages.map((m) => (_jsxs("div", { className: "admin-msg-line", children: [_jsxs("div", { className: "admin-msg-head", children: [_jsx("span", { className: "admin-msg-sender", children: senderNickname(openConvo, m) }), _jsx("span", { className: "admin-msg-time", children: formatMessageDateTime(m.createdAt, "Date unavailable") })] }), _jsx("div", { className: "admin-msg-text", children: m.unsent ? "Message unsent" : (m.text || "Empty message") }), _jsxs("div", { className: "admin-msg-footer", children: [_jsxs("div", { className: "admin-msg-status", children: [adminSeenText(openConvo, m), Array.isArray(m.deletedFor) && m.deletedFor.length > 0
                                                        ? ` · hidden for ${m.deletedFor.length} user${m.deletedFor.length === 1 ? "" : "s"}`
                                                        : ""] }), _jsx("button", { className: "danger sm admin-msg-delete", onClick: () => setConfirmDelete({
                                                    type: "message",
                                                    conversationId: openConvo.id,
                                                    messageId: m.id,
                                                }), children: "Delete Message" })] })] }, m.id)))) }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", onClick: () => setOpenConvo(null), children: "Close" }), _jsx("button", { className: "danger", onClick: () => setConfirmDelete({ type: "all", conversationId: openConvo.id }), children: "Clear All Messages" })] })] }) })), confirmDelete && (_jsx(ConfirmModal, { title: confirmDelete.type === "message"
                    ? "Permanently delete this message?"
                    : "Clear every message in this conversation?", body: confirmDelete.type === "message"
                    ? "This permanently removes only the selected message. The conversation and its participants remain connected."
                    : "This permanently removes all current messages, but preserves the conversation connection. The chat will remain visible with no message preview.", confirmText: deleting
                    ? "Deleting…"
                    : (confirmDelete.type === "message" ? "Delete Message" : "Clear Messages"), danger: true, onConfirm: confirmAdminDelete, onCancel: () => setConfirmDelete(null) })), toast && (_jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) }))] }));
}
/* ════════════════════════════════════════════════════════════
   MAINTENANCE TAB — expiry migration + semi-automatic cleanup
   ════════════════════════════════════════════════════════════ */
function MaintenanceTab() {
    const [running, setRunning] = useState(false);
    const [cleanupRunning, setCleanupRunning] = useState(false);
    const [result, setResult] = useState(null);
    const [cleanupResult, setCleanupResult] = useState(null);
    const [repairRunning, setRepairRunning] = useState(false);
    const [repairResult, setRepairResult] = useState(null);
    const [toast, setToast] = useState(null);
    const addExpiryToOldMessages = async () => {
        setRunning(true);
        setResult(null);
        try {
            const snap = await withTimeout(getDocs(collection(db, "messages")), 30000, "old message expiry scan");
            let checked = 0;
            let updated = 0;
            let batch = writeBatch(db);
            let batchCount = 0;
            const commitBatch = async () => {
                if (batchCount > 0) {
                    await batch.commit();
                    batch = writeBatch(db);
                    batchCount = 0;
                }
            };
            for (const d of snap.docs) {
                checked += 1;
                const data = d.data();
                if (data.expiresAt)
                    continue;
                const createdMs = toMillis(data.createdAt);
                const expiryMs = createdMs ? createdMs + MESSAGE_RETENTION_MS : Date.now() + DAY_MS;
                batch.update(d.ref, { expiresAt: Timestamp.fromMillis(expiryMs) });
                batchCount += 1;
                updated += 1;
                if (batchCount >= 250)
                    await commitBatch();
            }
            await commitBatch();
            setResult({ checked, updated });
            setToast({ type: "success", message: `Expiry added to ${updated} old message(s).` });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not run message expiry migration." });
        }
        setRunning(false);
    };
    const cleanupExpiredMessages = async (automatic = false) => {
        if (cleanupRunning)
            return;
        setCleanupRunning(true);
        setCleanupResult(null);
        try {
            const cleanup = await runExpiredMessageCleanupBatch();
            setCleanupResult({ ...cleanup, automatic });
            if (!automatic || cleanup.deleted > 0) {
                setToast({
                    type: cleanup.deleted > 0 ? "success" : "info",
                    message: cleanup.deleted > 0
                        ? `Deleted ${cleanup.deleted} expired message(s) and refreshed ${cleanup.summariesUpdated} conversation preview(s).`
                        : "No expired messages found.",
                });
            }
        }
        catch (err) {
            console.error(err);
            if (!automatic)
                setToast({ type: "error", message: "Could not clean expired messages." });
        }
        finally {
            setCleanupRunning(false);
        }
    };
    const repairSkidMappings = async () => {
        if (repairRunning)
            return;
        setRepairRunning(true);
        setRepairResult(null);
        try {
            const usersSnap = await withTimeout(getDocs(collection(db, "users")), 30000, "SK-ID repair scan");
            let checked = 0;
            let repaired = 0;
            let skipped = 0;
            let batch = writeBatch(db);
            let batchCount = 0;
            const commit = async () => {
                if (!batchCount)
                    return;
                await batch.commit();
                batch = writeBatch(db);
                batchCount = 0;
            };
            for (const userDoc of usersSnap.docs) {
                checked += 1;
                const skid = normalizeSkId(userDoc.data()?.skid || "");
                if (!isValidSkId(skid)) {
                    skipped += 1;
                    continue;
                }
                const mappingRef = doc(db, "skids", skid);
                const mappingSnap = await getDoc(mappingRef);
                if (mappingSnap.exists() && mappingSnap.data()?.uid === userDoc.id && mappingSnap.data()?.skid === skid) {
                    continue;
                }
                batch.set(mappingRef, { uid: userDoc.id, skid });
                repaired += 1;
                batchCount += 1;
                if (batchCount >= 250)
                    await commit();
            }
            await commit();
            setRepairResult({ checked, repaired, skipped });
            setToast({ type: "success", message: `Repaired ${repaired} SK-ID mapping(s).` });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: `Could not repair SK-ID mappings (${firebaseErrorCode(err)}).` });
        }
        finally {
            setRepairRunning(false);
        }
    };
    return (_jsxs("div", { children: [_jsx("div", { className: "admin-section-label", children: "Message Retention" }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Free-plan Server Cleanup" }), _jsxs("p", { className: "settings-note", children: ["Firestore TTL requires billing. Silent Key now uses a free-plan friendly cleanup: every new message gets ", _jsx("strong", { children: "expiresAt" }), ", and the admin panel deletes expired messages from the server in batches of 250. One cleanup check runs whenever the admin panel opens."] }), _jsxs("div", { className: "settings-status-row", children: [_jsx("span", { children: "Retention" }), _jsx("strong", { children: "7 days" })] }), _jsxs("div", { className: "settings-status-row", children: [_jsx("span", { children: "Cleanup batch" }), _jsx("strong", { children: "250 messages" })] })] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Repair SK-ID Search Index" }), _jsx("p", { className: "settings-note", children: "Checks every user profile and recreates missing or stale skids documents. Run this once after upgrading from older builds." }), _jsx("button", { onClick: repairSkidMappings, disabled: repairRunning, children: repairRunning ? "Repairing…" : "Repair SK-ID Mappings" }), repairResult && (_jsxs("div", { className: "settings-note", children: ["Checked ", repairResult.checked, " user(s). Repaired ", repairResult.repaired, ". Skipped ", repairResult.skipped, " invalid profile ID(s)."] }))] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Delete Expired Messages" }), _jsx("p", { className: "settings-note", children: "Deletes messages whose expiresAt timestamp has already passed. This is real deletion from Firestore, not just hiding in UI." }), _jsx("button", { onClick: () => cleanupExpiredMessages(false), disabled: cleanupRunning, children: cleanupRunning ? "Cleaning…" : "Clean Expired Messages" }), cleanupResult && (_jsxs("div", { className: "settings-note", children: ["Scanned ", cleanupResult.scanned, " expired candidate(s). Deleted ", cleanupResult.deleted, " message(s). Refreshed ", cleanupResult.summariesUpdated || 0, " conversation preview(s).", cleanupResult.summariesSkipped > 0
                                ? ` ${cleanupResult.summariesSkipped} preview update(s) were skipped and can be retried.`
                                : ""] }))] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Old Message Migration" }), _jsx("p", { className: "settings-note", children: "Run this once if old messages were created before expiry existed. It adds expiresAt to those older messages." }), _jsx("button", { onClick: addExpiryToOldMessages, disabled: running, children: running ? "Scanning messages…" : "Add Expiry To Old Messages" }), result && _jsxs("div", { className: "settings-note", children: ["Checked ", result.checked, " message(s). Updated ", result.updated, " message(s)."] })] }), toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
/* ════════════════════════════════════════════════════════════
   REPORTS TAB — review reports and take action
   ════════════════════════════════════════════════════════════ */
function ReportsTab() {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const loadReports = async () => {
        setLoading(true);
        try {
            const snap = await withTimeout(getDocs(collection(db, "reports")), 10000, "reports list load");
            const arr = [];
            snap.forEach((d) => arr.push({ id: d.id, ...d.data() }));
            arr.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
            setReports(arr);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not load reports." });
        }
        setLoading(false);
    };
    useEffect(() => { loadReports(); }, []);
    const updateReportStatus = async (report, status, actionTaken = "") => {
        try {
            await updateDoc(doc(db, "reports", report.id), {
                status,
                actionTaken,
                reviewedAt: serverTimestamp(),
                reviewedBy: auth.currentUser?.email || "admin",
            });
            setReports((arr) => arr.map((r) => r.id === report.id ? { ...r, status, actionTaken } : r));
            setToast({ type: "success", message: "Report updated." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not update report." });
        }
    };
    const moderateReportedUser = async (report, actionType, days = 0) => {
        if (!report.reportedUid)
            return;
        try {
            const until = actionType === "suspension"
                ? Timestamp.fromMillis(Date.now() + days * DAY_MS)
                : null;
            const actionTaken = actionType === "block" ? "blocked" : `suspended_${days}d`;
            const actionRef = doc(collection(db, "moderationActions"));
            const target = {
                uid: report.reportedUid,
                _docId: report.reportedUid,
                skid: report.reportedSkid || "",
                nickname: report.reportedNickname || "",
            };
            const reason = report.reason ? `Report: ${report.reason}` : "Action taken after report review";
            const action = buildModerationAction({
                actionRef,
                target,
                actionType,
                reason,
                note: report.note || "",
                suspendedUntil: until,
            });
            const batch = writeBatch(db);
            batch.set(actionRef, action);
            batch.update(doc(db, "users", report.reportedUid), {
                blocked: actionType === "block",
                suspendedUntil: actionType === "suspension" ? until : null,
                moderationActionId: actionRef.id,
                moderationActionType: actionType,
                moderationReason: reason,
                moderationNote: report.note || "",
                moderationCreatedAt: serverTimestamp(),
            });
            batch.update(doc(db, "reports", report.id), {
                status: "action_taken",
                actionTaken,
                moderationActionId: actionRef.id,
                reviewedAt: serverTimestamp(),
                reviewedBy: auth.currentUser?.email || "admin",
            });
            await batch.commit();
            setReports((arr) => arr.map((item) => item.id === report.id
                ? { ...item, status: "action_taken", actionTaken, moderationActionId: actionRef.id }
                : item));
            setToast({
                type: "success",
                message: actionType === "block"
                    ? "Reported user blocked with a recorded reason."
                    : `Reported user suspended for ${days} day(s).`,
            });
        }
        catch (err) {
            console.error("Report moderation failed:", err);
            setToast({ type: "error", message: `Could not apply moderation (${firebaseErrorCode(err)}).` });
        }
    };
    const blockReportedUser = async (report) => moderateReportedUser(report, "block");
    const suspendReportedUser = async (report, days) => moderateReportedUser(report, "suspension", days);
    const deleteReport = async (report) => {
        try {
            await deleteDoc(doc(db, "reports", report.id));
            setReports((arr) => arr.filter((r) => r.id !== report.id));
            setToast({ type: "info", message: "Report deleted." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not delete report." });
        }
    };
    if (loading)
        return _jsx("div", { className: "loading-center", children: _jsx("div", { className: "spinner" }) });
    return (_jsxs("div", { children: [_jsxs("div", { className: "admin-section-label", children: ["Submitted Reports (", reports.length, ")"] }), _jsx("div", { className: "admin-reports-wrap", children: reports.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No reports have been submitted." })) : (reports.map((r) => (_jsxs("div", { className: "admin-report-row", children: [_jsxs("div", { className: "admin-report-info", children: [_jsxs("div", { className: "admin-report-reason", children: [r.reason, " ", _jsx("span", { className: "admin-status-pill", children: r.status || "pending" })] }), r.note && _jsxs("div", { className: "admin-report-note", children: ["\u201C", r.note, "\u201D"] }), _jsxs("div", { className: "admin-report-meta", children: ["Reported: ", r.reportedSkid || r.reportedUid || "unknown", " \u00B7 Conversation: ", r.conversationId || "none", r.messageId && ` · Message: ${r.messageId}`, r.createdAt?.seconds && ` · ${new Date(r.createdAt.seconds * 1000).toLocaleString()}`] }), !r.reportedUid && _jsx("div", { className: "admin-report-meta", children: "Group-level report: review or dismiss it; user suspension/block actions are unavailable." })] }), _jsxs("div", { className: "admin-row-actions", children: [_jsx("button", { className: "warning sm", disabled: !r.reportedUid, title: !r.reportedUid ? "This report targets a group, not a user" : "Suspend reported user for 1 day", onClick: () => suspendReportedUser(r, 1), children: "Suspend 1d" }), _jsx("button", { className: "warning sm", disabled: !r.reportedUid, title: !r.reportedUid ? "This report targets a group, not a user" : "Suspend reported user for 7 days", onClick: () => suspendReportedUser(r, 7), children: "Suspend 7d" }), _jsx("button", { className: "danger sm", disabled: !r.reportedUid, title: !r.reportedUid ? "This report targets a group, not a user" : "Block reported user", onClick: () => blockReportedUser(r), children: "Block" }), _jsx("button", { className: "ghost sm", onClick: () => updateReportStatus(r, "dismissed", "dismissed"), children: "Dismiss" }), _jsx("button", { className: "ghost sm", onClick: () => updateReportStatus(r, "reviewed", "reviewed"), children: "Mark Reviewed" }), _jsx("button", { className: "danger sm", onClick: () => deleteReport(r), children: "Delete" })] })] }, r.id)))) }), toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
/* ════════════════════════════════════════════════════════════
   APPEALS TAB — one appeal per moderation action
   ════════════════════════════════════════════════════════════ */
function AppealsTab() {
    const [appeals, setAppeals] = useState([]);
    const [responses, setResponses] = useState({});
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const loadAppeals = async () => {
        setLoading(true);
        try {
            const snap = await withTimeout(getDocs(collection(db, "appeals")), 10000, "appeals list load");
            const rows = [];
            for (const appealDoc of snap.docs) {
                const appeal = { id: appealDoc.id, ...appealDoc.data() };
                let action = null;
                try {
                    const actionSnap = await getDoc(doc(db, "moderationActions", appeal.actionId || appealDoc.id));
                    if (actionSnap.exists())
                        action = actionSnap.data();
                }
                catch (err) {
                    console.warn("Could not load moderation action for appeal:", err);
                }
                rows.push({ ...appeal, action });
            }
            rows.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
            setAppeals(rows);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not load appeals." });
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => { loadAppeals(); }, []);
    const resolveAppeal = async (appeal, decision) => {
        const actionId = appeal.actionId || appeal.id;
        const targetUid = appeal.userId || appeal.action?.userId;
        const adminResponse = (responses[appeal.id] || "").trim();
        if (!targetUid || !actionId) {
            setToast({ type: "error", message: "Appeal is missing its user or action ID." });
            return;
        }
        if (decision === "rejected" && adminResponse.length < 5) {
            setToast({ type: "error", message: "Add a short response before rejecting the appeal." });
            return;
        }
        try {
            const actionRef = doc(db, "moderationActions", actionId);
            const appealRef = doc(db, "appeals", appeal.id);
            const userRef = doc(db, "users", targetUid);
            const userSnap = await getDoc(userRef);
            const batch = writeBatch(db);
            if (decision === "approved") {
                if (!userSnap.exists())
                    throw new Error("User profile no longer exists.");
                if (userSnap.data()?.moderationActionId !== actionId) {
                    throw new Error("This user has a newer moderation action. Review that action instead.");
                }
                batch.update(userRef, {
                    blocked: false,
                    suspendedUntil: null,
                    moderationActionId: null,
                    moderationActionType: null,
                    moderationReason: null,
                    moderationNote: null,
                    moderationCreatedAt: null,
                });
                batch.set(actionRef, {
                    status: "overturned",
                    resolvedAt: serverTimestamp(),
                    resolvedBy: auth.currentUser?.uid || "admin",
                    appealDecision: "approved",
                }, { merge: true });
            }
            else {
                batch.set(actionRef, {
                    appealDecision: "rejected",
                    appealReviewedAt: serverTimestamp(),
                    appealReviewedBy: auth.currentUser?.uid || "admin",
                }, { merge: true });
            }
            batch.update(appealRef, {
                status: decision,
                adminResponse: adminResponse || (decision === "approved" ? "Your appeal was approved and access has been restored." : "The original moderation action remains in effect."),
                reviewedAt: serverTimestamp(),
                reviewedBy: auth.currentUser?.email || "admin",
            });
            await batch.commit();
            setAppeals((list) => list.map((item) => item.id === appeal.id
                ? { ...item, status: decision, adminResponse }
                : item));
            setToast({
                type: "success",
                message: decision === "approved" ? "Appeal approved and access restored." : "Appeal rejected.",
            });
        }
        catch (err) {
            console.error("Appeal resolution failed:", err);
            setToast({ type: "error", message: err.message || "Could not resolve appeal." });
        }
    };
    if (loading)
        return _jsx("div", { className: "loading-center", children: _jsx("div", { className: "spinner" }) });
    return (_jsxs("div", { children: [_jsxs("div", { className: "admin-section-label", children: ["Moderation Appeals (", appeals.length, ")"] }), _jsx("div", { className: "admin-reports-wrap", children: appeals.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No appeals submitted." })) : appeals.map((appeal) => (_jsxs("div", { className: "admin-report-row appeal-admin-row", children: [_jsxs("div", { className: "admin-report-info", children: [_jsxs("div", { className: "admin-report-reason", children: [appeal.action?.actionType === "block" ? "Permanent block" : "Temporary suspension", _jsx("span", { className: "admin-status-pill", children: appeal.status || "pending" })] }), _jsxs("div", { className: "admin-report-note", children: ["\u201C", appeal.message, "\u201D"] }), _jsxs("div", { className: "admin-report-meta", children: ["User: ", appeal.action?.userNickname || appeal.userId, " \u00B7 SK-ID: ", appeal.action?.userSkid || "unknown"] }), _jsxs("div", { className: "admin-report-meta", children: ["Original reason: ", appeal.action?.reason || "not available", appeal.action?.note && ` · ${appeal.action.note}`] }), appeal.adminResponse && _jsxs("div", { className: "admin-report-meta", children: ["Admin response: ", appeal.adminResponse] })] }), appeal.status === "pending" && (_jsxs("div", { className: "appeal-admin-actions", children: [_jsx("textarea", { value: responses[appeal.id] || "", onChange: (e) => setResponses((map) => ({ ...map, [appeal.id]: e.target.value })), maxLength: 600, placeholder: "Response shown to the user\u2026" }), _jsxs("div", { className: "admin-row-actions", children: [_jsx("button", { className: "success sm", onClick: () => resolveAppeal(appeal, "approved"), children: "Approve & Restore" }), _jsx("button", { className: "danger sm", onClick: () => resolveAppeal(appeal, "rejected"), children: "Reject" })] })] }))] }, appeal.id))) }), toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
/* ════════════════════════════════════════════════════════════
   REVIEWS TAB — admin moderation of user reviews
   ════════════════════════════════════════════════════════════ */
function ReviewsTab() {
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [toast, setToast] = useState(null);
    const loadReviews = async () => {
        setLoading(true);
        try {
            const snap = await withTimeout(getDocs(collection(db, "reviews")), 10000, "reviews list load");
            const arr = [];
            snap.forEach((d) => arr.push({ id: d.id, ...d.data() }));
            arr.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
            setReviews(arr);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not load reviews." });
        }
        setLoading(false);
    };
    useEffect(() => { loadReviews(); }, []);
    const updateReview = async (review, status) => {
        try {
            await updateDoc(doc(db, "reviews", review.id), {
                status,
                reviewedAt: serverTimestamp(),
                reviewedBy: auth.currentUser?.email || "admin",
            });
            setReviews((arr) => arr.map((r) => r.id === review.id ? { ...r, status } : r));
            setToast({ type: "success", message: `Review marked ${status}.` });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not update review." });
        }
    };
    const deleteReview = async (review) => {
        try {
            await deleteDoc(doc(db, "reviews", review.id));
            setReviews((arr) => arr.filter((r) => r.id !== review.id));
            setToast({ type: "info", message: "Review deleted." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not delete review." });
        }
    };
    if (loading)
        return _jsx("div", { className: "loading-center", children: _jsx("div", { className: "spinner" }) });
    return (_jsxs("div", { children: [_jsxs("div", { className: "admin-section-label", children: ["User Reviews (", reviews.length, ")"] }), _jsx("div", { className: "admin-reports-wrap", children: reviews.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No reviews submitted yet." })) : (reviews.map((r) => (_jsxs("div", { className: "admin-report-row", children: [_jsxs("div", { className: "admin-report-info", children: [_jsxs("div", { className: "admin-report-reason", children: ["★".repeat(Number(r.rating || 0)), " ", r.type || "Review", " ", _jsx("span", { className: "admin-status-pill", children: r.status || "pending" })] }), _jsxs("div", { className: "admin-report-note", children: ["\u201C", r.text, "\u201D"] }), _jsxs("div", { className: "admin-report-meta", children: ["By ", r.nickname || "unknown", " \u00B7 ", r.skid || r.uid || "no SK-ID", r.createdAt?.seconds && ` · ${new Date(r.createdAt.seconds * 1000).toLocaleString()}`] })] }), _jsxs("div", { className: "admin-row-actions", children: [_jsx("button", { className: "ghost sm", onClick: () => updateReview(r, "reviewed"), children: "Mark Reviewed" }), _jsx("button", { className: "ghost sm", onClick: () => updateReview(r, "approved"), children: "Approve" }), _jsx("button", { className: "warning sm", onClick: () => updateReview(r, "rejected"), children: "Reject" }), _jsx("button", { className: "danger sm", onClick: () => deleteReview(r), children: "Delete" })] })] }, r.id)))) }), toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
