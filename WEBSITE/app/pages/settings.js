import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, updateDoc, collection, getDocs, query, where, addDoc, serverTimestamp, arrayRemove, } from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db } from "../firebase.js";
import withTimeout from "../utils/withtimeout.js";
import Avatar from "../components/avatar.js";
import Toast from "../components/toast.js";
import QrCodeModal from "../components/qrcodemodal.js";
import ChatWallpaperModal from "../components/chatwallpapermodal.js";
import RetentionModal from "../components/retentionmodal.js";
import WikipediaThemeModal from "../components/wikipediathememodal.js";
import { formatRetentionLabel, DEFAULT_RETENTION_MS } from "../utils/retention.js";
import { AVAILABLE_THEMES, getStoredTheme, applyTheme } from "../utils/theme.js";
import { disableNotifications, enableNotifications, getNotificationsEnabled, notificationStatusText, notificationsSupported, getNotificationPreviewsEnabled, setNotificationPreviewsEnabled } from "../utils/notifications.js";
const REVIEW_TYPES = ["Feedback", "Bug", "Feature request", "Complaint"];
export default function Settings() {
    const navigate = useNavigate();
    const [profile, setProfile] = useState(null);
    const [nickname, setNickname] = useState("");
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [notificationStatus, setNotificationStatus] = useState(notificationStatusText());
const [showQrModal, setShowQrModal] = useState(false);
    const [showWallpaperModal, setShowWallpaperModal] = useState(false);
    const [showRetentionModal, setShowRetentionModal] = useState(false);
    const [showWikiThemeModal, setShowWikiThemeModal] = useState(false);
    const [defaultRetentionMs, setDefaultRetentionMs] = useState(() => {
        if (typeof localStorage !== "undefined") {
            const saved = localStorage.getItem("silentKeyDefaultRetentionMs");
            if (saved) return Number(saved);
        }
        return DEFAULT_RETENTION_MS;
    });
    const [currentTheme, setCurrentTheme] = useState(getStoredTheme());
    const [reviewRating, setReviewRating] = useState(5);
    const [reviewType, setReviewType] = useState("Feedback");
    const [reviewText, setReviewText] = useState("");
    const [sendingReview, setSendingReview] = useState(false);
    const [blockedUsers, setBlockedUsers] = useState([]);
    const [loadingBlocked, setLoadingBlocked] = useState(false);
    const [blockedLoaded, setBlockedLoaded] = useState(false);
        const [previewsEnabled, setPreviewsEnabled] = useState(getNotificationPreviewsEnabled());
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            const user = auth.currentUser;
            if (!user) {
                navigate("/");
                return;
            }
            setLoadError(false);
            try {
                const snap = await withTimeout(getDoc(doc(db, "users", user.uid)), 10000, "profile load");
                if (cancelled)
                    return;
                if (snap.exists()) {
                    const data = snap.data();
                    setProfile(data);
                    setNickname(data.nickname || "");
                }
                else {
                    setLoadError(true);
                }
            }
            catch (err) {
                console.error(err);
                if (!cancelled)
                    setLoadError(true);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [navigate, loadAttempt]);
    const saveProfile = async () => {
        const cleanNickname = nickname.trim();
        if (cleanNickname.length < 3) {
            setToast({ type: "error", message: "Nickname must be at least 3 characters." });
            return;
        }
        if (cleanNickname.length > 25) {
            setToast({ type: "error", message: "Nickname must be 25 characters or fewer." });
            return;
        }
        setSaving(true);
        try {
            await updateDoc(doc(db, "users", auth.currentUser.uid), { nickname: cleanNickname });
            setProfile((p) => ({ ...p, nickname: cleanNickname }));
            window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { nickname: cleanNickname } }));
            setToast({ type: "success", message: "Profile updated." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Failed to save. Please try again." });
        }
        setSaving(false);
    };
    const togglePreviews = () => {
        const next = !previewsEnabled;
        setNotificationPreviewsEnabled(next);
        setPreviewsEnabled(next);
        setToast({
            type: "success",
            message: next ? "Message previews enabled in notifications." : "Message previews hidden (private)."
        });
    };
    const shareSkid = async () => {
        if (!profile?.skid) return;
        const shareUrl = `https://silent-key.in/app.html#/chat?find=${profile.skid}`;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: `Connect with ${profile.nickname || "me"} on Silent Key`,
                    text: `Add me on Silent Key using my permanent SK-ID: ${profile.skid}`,
                    url: shareUrl,
                });
                return;
            } catch (err) {
                if (err.name === "AbortError") return;
            }
        }
        await copySkid();
    };
    const copySkid = async () => {
        if (!profile?.skid)
            return;
        try {
            await navigator.clipboard.writeText(profile.skid);
            setToast({ type: "success", message: "SK-ID copied to clipboard." });
        }
        catch {
            setToast({ type: "info", message: profile.skid });
        }
    };
    const refreshNotificationStatus = () => setNotificationStatus(notificationStatusText());
    const turnOnNotifications = async () => {
        try {
            await enableNotifications();
            refreshNotificationStatus();
            setToast({ type: "success", message: "Message notifications enabled." });
        }
        catch (err) {
            refreshNotificationStatus();
            setToast({ type: "error", message: err.message || "Could not enable notifications." });
        }
    };
    const turnOffNotifications = () => {
        disableNotifications();
        refreshNotificationStatus();
        setToast({ type: "info", message: "Message notifications turned off." });
    };
    const submitReview = async () => {
        const text = reviewText.trim();
        if (text.length < 10) {
            setToast({ type: "error", message: "Write at least 10 characters so the review is useful." });
            return;
        }
        setSendingReview(true);
        try {
            await addDoc(collection(db, "reviews"), {
                uid: auth.currentUser.uid,
                nickname: profile.nickname || "",
                skid: profile.skid || "",
                rating: Number(reviewRating),
                type: reviewType,
                text,
                status: "pending",
                createdAt: serverTimestamp(),
                reviewedAt: null,
                reviewedBy: null,
            });
            setReviewText("");
            setReviewRating(5);
            setReviewType("Feedback");
            setToast({ type: "success", message: "Review sent. Admin will check it." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not send review." });
        }
        setSendingReview(false);
    };
    const loadBlockedUsers = async () => {
        const user = auth.currentUser;
        if (!user)
            return;
        setLoadingBlocked(true);
        try {
            const q = query(collection(db, "conversations"), where("participants", "array-contains", user.uid));
            const snap = await withTimeout(getDocs(q), 15000, "blocked users load");
            const list = [];
            for (const d of snap.docs) {
                const convo = d.data();
                const blockedBy = Array.isArray(convo.blockedBy) ? convo.blockedBy : [];
                if (!blockedBy.includes(user.uid))
                    continue;
                const otherUid = convo.participants?.find((uid) => uid !== user.uid);
                if (!otherUid)
                    continue;
                const userSnap = await withTimeout(getDoc(doc(db, "users", otherUid)), 10000, "blocked profile load");
                if (!userSnap.exists())
                    continue;
                list.push({ conversationId: d.id, uid: otherUid, ...userSnap.data() });
            }
            list.sort((a, b) => (a.nickname || "").localeCompare(b.nickname || ""));
            setBlockedUsers(list);
            setBlockedLoaded(true);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not load blocked users." });
        }
        setLoadingBlocked(false);
    };
    const unblockUser = async (item) => {
        try {
            await updateDoc(doc(db, "conversations", item.conversationId), {
                blockedBy: arrayRemove(auth.currentUser.uid),
            });
            setBlockedUsers((arr) => arr.filter((u) => u.conversationId !== item.conversationId));
            setToast({ type: "success", message: `${item.nickname || "User"} unblocked.` });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not unblock user." });
        }
    };
    const logout = async () => {
        try {
            await signOut(auth);
            navigate("/");
        }
        catch (err) {
            console.error(err);
        }
    };
    if (loadError) {
        return (_jsx("div", { className: "page", children: _jsxs("div", { className: "load-error-box", children: [_jsx("div", { className: "load-error-icon", children: "\u26A0\uFE0F" }), _jsx("div", { className: "load-error-title", children: "Couldn't load your settings" }), _jsx("div", { className: "load-error-body", children: "This is usually a brief connection hiccup. Try again, or go back to your chats." }), _jsxs("div", { className: "load-error-actions", children: [_jsx("button", { onClick: () => setLoadAttempt((n) => n + 1), children: "Retry" }), _jsx("button", { className: "ghost", onClick: () => navigate("/chat"), children: "Back to Chats" })] })] }) }));
    }
    if (!profile)
        return _jsx("div", { className: "loading-center loading-full", children: _jsx("div", { className: "spinner" }) });
    return (_jsxs("div", { className: "page", children: [_jsx("div", { className: "page-title", children: "Settings" }), _jsx("div", { className: "page-sub", children: "Manage profile, reviews, blocked users, and privacy controls" }),
_jsxs("div", { className: "card universal-retention-card", style: { border: "1px solid rgba(59, 130, 246, 0.3)", background: "linear-gradient(180deg, rgba(37, 99, 235, 0.08) 0%, var(--surface) 100%)" }, children: [
            _jsxs("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }, children: [
                _jsx("div", { className: "card-title", style: { margin: 0 }, children: "⏱️ Universal Disappearing Messages (All Chats)" }),
                _jsx("span", { className: "retention-badge-highlight", style: { padding: "3px 10px", borderRadius: "999px", background: "rgba(59, 130, 246, 0.2)", color: "#60a5fa", fontWeight: 700, fontSize: "0.82rem" }, children: formatRetentionLabel(defaultRetentionMs) })
            ] }),
            _jsx("p", { className: "settings-note", children: "Universal setting: Controls the default lifetime of outgoing messages across all your chats and groups. Expired messages are permanently wiped from device memory and the server. Individual chats can also have their own custom timer via their header timer button." }),
            _jsxs("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "12px", alignItems: "center" }, children: [
                _jsx("button", {
                    type: "button",
                    className: `ghost sm ${defaultRetentionMs === 3600000 ? "active" : ""}`,
                    onClick: () => {
                        const ms = 3600000;
                        setDefaultRetentionMs(ms);
                        localStorage.setItem("silentKeyDefaultRetentionMs", String(ms));
                        setToast({ type: "success", message: "Universal disappearing timer set to 1 Hour." });
                    },
                    children: "1 Hour"
                }),
                _jsx("button", {
                    type: "button",
                    className: `ghost sm ${defaultRetentionMs === 86400000 ? "active" : ""}`,
                    onClick: () => {
                        const ms = 86400000;
                        setDefaultRetentionMs(ms);
                        localStorage.setItem("silentKeyDefaultRetentionMs", String(ms));
                        setToast({ type: "success", message: "Universal disappearing timer set to 24 Hours." });
                    },
                    children: "24 Hours"
                }),
                _jsx("button", {
                    type: "button",
                    className: `ghost sm ${defaultRetentionMs === 604800000 ? "active" : ""}`,
                    onClick: () => {
                        const ms = 604800000;
                        setDefaultRetentionMs(ms);
                        localStorage.setItem("silentKeyDefaultRetentionMs", String(ms));
                        setToast({ type: "success", message: "Universal disappearing timer set to 7 Days (Default)." });
                    },
                    children: "7 Days (Default)"
                }),
                _jsx("button", {
                    type: "button",
                    className: `ghost sm ${defaultRetentionMs === 2592000000 ? "active" : ""}`,
                    onClick: () => {
                        const ms = 2592000000;
                        setDefaultRetentionMs(ms);
                        localStorage.setItem("silentKeyDefaultRetentionMs", String(ms));
                        setToast({ type: "success", message: "Universal disappearing timer set to 30 Days." });
                    },
                    children: "30 Days"
                }),
                _jsx("button", {
                    type: "button",
                    className: "ghost sm",
                    style: { marginLeft: "auto", color: "#60a5fa" },
                    onClick: () => setShowRetentionModal(true),
                    children: "Custom Timer Options ⚙"
                })
            ] })
        ] }),  _jsxs("div", { className: "card settings-avatar-section", children: [
            _jsx(Avatar, { photoURL: profile.photoURL, nickname: profile.nickname, size: 88, online: true }),
            _jsxs("div", { style: { marginTop: "14px", width: "100%", maxWidth: "420px", textAlign: "center" }, children: [
                _jsx("div", { style: { fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", fontWeight: "600" }, children: "Nickname (Customizable Presentation)" }),
                _jsx("div", { className: "avatar-page-name", style: { margin: "2px 0 10px 0" }, children: profile.nickname }),
                _jsx("div", { style: { fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", fontWeight: "600" }, children: "Permanent SK-ID (Permanent Identity)" }),
                _jsx("div", { className: "settings-skid-box", onClick: copySkid, title: "Tap to copy", children: profile.skid }),
                _jsx("p", { className: "settings-skid-hint", style: { marginTop: "8px", fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.4" }, children: "Your SK-ID is permanent. You can change your nickname at any time without changing your identity." }),
                _jsxs("div", { style: { display: "flex", gap: "8px", justifyContent: "center", marginTop: "14px", flexWrap: "wrap" }, children: [
                    _jsx("button", { type: "button", className: "ghost sm", onClick: copySkid, children: "Copy SK-ID" }),
                    _jsx("button", { type: "button", className: "ghost sm", onClick: () => setShowQrModal(true), children: "Show QR Code" }),
                    
                    _jsx("button", { type: "button", className: "ghost sm", onClick: shareSkid, children: "Share SK-ID" }),
                    _jsx("button", { type: "button", className: "ghost sm", onClick: () => navigate("/avatar"), children: "Change Photo" })
                ] }),
                profile.email && _jsx("div", { className: "settings-email", style: { marginTop: "12px", fontSize: "12px" }, children: `Account: ${profile.email}` })
            ] })
        ] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Profile" }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "nickname", children: "Nickname" }), _jsx("input", { id: "nickname", value: nickname, onChange: (e) => setNickname(e.target.value), maxLength: 25, placeholder: "Your display name" })] }), _jsx("button", { onClick: saveProfile, disabled: saving, children: saving ? "Saving…" : "Save Changes" })] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Write a Review" }), _jsx("p", { className: "settings-note", children: "Send feedback, bugs, feature requests, or complaints. Only admins can view submitted reviews." }), _jsxs("div", { className: "settings-grid-2", children: [_jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "review-rating", children: "Rating" }), _jsx("select", { id: "review-rating", value: reviewRating, onChange: (e) => setReviewRating(e.target.value), children: [5, 4, 3, 2, 1].map((n) => _jsxs("option", { value: n, children: ["★".repeat(n), " ", n, "/5"] }, n)) })] }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "review-type", children: "Type" }), _jsx("select", { id: "review-type", value: reviewType, onChange: (e) => setReviewType(e.target.value), children: REVIEW_TYPES.map((type) => _jsx("option", { value: type, children: type }, type)) })] })] }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "review-text", children: "Review" }), _jsx("textarea", { id: "review-text", className: "settings-textarea", rows: 4, value: reviewText, maxLength: 600, onChange: (e) => setReviewText(e.target.value), placeholder: "Tell us what works, what broke, or what should improve." }), _jsxs("div", { className: "auth-char-count", children: [reviewText.length, "/600"] })] }), _jsx("button", { onClick: submitReview, disabled: sendingReview, children: sendingReview ? "Sending…" : "Submit Review" })] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Blocked Users" }), _jsx("p", { className: "settings-note", children: "See users you blocked in one-to-one chats and unblock them if needed." }), _jsx("button", { className: "ghost", onClick: loadBlockedUsers, disabled: loadingBlocked, children: loadingBlocked ? "Loading…" : blockedLoaded ? "Refresh Blocked Users" : "Show Blocked Users" }), blockedLoaded && (_jsx("div", { className: "settings-list", children: blockedUsers.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No blocked users." })) : (blockedUsers.map((item) => (_jsxs("div", { className: "settings-list-row", children: [_jsx(Avatar, { photoURL: item.photoURL, nickname: item.nickname, size: 42 }), _jsxs("div", { className: "settings-list-info", children: [_jsx("strong", { children: item.nickname }), _jsx("span", { children: item.skid })] }), _jsx("button", { className: "ghost sm", onClick: () => unblockUser(item), children: "Unblock" })] }, item.conversationId)))) }))] }), _jsxs("div", { className: "card", children: [
            _jsx("div", { className: "card-title", children: "Notification Privacy" }),
            _jsx("p", { className: "settings-note", children: "Browser notifications alert you when messages arrive without exposing private conversations on your lock screen or shared displays." }),
            _jsxs("div", { className: "settings-status-row", children: [
                _jsx("span", { children: "Notification Alerts" }),
                _jsx("strong", { children: notificationStatus })
            ] }),
            _jsx("div", { style: { marginBottom: "14px" }, children: getNotificationsEnabled()
                ? _jsx("button", { type: "button", className: "ghost sm", onClick: turnOffNotifications, children: "Turn Off Notifications" })
                : _jsx("button", { type: "button", className: "sm", onClick: turnOnNotifications, disabled: !notificationsSupported(), children: "Enable Notifications" })
            }),
            _jsxs("div", { className: "settings-status-row", style: { borderTop: "1px solid var(--border)", paddingTop: "12px" }, children: [
                _jsxs("div", { children: [
                    _jsx("div", { style: { fontWeight: "600", fontSize: "13px" }, children: "Message Text Previews" }),
                    _jsx("div", { className: "settings-note", style: { margin: "2px 0 0", fontSize: "12px" }, children: previewsEnabled ? "Showing message snippet in banners." : "Hidden: Banners show generic 'New message from {Sender}'." })
                ] }),
                _jsx("button", { type: "button", className: "ghost sm", onClick: togglePreviews, children: previewsEnabled ? "Previews: ON" : "Previews: OFF (Private)" })
            ] })
        ] }), _jsxs("div", { className: "card", children: [
            _jsx("div", { className: "card-title", children: "🎨 App Theme & Appearance" }),
            _jsx("p", { className: "settings-note", children: "Select your preferred color scheme across the application or generate custom themes directly from Wikipedia topics." }),
            _jsxs("div", { style: { marginBottom: "14px" }, children: [
                _jsx("button", {
                    type: "button",
                    className: "button sm",
                    onClick: () => setShowWikiThemeModal(true),
                    style: { display: "inline-flex", alignItems: "center", gap: "6px" },
                    children: [
                        _jsx("span", { children: "🌐" }),
                        _jsx("span", { children: "Search Themes from Wikipedia" })
                    ]
                })
            ] }),
            _jsx("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px", marginTop: "12px" }, children: AVAILABLE_THEMES.map((th) => (
                _jsxs("button", {
                    type: "button",
                    key: th.id,
                    className: `ghost sm ${currentTheme === th.id ? 'active' : ''}`,
                    onClick: () => {
                        applyTheme(th.id);
                        setCurrentTheme(th.id);
                        setToast({ type: "success", message: `Switched to ${th.name}` });
                    },
                    style: {
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "8px 12px",
                        border: currentTheme === th.id ? `2px solid ${th.primary}` : "1px solid var(--border)",
                        background: currentTheme === th.id ? "var(--surface-hover)" : "var(--surface)",
                        textAlign: "left"
                    },
                    children: [
                        _jsx("span", { style: { width: "14px", height: "14px", borderRadius: "50%", background: th.primary, display: "inline-block", flexShrink: 0 } }),
                        _jsxs("div", { style: { overflow: "hidden" }, children: [
                            _jsx("div", { style: { fontWeight: 600, fontSize: "0.85rem", color: "var(--text)" }, children: th.name }),
                            _jsx("div", { style: { fontSize: "0.72rem", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: th.id })
                        ] })
                    ]
                }, th.id)
            )) }),
            _jsxs("div", { style: { marginTop: "16px", paddingTop: "14px", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }, children: [
                _jsxs("div", { children: [
                    _jsx("div", { style: { fontWeight: 600, fontSize: "13px" }, children: "🖼️ Chat Background & Wallpaper" }),
                    _jsx("div", { className: "settings-note", style: { margin: "2px 0 0", fontSize: "12px" }, children: "Fetch from web, browse presets, or enter any web image URL." })
                ] }),
                _jsx("button", { type: "button", className: "ghost sm", onClick: () => setShowWallpaperModal(true), children: "Customize Wallpaper" })
            ] })
        ] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Account" }), _jsx("p", { className: "settings-note", children: "Silent Key uses Google Sign-In, so there's no separate password to manage here." }), _jsx("button", { className: "danger", onClick: logout, children: "Logout" })] }), showQrModal && profile && _jsx(QrCodeModal, { skid: profile.skid, nickname: profile.nickname, onClose: () => setShowQrModal(false) }),
        showWallpaperModal && _jsx(ChatWallpaperModal, { onClose: () => setShowWallpaperModal(false) }),
        showRetentionModal && _jsx(RetentionModal, { currentRetentionMs: defaultRetentionMs, onSave: (newMs) => {
            setDefaultRetentionMs(newMs);
            if (typeof localStorage !== "undefined") {
                localStorage.setItem("silentKeyDefaultRetentionMs", newMs);
            }
            setToast({ type: "success", message: `Default disappearing timer set to ${formatRetentionLabel(newMs)}.` });
        }, onClose: () => setShowRetentionModal(false) }),
        showWikiThemeModal && _jsx(WikipediaThemeModal, { onClose: () => setShowWikiThemeModal(false), onApplied: (t) => setToast({ type: "success", message: `Applied Wikipedia theme: ${t.title}` }) }),
        toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
