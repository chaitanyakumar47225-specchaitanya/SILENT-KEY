import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase.js?v=12.0.0";
import { getStoredTheme, applyTheme } from "./utils/theme.js?v=12.0.0";
import withTimeout from "./utils/withtimeout.js?v=12.0.0";
import { getGoogleProfilePhoto } from "./utils/googleprofilephoto.js?v=12.0.0";
import Login from "./pages/login.js?v=12.0.0";
import { fetchAdsForPlacement } from "./utils/campaigns.js?v=12.0.0";

import Layout from "./components/layout.js?v=12.0.0";
const ModerationScreen = lazy(() => import("./components/moderationscreen.js?v=12.0.0"));
const Setup = lazy(() => import("./pages/setup.js?v=12.0.0"));
const Success = lazy(() => import("./pages/success.js?v=12.0.0"));
import SilentAI from "./pages/silentai.js?v=12.0.0";
import Chat from "./pages/chat.js?v=12.0.0";
import Conversation from "./pages/conversation.js?v=12.0.0";
import Settings from "./pages/settings.js?v=12.0.0";
import AvatarPage from "./pages/avatarpage.js?v=12.0.0";
const Admin = lazy(() => import("./pages/admin.js?v=12.0.0"));

const ADMIN_EMAILS = ["silent.key.msg@gmail.com", "chaitanyakumar47225@gmail.com"];
const ADMIN_EMAIL = "silent.key.msg@gmail.com";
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
    const isAdmin = (ADMIN_EMAILS.includes((user.email || "").toLowerCase()) || user.email === ADMIN_EMAIL) || Boolean(user.claims?.admin);
    if (!isAdmin)
        return _jsx(Navigate, { to: `/chat${typeof window !== "undefined" ? (window.location.search || "") : ""}`, replace: true });
    return children;
}

