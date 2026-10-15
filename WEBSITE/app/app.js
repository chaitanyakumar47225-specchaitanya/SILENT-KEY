import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase.js?v=8.5.0";
import { getStoredTheme, applyTheme } from "./utils/theme.js?v=8.5.0";
import withTimeout from "./utils/withtimeout.js?v=8.5.0";
import { getGoogleProfilePhoto } from "./utils/googleprofilephoto.js?v=8.5.0";
import Login from "./pages/login.js?v=8.5.0";
import ForcedAdOverlay from "./components/forcedadoverlay.js?v=8.5.0";

const Layout = lazy(() => import("./components/layout.js?v=8.3.0"));
const ModerationScreen = lazy(() => import("./components/moderationscreen.js?v=8.3.0"));
const Setup = lazy(() => import("./pages/setup.js?v=8.3.0"));
const Success = lazy(() => import("./pages/success.js?v=8.3.0"));
const Chat = lazy(() => import("./pages/chat.js?v=8.3.0"));
const Conversation = lazy(() => import("./pages/conversation.js?v=8.3.0"));
const Settings = lazy(() => import("./pages/settings.js?v=8.3.0"));
const AvatarPage = lazy(() => import("./pages/avatarpage.js?v=8.3.0"));
const Admin = lazy(() => import("./pages/admin.js?v=8.3.0"));

const ADMIN_EMAIL = (typeof window !== "undefined" && window.__SILENT_KEY_ADMIN_EMAIL) || "silent.key.msg@gmail.com";
const AUTH_STARTUP_FALLBACK_MS = 12000;
const PROFILE_CHECK_TIMEOUT_MS = 10000;

function AuthErrorScreen() {
    return (_jsx("div", { className: "blocked-screen", children: _jsxs("div", { className: "blocked-card", children: [
        _jsx("div", { className: "blocked-icon", children: "⚠️" }),
        _jsx("h2", { className: "blocked-title", children: "Couldn't verify your account" }),
        _jsx("p", { className: "blocked-body", children: "Silent Key could not confirm your account status. Check your connection, then refresh the page." }),
        _jsx("button", { type: "button", onClick: () => window.location.reload(), children: "Refresh" }),
        _jsx("button", { type: "button", className: "auth-submit-secondary", onClick: () => { window.location.href = "/login"; }, children: "Return to sign in" }),
    ] }) }));
}

function Loading() {
    return (_jsx("div", { className: "loading-center loading-full", children: _jsx("div", { className: "spinner" }) }));
}

function Protected({ user, children }) {
    if (!user) {
        const search = typeof window !== "undefined" ? (window.location.search || "") : "";
        return _jsx(Navigate, { to: `/login${search}`, replace: true });
    }
    return children;
}

function AdminOnly({ user, children }) {
    if (!user)
        return _jsx(Navigate, { to: "/login", replace: true });
    const isAdmin = user.email === ADMIN_EMAIL || Boolean(user.claims?.admin);
    if (!isAdmin)
        return _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true });
    return children;
}

