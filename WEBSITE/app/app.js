import { ensureUserCryptoKey } from "./utils/crypto.js";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, lazy, Suspense, Component } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase.js";
import withTimeout from "./utils/withtimeout.js";
import { getGoogleProfilePhoto } from "./utils/googleprofilephoto.js";
import Login from "./pages/login.js";

const Layout = lazy(() => import("./components/Layout.js"));
const ModerationScreen = lazy(() => import("./components/ModerationScreen.js"));
const Setup = lazy(() => import("./pages/Setup.js"));
const Success = lazy(() => import("./pages/Success.js"));
const Chat = lazy(() => import("./pages/Chat.js"));
const Conversation = lazy(() => import("./pages/Conversation.js"));
const Settings = lazy(() => import("./pages/Settings.js"));
const AvatarPage = lazy(() => import("./pages/AvatarPage.js"));
const Admin = lazy(() => import("./pages/Admin.js"));

const ADMIN_EMAIL = (typeof window !== "undefined" && window.__SILENT_KEY_ADMIN_EMAIL) || "chaitanyakumar47225@gmail.com";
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

class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }
    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }
    componentDidCatch(error, errorInfo) {
        console.error("[Silent Key] UI render crash caught by ErrorBoundary:", error, errorInfo);
    }
    render() {
        if (this.state.hasError) {
            return _jsxs("div", {
                className: "page",
                style: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "80vh", padding: "24px", textAlign: "center" },
                children: [
                    _jsx("div", { style: { fontSize: "48px", marginBottom: "16px" }, children: "⚠️" }),
                    _jsx("h2", { style: { color: "var(--text)", fontSize: "1.4rem", marginBottom: "8px" }, children: "Something went wrong loading this screen" }),
                    _jsx("p", { style: { color: "var(--text-muted)", maxWidth: "420px", marginBottom: "20px" }, children: "A rendering issue occurred. Click refresh or return to your chats." }),
                    _jsxs("div", { style: { display: "flex", gap: "10px" }, children: [
                        _jsx("button", { type: "button", className: "primary", onClick: () => window.location.reload(), children: "Refresh Page" }),
                        _jsx("button", { type: "button", className: "secondary", onClick: () => { window.location.href = "/chat"; }, children: "Back to Chats" })
                    ] }),
                    this.state.error && _jsx("pre", { style: { marginTop: "24px", padding: "12px", background: "rgba(0,0,0,0.5)", borderRadius: "8px", fontSize: "0.75rem", color: "#f87171", maxWidth: "90vw", overflowX: "auto" }, children: String(this.state.error.stack || this.state.error) })
                ]
            });
        }
        return this.props.children;
    }
}

function Loading() {
    return (_jsx("div", { className: "loading-center loading-full", children: _jsx("div", { className: "spinner" }) }));
}

function Protected({ user, children }) {
    if (!user)
        return _jsx(Navigate, { to: "/login", replace: true });
    return children;
}

function AdminOnly({ user, children }) {
    if (!user)
        return _jsx(Navigate, { to: "/login", replace: true });
    const isAdmin = user.email === ADMIN_EMAIL || Boolean(user.claims?.admin);
    if (!isAdmin)
        return _jsx(Navigate, { to: "/chat", replace: true });
    return children;
}

export default function App() {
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

                ensureUserCryptoKey(firebaseUser.uid, data, db).catch((err) => console.warn("[E2EE] Key sync error:", err));
                updateDoc(userRef, profilePatch).catch((error) => {
                    console.warn("Profile presence update failed:", error);
                });

                clearModerationState();
                setUser(firebaseUser);
                setAuthState("ok");
            }
            catch (error) {
                console.error("Auth profile check failed:", error);

                if (!active || thisCheck !== checkVersion)
                    return;

                clearModerationState();
                setUser(firebaseUser);
                setAuthState("error");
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
        return (_jsx(ErrorBoundary, { children: _jsx(Suspense, { fallback: _jsx(Loading, {}), children: _jsxs(Routes, { children: [
            _jsx(Route, { path: "/setup", element: user ? _jsx(Setup, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
            _jsx(Route, { path: "/success", element: user ? _jsx(Success, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
            _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/setup", replace: true }) }),
        ] }) }) }));
    }

    return (_jsx(ErrorBoundary, { children: _jsx(Suspense, { fallback: _jsx(Loading, {}), children: _jsxs(Routes, { children: [
        _jsx(Route, { path: "/login", element: user ? _jsx(Navigate, { to: "/chat", replace: true }) : _jsx(Login, {}) }),
        _jsx(Route, { path: "/login.html", element: user ? _jsx(Navigate, { to: "/chat", replace: true }) : _jsx(Login, {}) }),
        _jsx(Route, { path: "/app.html", element: user ? _jsx(Navigate, { to: "/chat", replace: true }) : _jsx(Login, {}) }),
        _jsx(Route, { path: "/app", element: user ? _jsx(Navigate, { to: "/chat", replace: true }) : _jsx(Login, {}) }),
        _jsx(Route, { path: "/setup", element: user ? _jsx(Navigate, { to: "/chat", replace: true }) : _jsx(Navigate, { to: "/login", replace: true }) }),
        _jsx(Route, { path: "/setup.html", element: user ? _jsx(Navigate, { to: "/chat", replace: true }) : _jsx(Navigate, { to: "/login", replace: true }) }),
        _jsx(Route, { path: "/success", element: user ? _jsx(Success, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
        _jsx(Route, { path: "/success.html", element: user ? _jsx(Success, {}) : _jsx(Navigate, { to: "/login", replace: true }) }),
        _jsxs(Route, { element: _jsx(Protected, { user, children: _jsx(Layout, {}) }), children: [
            _jsx(Route, { path: "/chat", element: _jsx(Chat, {}) }),
            _jsx(Route, { path: "/chat.html", element: _jsx(Chat, {}) }),
            _jsx(Route, { path: "/chat/:id", element: _jsx(Conversation, {}) }),
            _jsx(Route, { path: "/conversation", element: _jsx(Chat, {}) }),
            _jsx(Route, { path: "/conversation/:id", element: _jsx(Conversation, {}) }),
            _jsx(Route, { path: "/settings", element: _jsx(Settings, {}) }),
            _jsx(Route, { path: "/settings.html", element: _jsx(Settings, {}) }),
            _jsx(Route, { path: "/avatar", element: _jsx(AvatarPage, {}) }),
            _jsx(Route, { path: "/avatar.html", element: _jsx(AvatarPage, {}) }),
            _jsx(Route, { path: "/admin", element: _jsx(AdminOnly, { user, children: _jsx(Admin, {}) }) }),
            _jsx(Route, { path: "/admin.html", element: _jsx(AdminOnly, { user, children: _jsx(Admin, {}) }) }),
        ] }),
        _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/login", replace: true }) }),
    ] }) }) }));
}