function ForcedAdOverlay() {
    const [ad, setAd] = useState(null);
    const [remainingSeconds, setRemainingSeconds] = useState(5);
    const [canSkip, setCanSkip] = useState(false);
    const [isMuted, setIsMuted] = useState(true);
    const [visible, setVisible] = useState(false);
    const videoRef = useRef(null);

    useEffect(() => {
        let mounted = true;
        const checkForcedAd = async () => {
            try {
                if (typeof window !== "undefined") {
                    const p = window.location.pathname || "";
                    if (p.startsWith("/login") || p.startsWith("/admin") || p.startsWith("/setup")) {
                        return;
                    }
                }
                if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("silentkey_forced_ad_seen")) {
                    return;
                }
                const ads = await fetchAdsForPlacement("forced_overlay");
                if (!mounted || !ads || ads.length === 0) return;

                const chosen = ads[Math.floor(Math.random() * ads.length)];
                if (!chosen || !chosen.videoUrl) return;

                const skipCap = Math.min(5, Math.max(1, Number(chosen.forcedSkipSeconds) || 5));
                setAd(chosen);
                setRemainingSeconds(skipCap);
                setCanSkip(false);
                setVisible(true);

                let left = skipCap;
                const timer = setInterval(() => {
                    left -= 1;
                    if (left <= 0) {
                        clearInterval(timer);
                        setRemainingSeconds(0);
                        setCanSkip(true);
                    } else {
                        setRemainingSeconds(left);
                    }
                }, 1000);

                return () => clearInterval(timer);
            } catch (err) {
                console.warn("Forced ad check failed:", err);
            }
        };

        checkForcedAd();
        return () => { mounted = false; };
    }, []);

    const handleSkip = () => {
        if (!canSkip) return;
        if (typeof sessionStorage !== "undefined") {
            sessionStorage.setItem("silentkey_forced_ad_seen", "true");
        }
        setVisible(false);
    };

    const toggleSound = () => {
        if (videoRef.current) {
            videoRef.current.muted = !videoRef.current.muted;
            setIsMuted(videoRef.current.muted);
        }
    };

    if (!visible || !ad) return null;

    const videoSrc = ad.videoUrl || "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=12.0.0";
    const destUrl = ad.destinationUrl || "https://twincraft.netlify.app/";

    return (
        _jsxs("div", {
            className: "forced-ad-backdrop",
            style: {
                position: "fixed",
                inset: 0,
                zIndex: 999999,
                backgroundColor: "rgba(5, 7, 10, 0.94)",
                backdropFilter: "blur(12px)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "20px",
                boxSizing: "border-box"
            },
            children: [
                _jsxs("div", {
                    className: "forced-ad-topbar",
                    style: {
                        position: "absolute",
                        top: "16px",
                        left: "20px",
                        right: "20px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        zIndex: 10
                    },
                    children: [
                        _jsxs("div", {
                            style: { display: "flex", alignItems: "center", gap: "8px" },
                            children: [
                                _jsx("span", {
                                    style: {
                                        background: "rgba(52, 211, 153, 0.2)",
                                        border: "1px solid rgba(52, 211, 153, 0.4)",
                                        color: "#34d399",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        textTransform: "uppercase",
                                        letterSpacing: "0.06em",
                                        padding: "3px 8px",
                                        borderRadius: "4px"
                                    },
                                    children: "Sponsored"
                                }),
                                _jsx("span", {
                                    style: { color: "#e2e8f0", fontSize: "13px", fontWeight: 600 },
                                    children: ad.advertiser || "Partner Feature"
                                })
                            ]
                        }),
                        _jsxs("div", {
                            style: { display: "flex", alignItems: "center", gap: "10px" },
                            children: [
                                _jsx("button", {
                                    type: "button",
                                    onClick: toggleSound,
                                    style: {
                                        background: "rgba(255, 255, 255, 0.12)",
                                        border: "none",
                                        color: "#ffffff",
                                        borderRadius: "50%",
                                        width: "36px",
                                        height: "36px",
                                        fontSize: "14px",
                                        cursor: "pointer",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center"
                                    },
                                    title: isMuted ? "Unmute audio" : "Mute audio",
                                    children: isMuted ? "🔇" : "🔊"
                                }),
                                canSkip ? (
                                    _jsx("button", {
                                        type: "button",
                                        onClick: handleSkip,
                                        style: {
                                            background: "rgba(239, 68, 68, 0.9)",
                                            border: "1px solid rgba(255, 255, 255, 0.2)",
                                            color: "#ffffff",
                                            fontWeight: 700,
                                            fontSize: "13px",
                                            padding: "8px 16px",
                                            borderRadius: "6px",
                                            cursor: "pointer",
                                            boxShadow: "0 4px 12px rgba(239, 68, 68, 0.4)",
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "6px"
                                        },
                                        children: "⏭ Skip Ad ✕"
                                    })
                                ) : (
                                    _jsxs("div", {
                                        style: {
                                            background: "rgba(15, 23, 42, 0.8)",
                                            border: "1px solid rgba(148, 163, 184, 0.3)",
                                            color: "#cbd5e1",
                                            fontSize: "12px",
                                            fontWeight: 600,
                                            padding: "7px 14px",
                                            borderRadius: "6px"
                                        },
                                        children: ["Skip in ", _jsx("strong", { style: { color: "#34d399" }, children: remainingSeconds }), "s"]
                                    })
                                )
                            ]
                        })
                    ]
                }),
                _jsxs("div", {
                    className: "forced-ad-content",
                    style: {
                        maxWidth: "840px",
                        width: "100%",
                        background: "#090b0e",
                        border: "1px solid rgba(52, 211, 153, 0.3)",
                        borderRadius: "14px",
                        overflow: "hidden",
                        boxShadow: "0 12px 40px rgba(0, 0, 0, 0.7)"
                    },
                    children: [
                        _jsx("div", {
                            style: { position: "relative", width: "100%", aspectRatio: "16 / 9", background: "#000" },
                            children: _jsx("video", {
                                ref: videoRef,
                                src: videoSrc,
                                poster: ad.posterUrl || undefined,
                                autoPlay: true,
                                playsInline: true,
                                muted: isMuted,
                                loop: true,
                                style: { width: "100%", height: "100%", objectFit: "contain", display: "block" }
                            })
                        }),
                        _jsxs("div", {
                            style: {
                                padding: "18px 24px",
                                background: "var(--surface, #181c23)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "16px",
                                flexWrap: "wrap"
                            },
                            children: [
                                _jsxs("div", {
                                    style: { maxWidth: "560px" },
                                    children: [
                                        _jsx("div", {
                                            style: { fontSize: "11px", fontWeight: 700, color: "#34d399", textTransform: "uppercase", letterSpacing: "0.05em" },
                                            children: ad.advertiser || "Sponsored"
                                        }),
                                        _jsx("h3", {
                                            style: { margin: "2px 0 4px 0", fontSize: "17px", fontWeight: 700, color: "#ffffff" },
                                            children: ad.title || "Featured Sponsor"
                                        }),
                                        _jsx("p", {
                                            style: { margin: 0, fontSize: "13px", color: "#94a3b8", lineHeight: 1.4 },
                                            children: ad.description || "Discover minimalist workspace gear and custom artisan essentials."
                                        })
                                    ]
                                }),
                                _jsxs("div", {
                                    style: { display: "flex", gap: "10px", alignItems: "center" },
                                    children: [
                                        _jsx("a", {
                                            href: destUrl,
                                            target: "_blank",
                                            rel: "noopener noreferrer sponsored",
                                            style: {
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "6px",
                                                background: "#10b981",
                                                color: "#ffffff",
                                                textDecoration: "none",
                                                padding: "10px 18px",
                                                borderRadius: "8px",
                                                fontWeight: 700,
                                                fontSize: "13px"
                                            },
                                            children: "Visit Sponsor ↗"
                                        }),
                                        canSkip && (
                                            _jsx("button", {
                                                type: "button",
                                                onClick: handleSkip,
                                                style: {
                                                    background: "rgba(255, 255, 255, 0.08)",
                                                    border: "1px solid rgba(255, 255, 255, 0.15)",
                                                    color: "#e2e8f0",
                                                    padding: "10px 16px",
                                                    borderRadius: "8px",
                                                    fontWeight: 600,
                                                    fontSize: "13px",
                                                    cursor: "pointer"
                                                },
                                                children: "Continue to App"
                                            })
                                        )
                                    ]
                                })
                            ]
                        })
                    ]
                })
            ]
        })
    );
}