export default function App() {
    // Capture direct chat invite parameter (?connect=SK-XXXXXX or ?to=SK-XXXXXX) immediately
    // before React Router <Protected> redirects unauthenticated visitors to /login.
    try {
        if (typeof window !== "undefined" && window.location.search) {
            const params = new URLSearchParams(window.location.search);
            const connectTarget = (params.get("connect") || params.get("to") || "").trim().toUpperCase();
            if (connectTarget) {
                sessionStorage.setItem("silentkey_pending_connect", connectTarget);
                localStorage.setItem("silentkey_pending_connect", connectTarget);
            }
        }
    } catch {}

    useEffect(() => {
        const publicPages = [
            '/advertise', '/advertise.html',
            '/contact', '/contact.html',
            '/contact-success', '/contact-success.html',
            '/about', '/about.html',
            '/features', '/features.html',
            '/how-it-works', '/how-it-works.html',
            '/guides', '/guides.html',
            '/security', '/security.html',
            '/safety', '/safety.html',
            '/help', '/help.html',
            '/privacy', '/privacy.html',
            '/terms', '/terms.html',
            '/account-deletion', '/account-deletion.html',
            '/message-retention', '/message-retention.html',
            '/metadata-read-receipts-presence', '/metadata-read-receipts-presence.html',
            '/safe-private-chat-checklist', '/safe-private-chat-checklist.html',
            '/sk-id-vs-phone-number', '/sk-id-vs-phone-number.html',
            '/temporary-message-lifecycle', '/temporary-message-lifecycle.html',
            '/firebase-chat-security-basics', '/firebase-chat-security-basics.html',
            '/community-guidelines', '/community-guidelines.html',
            '/browser-notifications-privacy', '/browser-notifications-privacy.html'
        ];
        const p = window.location.pathname;
        if (publicPages.includes(p)) {
            const dest = p.endsWith('.html') ? p : (p + '.html');
            window.location.replace(dest);
        }
    }, []);
    const [authState, setAuthState] = useState("loading");
    const [user, setUser] = useState(null);
    const [suspendedUntil, setSuspendedUntil] = useState(null);
    const [moderation, setModeration] = useState({});

    useEffect(() => {
        let active = true;
        let checkVersion = 0;

        const clearModerationState = () => {
            setModeration({});
            setSuspendedUntil(null);
        };

        const startupTimer = window.setTimeout(() => {
            if (!active)
                return;

            // Do not trap visitors on a spinner if browser persistence starts slowly.
            // A later Firebase observer result is still allowed to replace this state.
            setUser(null);
            clearModerationState();
            setAuthState("out");
        }, AUTH_STARTUP_FALLBACK_MS);

        const settleStartup = () => {
            window.clearTimeout(startupTimer);
        };

        const handleAuthUser = async (firebaseUser) => {
            const thisCheck = ++checkVersion;

            if (!active)
                return;

            settleStartup();

            if (!firebaseUser) {
                setUser(null);
                clearModerationState();
                setAuthState("out");
                return;
            }

            try {
                const userRef = doc(db, "users", firebaseUser.uid);
                const snap = await withTimeout(
                    getDoc(userRef),
                    PROFILE_CHECK_TIMEOUT_MS,
                    "user status check"
                );

                if (!active || thisCheck !== checkVersion)
                    return;

                if (!snap.exists()) {
                    clearModerationState();
                    setUser(firebaseUser);
                    setAuthState("setup");
                    return;
                }

                const data = snap.data() || {};
                const moderationDetails = {
                    actionId: data.moderationActionId || "",
                    actionType: data.moderationActionType || "",
                    reason: data.moderationReason || "",
                    note: data.moderationNote || "",
                    createdAt: data.moderationCreatedAt || null,
                };

                if (data.blocked === true) {
                    setUser(firebaseUser);
                    setModeration(moderationDetails);
                    setSuspendedUntil(null);
                    setAuthState("blocked");
                    return;
                }

                if (data.suspendedUntil) {
                    const until = data.suspendedUntil.toDate
                        ? data.suspendedUntil.toDate().getTime()
                        : Number(data.suspendedUntil || 0);

                    if (until > Date.now()) {
                        setUser(firebaseUser);
                        setModeration(moderationDetails);
                        setSuspendedUntil(until);
                        setAuthState("suspended");
                        return;
                    }
                }

                if (!data.skid) {
                    clearModerationState();
                    setUser(firebaseUser);
                    setAuthState("setup");
                    return;
                }

                const profilePatch = {
                    lastLogin: serverTimestamp(),
                    lastSeen: serverTimestamp(),
                    online: true,
                };
                const googlePhotoURL = getGoogleProfilePhoto(firebaseUser);
                if (googlePhotoURL && !data.photoURL)
                    profilePatch.photoURL = googlePhotoURL;

                updateDoc(userRef, profilePatch).catch((error) => {
                    console.warn("Profile presence update failed:", error);
                });

                clearModerationState();
                setUser(firebaseUser);
                setAuthState("ok");
            }
            catch (error) {
                console.warn("Auth profile check retry on mobile wakeup:", error);
                try {
                    await new Promise((r) => setTimeout(r, 750));
                    const retrySnap = await withTimeout(getDoc(doc(db, "users", firebaseUser.uid)), 8000, "retry status check");
                    if (!active || thisCheck !== checkVersion) return;
                    if (!retrySnap.exists() || !retrySnap.data()?.skid) {
                        clearModerationState();
                        setUser(firebaseUser);
                        setAuthState("setup");
                        return;
                    }
                } catch {}

                if (!active || thisCheck !== checkVersion)
                    return;

                clearModerationState();
                setUser(firebaseUser);
                setAuthState("ok");
            }
        };

        let unsubscribe = () => {};

        try {
            unsubscribe = onAuthStateChanged(
                auth,
                handleAuthUser,
                (error) => {
                    console.error("Firebase Auth observer failed:", error);
                    if (!active)
                        return;
                    settleStartup();
                    setUser(null);
                    clearModerationState();
                    setAuthState("out");
                }
            );
        }
        catch (error) {
            console.error("Firebase Auth observer could not start:", error);
            settleStartup();
            setUser(null);
            clearModerationState();
            setAuthState("out");
        }

        return () => {
            active = false;
            checkVersion += 1;
            window.clearTimeout(startupTimer);
            unsubscribe();
        };
    }, []);

    if (authState === "loading")
        return _jsx(Loading, {});
    if (authState === "blocked")
        return _jsx(Suspense, { fallback: _jsx(Loading, {}), children: _jsx(ModerationScreen, { type: "block", moderation }) });
    if (authState === "suspended")
        return _jsx(Suspense, { fallback: _jsx(Loading, {}), children: _jsx(ModerationScreen, { type: "suspension", until: suspendedUntil, moderation }) });
    if (authState === "error")
        return _jsx(AuthErrorScreen, {});

    if (authState === "setup") {
        return (_jsx(Suspense, { fallback: _jsx(Loading, {}), children: _jsxs(Routes, { children: [
            _jsx(Route, { path: "/setup", element: user ? _jsx(Setup, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
            _jsx(Route, { path: "/success", element: user ? _jsx(Success, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
            _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/setup", replace: true }) }),
        ] }) }));
    }

    return (_jsxs(Suspense, { fallback: _jsx(Loading, {}), children: [
        _jsx(ForcedAdOverlay, {}),
        _jsxs(Routes, { children: [
            _jsx(Route, { path: "/login", element: user ? _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true }) : _jsx(Login, {}) }),
            _jsx(Route, { path: "/login.html", element: user ? _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true }) : _jsx(Login, {}) }),
            _jsx(Route, { path: "/app.html", element: user ? _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true }) : _jsx(Login, {}) }),
            _jsx(Route, { path: "/app", element: user ? _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true }) : _jsx(Login, {}) }),
            _jsx(Route, { path: "/setup", element: user ? _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true }) : _jsx(Navigate, { to: "/login", replace: true }) }),
            _jsx(Route, { path: "/success", element: user ? _jsx(Success, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
            _jsxs(Route, { element: _jsx(Protected, { user, children: _jsx(Layout, {}) }), children: [
                _jsx(Route, { path: "/chat", element: _jsx(Chat, {}) }),
                _jsx(Route, { path: "/chat/:id", element: _jsx(Conversation, {}) }),
                _jsx(Route, { path: "/settings", element: _jsx(Settings, {}) }),
                _jsx(Route, { path: "/avatar", element: _jsx(AvatarPage, {}) }),
                _jsx(Route, { path: "/admin", element: _jsx(AdminOnly, { user, children: _jsx(Admin, {}) }) }),
            ] }),
            _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/login", replace: true }) }),
        ] })
    ] }));
}
