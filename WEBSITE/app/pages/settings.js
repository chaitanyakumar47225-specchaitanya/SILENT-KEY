import { getStealthPin, setStealthPin, getBlurOnHide, setBlurOnHide, triggerImmediateLock } from "../components/stealthlock.js?v=11.2.5.1";
import { getSoundEnabled, setSoundEnabled, playMessageChime } from "../utils/sound.js?v=11.2.5.1";
import { ensureUserCryptoKey, getOrGenerateKeyPair, getKeyFingerprint, exportIdentityKeyBackup, importIdentityKeyBackup } from "../utils/crypto.js?v=11.2.5.1";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, updateDoc, collection, getDocs, query, where, addDoc, serverTimestamp, arrayRemove, } from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db } from "../firebase.js?v=11.2.5.1";
import withTimeout from "../utils/withtimeout.js?v=11.2.5.1";
import Avatar from "../components/avatar.js?v=11.2.5.1";
import Toast from "../components/toast.js?v=11.2.5.1";
import { AVAILABLE_THEMES, getStoredTheme, applyTheme } from "../utils/theme.js?v=11.2.5.1";
import WikipediaThemeModal from "../components/wikipediathememodal.js?v=11.2.5.1";
import QRCodeModal from "../components/qrcodemodal.js?v=11.2.5.1";
import { disableNotifications, enableNotifications, getNotificationsEnabled, notificationStatusText, notificationsSupported, } from "../utils/notifications.js?v=11.2.5.1";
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
    const [soundEnabled, setSoundState] = useState(getSoundEnabled());
    const [reviewRating, setReviewRating] = useState(5);
    const [reviewType, setReviewType] = useState("Feedback");
    const [reviewText, setReviewText] = useState("");
    const [sendingReview, setSendingReview] = useState(false);
    const [blockedUsers, setBlockedUsers] = useState([]);
    const [loadingBlocked, setLoadingBlocked] = useState(false);
    const [blockedLoaded, setBlockedLoaded] = useState(false);
    const [currentTheme, setCurrentTheme] = useState(getStoredTheme());
    const [showWikiModal, setShowWikiModal] = useState(false);
    const [showQrModal, setShowQrModal] = useState(false);
    const [keyFingerprint, setKeyFingerprint] = useState("Loading…");
    const [stealthPinInput, setStealthPinInput] = useState(() => getStealthPin());
    const [blurOnHideState, setBlurOnHideState] = useState(() => getBlurOnHide());
    const [ephemeralStatus, setEphemeralStatus] = useState(() => {
        try {
            const raw = localStorage.getItem("silentKeyStatus_v10");
            if (!raw) return "";
            const parsed = JSON.parse(raw);
            return parsed?.expiresAt > Date.now() ? (parsed.text || "") : "";
        } catch {
            return "";
        }
    });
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
                    ensureUserCryptoKey(user.uid, data, db).then(async (pubJwk) => {
                        const pair = await getOrGenerateKeyPair().catch(() => null);
                        const fp = await getKeyFingerprint(pubJwk || pair?.publicKeyJwk || data.publicKey, user.uid);
                        if (!cancelled) setKeyFingerprint(fp);
                    }).catch(() => {});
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
    
    const shareDirectLink = async () => {
        if (!profile?.skid) return;
        const link = `https://silent-key.in/chat?connect=${profile.skid}`;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: "Chat with me on Silent Key",
                    text: "Chat with me on Silent Key (No phone number needed!):",
                    url: link
                });
                return;
            } catch (e) {}
        }
        try {
            await navigator.clipboard.writeText(link);
            setToast({ type: "success", message: "Direct chat link copied to clipboard!" });
        } catch {
            setToast({ type: "info", message: link });
        }
    };

    const shareExpiringInviteLink = async () => {
        if (!profile?.skid) return;
        const exp = Date.now() + 24 * 60 * 60 * 1000;
        const link = `https://silent-key.in/chat?connect=${profile.skid}&exp=${exp}`;
        try {
            await navigator.clipboard.writeText(link);
            setToast({ type: "success", message: "⏱️ 24-Hour Expiring Invite Link copied!" });
        } catch {
            setToast({ type: "info", message: link });
        }
    };

    const saveEphemeralStatus = (textVal) => {
        const clean = (textVal !== undefined ? textVal : ephemeralStatus).trim().slice(0, 40);
        setEphemeralStatus(clean);
        try {
            if (!clean) {
                localStorage.removeItem("silentKeyStatus_v10");
                window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { statusText: "" } }));
                setToast({ type: "info", message: "24h status cleared." });
            } else {
                const payload = { text: clean, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
                localStorage.setItem("silentKeyStatus_v10", JSON.stringify(payload));
                window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { statusText: clean } }));
                setToast({ type: "success", message: `24h status set to "${clean}"` });
            }
        } catch {}
    };

    const saveStealthPinConfig = () => {
        const clean = stealthPinInput.replace(/[^0-9]/g, "").slice(0, 6);
        if (clean && clean.length < 4) {
            setToast({ type: "error", message: "Stealth PIN must be 4 to 6 digits (or leave blank to disable)." });
            return;
        }
        setStealthPin(clean);
        setStealthPinInput(clean);
        setToast({ type: "success", message: clean ? "🔒 Stealth App Lock PIN enabled!" : "Stealth PIN removed." });
    };

    const toggleBlurOnHide = () => {
        const next = !blurOnHideState;
        setBlurOnHide(next);
        setBlurOnHideState(next);
        setToast({ type: "success", message: next ? "🛡️ Auto-Blur on Tab Switch enabled." : "Auto-Blur on Tab Switch disabled." });
    };

    const copyEmbedBadge = async () => {
        if (!profile?.skid) return;
        const badgeMarkdown = `[![Chat on Silent Key](https://img.shields.io/badge/Chat_on-Silent_Key-3b82f6?style=flat&logo=shield)](https://silent-key.in/chat?connect=${profile.skid})`;
        try {
            await navigator.clipboard.writeText(badgeMarkdown);
            setToast({ type: "success", message: "Markdown badge copied! Paste in GitHub README or portfolio." });
        } catch {
            setToast({ type: "info", message: badgeMarkdown });
        }
    };

    const handleExportKeyBackup = async () => {
        try {
            const jsonText = await exportIdentityKeyBackup();
            const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `SilentKey_E2EE_Key_${profile?.skid || "Backup"}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setToast({ type: "success", message: "E2EE key backup downloaded! Keep this file safe." });
        } catch (err) {
            setToast({ type: "error", message: err.message || "Could not export E2EE key backup." });
        }
    };

    const handleImportKeyBackup = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const text = await file.text();
            const newFp = await importIdentityKeyBackup(text, auth.currentUser?.uid, db);
            setKeyFingerprint(newFp);
            setToast({ type: "success", message: "E2EE Identity Key restored and synced!" });
        } catch (err) {
            setToast({ type: "error", message: err.message || "Invalid key backup file." });
        }
    };

    const toggleSound = () => {
        const next = !soundEnabled;
        setSoundEnabled(next);
        setSoundState(next);
        if (next) playMessageChime();
        setToast({ type: "success", message: next ? "Sound alerts enabled." : "Sound alerts muted." });
    };

    const handleSelectTheme = (themeId) => {
        applyTheme(themeId);
        setCurrentTheme(themeId);
        setToast({ type: "success", message: "Theme updated." });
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
    return (_jsxs("div", { className: "page", children: [_jsx("div", { className: "page-title", children: "Settings" }), _jsx("div", { className: "page-sub", children: "Manage profile, reviews, blocked users, and privacy controls" }), _jsxs("div", { className: "card settings-avatar-section", children: [_jsx(Avatar, { photoURL: profile.photoURL, nickname: profile.nickname, size: 88, online: true }), _jsx("div", { className: "avatar-page-name", children: profile.nickname }), _jsx("div", { className: "settings-skid-box", onClick: copySkid, title: "Tap to copy", children: profile.skid }), profile.email && _jsx("div", { className: "settings-email", children: profile.email }),
            _jsxs("div", { style: { display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap", justifyContent: "center" }, children: [
                _jsx("button", { type: "button", className: "ghost sm", onClick: shareDirectLink, children: "🔗 Share Direct Link" }),
                _jsx("button", { type: "button", className: "ghost sm", onClick: shareExpiringInviteLink, children: "⏱️ 24h Expiring Link" }),
                _jsx("button", { type: "button", className: "ghost sm", onClick: copyEmbedBadge, children: "🏷️ Copy Markdown Badge" })
            ] })] }), _jsxs("div", { className: "card", children: [
            _jsx("div", { className: "card-title", children: "Appearance & Themes" }),
            _jsx("p", { className: "settings-note", children: "Select a custom color theme or browse the Wikipedia Theme Studio for dynamic wallpapers." }),
            _jsx("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "10px", margin: "14px 0" }, children: AVAILABLE_THEMES.map((t) => (
                _jsxs("button", {
                    key: t.id,
                    type: "button",
                    onClick: () => handleSelectTheme(t.id),
                    style: {
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        padding: "10px",
                        borderRadius: "8px",
                        background: t.bg,
                        border: currentTheme === t.id ? "2px solid var(--primary)" : "1px solid var(--border)",
                        color: "#fff",
                        cursor: "pointer",
                        textAlign: "left",
                        transition: "all 0.2s"
                    },
                    children: [
                        _jsx("div", { style: { display: "flex", alignItems: "center", gap: "6px", width: "100%", marginBottom: "4px" }, children: [
                            _jsx("span", { style: { width: "12px", height: "12px", borderRadius: "50%", background: t.primary } }),
                            _jsx("strong", { style: { fontSize: "0.82rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: t.name })
                        ] }),
                        _jsx("span", { style: { fontSize: "0.7rem", color: "#94a3b8", lineHeight: 1.2 }, children: currentTheme === t.id ? "✓ Active" : t.id })
                    ]
                })
            )) }),
            _jsxs("div", { style: { display: "flex", gap: "10px", marginTop: "12px" }, children: [
                _jsx("button", { className: "ghost", onClick: () => setShowWikiModal(true), children: "🌐 Wikipedia Theme Studio" }),
                _jsx("button", { className: "ghost", onClick: () => setShowQrModal(true), children: "📱 Show My QR Code" })
            ] })
        ] }),
        _jsxs("div", { className: "card", children: [
            _jsx("div", { className: "card-title", children: "Profile & 24-Hour Ephemeral Status" }),
            _jsxs("div", { className: "field", children: [
                _jsx("label", { htmlFor: "nickname", children: "Nickname" }),
                _jsx("input", { id: "nickname", value: nickname, onChange: (e) => setNickname(e.target.value), maxLength: 25, placeholder: "Your display name" })
            ] }),
            _jsx("button", { onClick: saveProfile, disabled: saving, children: saving ? "Saving…" : "Save Nickname" }),
            _jsxs("div", { className: "field", style: { marginTop: "18px", paddingTop: "16px", borderTop: "1px solid var(--border)" }, children: [
                _jsx("label", { htmlFor: "ephemeral-status", children: "24-Hour Ephemeral Status Note (Auto-clears in 24h)" }),
                _jsxs("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }, children: [
                    ["🟢 Available", "⚡ Deep Work", "🎮 Gaming", "📵 Busy", "🔒 Encrypted Only"].map((preset) => (
                        _jsx("button", {
                            key: preset,
                            type: "button",
                            className: "ghost xs",
                            onClick: () => saveEphemeralStatus(preset),
                            children: preset
                        })
                    ))
                ] }),
                _jsxs("div", { className: "search-row", children: [
                    _jsx("input", { id: "ephemeral-status", value: ephemeralStatus, onChange: (e) => setEphemeralStatus(e.target.value), maxLength: 40, placeholder: "Set a 24h status badge…" }),
                    _jsx("button", { type: "button", onClick: () => saveEphemeralStatus(ephemeralStatus), children: "Set Status" }),
                    ephemeralStatus && _jsx("button", { type: "button", className: "ghost", onClick: () => saveEphemeralStatus(""), children: "Clear" })
                ] })
            ] })
        ] }),
        _jsxs("div", { className: "card", children: [
            _jsx("div", { className: "card-title", children: "🛡️ Stealth App Lock & Panic Decoy (v10.0)" }),
            _jsx("p", { className: "settings-note", children: "Protect your active session with a 4-digit PIN, automatic privacy blur when switching tabs, and a Double-Escape (Esc × 2) Panic Decoy scratchpad." }),
            _jsxs("div", { className: "field", children: [
                _jsx("label", { htmlFor: "stealth-pin", children: "4-Digit App Lock PIN (Leave empty to disable)" }),
                _jsxs("div", { className: "search-row", children: [
                    _jsx("input", {
                        id: "stealth-pin",
                        type: "password",
                        inputMode: "numeric",
                        maxLength: 6,
                        value: stealthPinInput,
                        onChange: (e) => setStealthPinInput(e.target.value.replace(/[^0-9]/g, "")),
                        placeholder: "e.g. 2580"
                    }),
                    _jsx("button", { type: "button", onClick: saveStealthPinConfig, children: stealthPinInput ? "Save PIN" : "Clear PIN" })
                ] })
            ] }),
            _jsxs("div", { className: "settings-status-row", style: { marginTop: "10px" }, children: [
                _jsx("span", { children: "Auto-Blur on Tab Switch" }),
                _jsx("button", { type: "button", className: "ghost xs", onClick: toggleBlurOnHide, children: blurOnHideState ? "🛡️ Enabled" : "Disabled" })
            ] }),
            _jsxs("div", { style: { display: "flex", gap: "8px", marginTop: "14px", flexWrap: "wrap" }, children: [
                _jsx("button", { type: "button", className: "ghost sm", onClick: () => triggerImmediateLock(false), children: "🔒 Lock Screen Now" }),
                _jsx("button", { type: "button", className: "ghost sm", onClick: () => triggerImmediateLock(true), children: "📝 Launch Decoy Pad (Esc × 2)" })
            ] })
        ] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Write a Review" }), _jsx("p", { className: "settings-note", children: "Send feedback, bugs, feature requests, or complaints. Only admins can view submitted reviews." }), _jsxs("div", { className: "settings-grid-2", children: [_jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "review-rating", children: "Rating" }), _jsx("select", { id: "review-rating", value: reviewRating, onChange: (e) => setReviewRating(e.target.value), children: [5, 4, 3, 2, 1].map((n) => _jsxs("option", { value: n, children: ["★".repeat(n), " ", n, "/5"] }, n)) })] }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "review-type", children: "Type" }), _jsx("select", { id: "review-type", value: reviewType, onChange: (e) => setReviewType(e.target.value), children: REVIEW_TYPES.map((type) => _jsx("option", { value: type, children: type }, type)) })] })] }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "review-text", children: "Review" }), _jsx("textarea", { id: "review-text", className: "settings-textarea", rows: 4, value: reviewText, maxLength: 600, onChange: (e) => setReviewText(e.target.value), placeholder: "Tell us what works, what broke, or what should improve." }), _jsxs("div", { className: "auth-char-count", children: [reviewText.length, "/600"] })] }), _jsx("button", { onClick: submitReview, disabled: sendingReview, children: sendingReview ? "Sending…" : "Submit Review" })] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Blocked Users" }), _jsx("p", { className: "settings-note", children: "See users you blocked in one-to-one chats and unblock them if needed." }), _jsx("button", { className: "ghost", onClick: loadBlockedUsers, disabled: loadingBlocked, children: loadingBlocked ? "Loading…" : blockedLoaded ? "Refresh Blocked Users" : "Show Blocked Users" }), blockedLoaded && (_jsx("div", { className: "settings-list", children: blockedUsers.length === 0 ? (_jsx("div", { className: "admin-empty-row", children: "No blocked users." })) : (blockedUsers.map((item) => (_jsxs("div", { className: "settings-list-row", children: [_jsx(Avatar, { photoURL: item.photoURL, nickname: item.nickname, size: 42 }), _jsxs("div", { className: "settings-list-info", children: [_jsx("strong", { children: item.nickname }), _jsx("span", { children: item.skid })] }), _jsx("button", { className: "ghost sm", onClick: () => unblockUser(item), children: "Unblock" })] }, item.conversationId)))) }))] }), _jsxs("div", { className: "card", children: [
            _jsx("div", { className: "card-title", children: "🔒 End-to-End Encryption (E2EE)" }),
            _jsx("p", { className: "settings-note", children: "Your messages are encrypted on-device using ECDH NIST P-256 key exchange, HKDF-SHA256, and 256-bit AES-GCM before reaching Firestore." }),
            _jsxs("div", { className: "settings-status-row", children: [
                _jsx("span", { children: "Cipher Suite" }),
                _jsx("strong", { style: { color: "#34d399" }, children: "ECDH P-256 + AES-256-GCM" })
            ] }),
            _jsxs("div", { className: "settings-status-row", style: { marginTop: "8px" }, children: [
                _jsx("span", { children: "Key Fingerprint" }),
                _jsx("code", {
                    style: { color: "#34d399", fontWeight: 700, cursor: "pointer" },
                    title: "Click to copy fingerprint",
                    onClick: () => {
                        navigator.clipboard?.writeText(keyFingerprint);
                        setToast({ type: "success", message: "Key fingerprint copied!" });
                    },
                    children: keyFingerprint
                })
            ] }),
            _jsxs("div", { style: { display: "flex", gap: "10px", marginTop: "14px", flexWrap: "wrap" }, children: [
                _jsx("button", { type: "button", className: "ghost sm", onClick: handleExportKeyBackup, children: "🔑 Export Key Backup (.json)" }),
                _jsx("label", { className: "button-like ghost sm", htmlFor: "import-e2ee-key", style: { cursor: "pointer", margin: 0 }, children: "📥 Import Key Backup" }),
                _jsx("input", { id: "import-e2ee-key", className: "visually-hidden-file", type: "file", accept: ".json,application/json", onChange: handleImportKeyBackup })
            ] })
        ] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Notifications" }), _jsx("p", { className: "settings-note", children: "Browser notifications work when Silent Key is open in a tab or running in the background." }), _jsxs("div", { className: "settings-status-row", children: [_jsx("span", { children: "Status" }), _jsx("strong", { children: notificationStatus })] }),
            _jsxs("div", { className: "settings-status-row", style: { marginTop: "8px" }, children: [
                _jsx("span", { children: "Audio alerts" }),
                _jsx("button", { type: "button", className: "ghost xs", onClick: toggleSound, children: soundEnabled ? "🔊 Sound: On" : "🔇 Sound: Off" })
            ] }), getNotificationsEnabled() ? (_jsx("button", { className: "ghost", onClick: turnOffNotifications, children: "Turn Off Notifications" })) : (_jsx("button", { onClick: turnOnNotifications, disabled: !notificationsSupported(), children: "Enable Message Notifications" }))] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Chat History & 25 MB Media Storage" }), _jsx("p", { className: "settings-note", children: "Messages are kept permanently without 7-day auto-deletion. For fast performance, chats load the last 7 days of message history by default, and oldest media is automatically removed when a chat's media exceeds 25 MB." }), _jsxs("div", { className: "settings-status-row", children: [_jsx("span", { children: "Chat Load Window" }), _jsx("strong", { children: "Last 7 days (No auto-delete)" })] }), _jsxs("div", { className: "settings-status-row", style: { marginTop: "6px" }, children: [_jsx("span", { children: "Per-Chat Media Cap" }), _jsx("strong", { children: "25 MB (Auto-cleans oldest media)" })] })] }), _jsxs("div", { className: "card", children: [_jsx("div", { className: "card-title", children: "Account" }), _jsx("p", { className: "settings-note", children: "Silent Key uses Google Sign-In, so there's no separate password to manage here." }), _jsx("button", { className: "danger", onClick: logout, children: "Logout" })] }), showWikiModal && _jsx(WikipediaThemeModal, { onClose: () => setShowWikiModal(false), onApplied: () => setToast({ type: "success", message: "Theme applied!" }) }),
        showQrModal && profile && _jsx(QRCodeModal, { skid: profile.skid, nickname: profile.nickname, onClose: () => setShowQrModal(false) }),
        toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