export default function App() {
    // Capture direct chat invite parameter (?connect=SK-XXXXXX or ?to=SK-XXXXXX) immediately
    // before React Router <Protected> redirects unauthenticated visitors to /login.
    try {
        if (typeof window !== "undefined" && window.location.search) {
            const params = new URLSearchParams(window.location.search);
            const expParam = Number(params.get("exp") || 0);
            const isExpiredInvite = expParam > 0 && Date.now() > expParam;
            const connectTarget = (params.get("connect") || params.get("to") || "").trim().toUpperCase();
            if (isExpiredInvite) {
                sessionStorage.removeItem("silentkey_pending_connect");
                localStorage.removeItem("silentkey_pending_connect");
            } else if (connectTarget) {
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
                _jsx(Route, { path: "/ai", element: _jsx(SilentAI, {}) }),
                _jsx(Route, { path: "/ai.html", element: _jsx(SilentAI, {}) }),
                _jsx(Route, { path: "/scroll", element: _jsx(SilentAI, {}) }),
                _jsx(Route, { path: "/scroll.html", element: _jsx(SilentAI, {}) }),
                _jsx(Route, { path: "/settings", element: _jsx(Settings, {}) }),
                _jsx(Route, { path: "/avatar", element: _jsx(AvatarPage, {}) }),
                _jsx(Route, { path: "/admin", element: _jsx(AdminOnly, { user, children: _jsx(Admin, {}) }) }),
            ] }),
            _jsx(Route, { path: "*", element: _jsx(Navigate, { to: "/login", replace: true }) }),
        ] })
    ] }));
}
