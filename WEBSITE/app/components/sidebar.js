import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { signOut } from "firebase/auth";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=8.5.4";
import Avatar from "./avatar.js?v=8.5.4";
import { cycleNextTheme } from "../utils/theme.js?v=8.5.4";

const ADMIN_EMAIL = (typeof window !== "undefined" && window.__SILENT_KEY_ADMIN_EMAIL) || "silent.key.msg@gmail.com";

export function isRunningInMobileApk() {
    if (typeof window === "undefined") return false;
    if (window.isSilentKeyNative === true || window.isNativeApp === true || window.isApk === true) return true;
    if (window.SilentKeyNative && typeof window.SilentKeyNative.isNativeApp === "function") {
        try { if (window.SilentKeyNative.isNativeApp()) return true; } catch (e) {}
    }
    if (window.AndroidBridge && typeof window.AndroidBridge.isNativeApp === "function") {
        try { if (window.AndroidBridge.isNativeApp()) return true; } catch (e) {}
    }
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function") {
        try { if (window.Capacitor.isNativePlatform()) return true; } catch (e) {}
    }
    const docEl = typeof document !== "undefined" ? document.documentElement : null;
    if (docEl && (docEl.classList.contains("is-native-apk") || docEl.getAttribute("data-app-platform") === "android-apk")) {
        return true;
    }
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    if (ua.includes("SilentKeyAPK") || ua.includes("SilentKeyApp")) return true;
    return false;
}

export function normalizeTargetPlatform(adData) {
    if (!adData) return "both";
    if (Array.isArray(adData.creatives) && adData.creatives.length > 0) {
        const firstCr = String(adData.creatives[0] || "").toLowerCase();
        if (firstCr.includes("target=mobile")) return "mobile";
        if (firstCr.includes("target=website")) return "website";
        if (firstCr.includes("target=both")) return "both";
    }
    const tp = String(adData.targetPlatform || "").toLowerCase().trim();
    if (tp === "both" || tp === "all") return "both";
    if (tp === "mobile" || tp === "apk" || tp === "only-mobile") return "mobile";
    if (tp === "website" || tp === "web" || tp === "only-website") return "website";

    const raw = String(adData.placement || "").toLowerCase().trim();
    if (!raw || raw.includes("both") || raw === "all") return "both";
    if (raw === "mobile" || raw === "apk" || raw.includes("only mobile") || raw.includes("mobile apk") || raw.includes("mobile application") || raw.includes("android apk")) {
        return "mobile";
    }
    if (raw === "website" || raw === "web" || raw.includes("only website") || raw.includes("website only")) {
        return "website";
    }
    return "both";
}

export function isAdAllowedForCurrentPlatform(adData) {
    if (!adData) return false;
    if (adData.enabled === false || adData.disabled === true || adData.status === "disabled" || adData.active === false) {
        return false;
    }
    const target = normalizeTargetPlatform(adData);
    const inApk = isRunningInMobileApk();
    if (target === "mobile") {
        return inApk === true;
    }
    if (target === "website") {
        return inApk === false;
    }
    return true;
}

export const DEFAULT_VIDEO_PATH = "/assets/advertisements/twincraft/twincraft_video.mp4";

export function normalizeVideoCreatives(rawList) {
    if (!Array.isArray(rawList)) return [DEFAULT_VIDEO_PATH];
    const videos = rawList.filter((item) => {
        if (typeof item !== "string") return false;
        const clean = item.trim().toLowerCase().split("?")[0];
        return clean.endsWith(".mp4") || clean.endsWith(".webm") || clean.endsWith(".ogg");
    });
    return videos.length > 0 ? videos : [DEFAULT_VIDEO_PATH];
}


function Icon({ d, d2, circle, viewBox = "0 0 24 24" }) {
    return (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: viewBox, fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [circle && _jsx("circle", { cx: circle.cx, cy: circle.cy, r: circle.r }), d && _jsx("path", { d: d }), d2 && _jsx("path", { d: d2 })] }));
}

const ICONS = {
    chats: (_jsx(Icon, { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" })),
    settings: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "12", cy: "12", r: "3" }), _jsx("path", { d: "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" })] })),
    profile: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" }), _jsx("circle", { cx: "12", cy: "7", r: "4" })] })),
    admin: (_jsx(Icon, { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" })),
    logout: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }), _jsx("polyline", { points: "16 17 21 12 16 7" }), _jsx("line", { x1: "21", y1: "12", x2: "9", y2: "12" })] })),
};

const DEFAULT_AD_CONFIG = {
    advertiser: "TwinCraft",
    title: "TwinCraft Studio",
    destinationUrl: "https://twincraft.netlify.app/",
    rotationIntervalMs: 5000,
    targetPlatform: "both",
    enabled: true,
    creatives: [DEFAULT_VIDEO_PATH]
};

export function SidebarAdCard({ variant = "sidebar" }) {
    // Default enabled to false until Firestore confirms both enabled===true AND targetPlatform matches current platform
    const [adConfig, setAdConfig] = useState(null);
    const [enabled, setEnabled] = useState(false);
    const [creativeIndex, setCreativeIndex] = useState(0);
    const [showMobileModal, setShowMobileModal] = useState(false);

    const applyAdDocument = (d) => {
        if (!d || !isAdAllowedForCurrentPlatform(d)) {
            setEnabled(false);
            setAdConfig(null);
            return;
        }
        setAdConfig({
            ...DEFAULT_AD_CONFIG,
            ...d,
            creatives: normalizeVideoCreatives(d.creatives)
        });
        setEnabled(true);
    };

    const checkStatus = async () => {
        try {
            const snap = await getDoc(doc(db, "advertisements", "twincraft"));
            if (snap.exists()) {
                applyAdDocument({ id: snap.id, ...snap.data() });
            } else {
                setEnabled(false);
                setAdConfig(null);
            }
        } catch {
            setEnabled(false);
            setAdConfig(null);
        }
    };

    useEffect(() => {
        checkStatus();
        // Real-time listener so changing Target Platform in Admin Panel hides/shows immediately
        let unsub = null;
        try {
            unsub = onSnapshot(
                doc(db, "advertisements", "twincraft"),
                (snap) => {
                    if (snap.exists()) {
                        applyAdDocument({ id: snap.id, ...snap.data() });
                    } else {
                        setEnabled(false);
                        setAdConfig(null);
                    }
                },
                () => {
                    setEnabled(false);
                    setAdConfig(null);
                }
            );
        } catch {}

        const onAdUpdated = (evt) => {
            if (evt && evt.detail && typeof evt.detail === "object") {
                applyAdDocument(evt.detail);
            } else {
                checkStatus();
            }
        };
        window.addEventListener("silentkey:ad-updated", onAdUpdated);
        return () => {
            if (typeof unsub === "function") unsub();
            window.removeEventListener("silentkey:ad-updated", onAdUpdated);
        };
    }, []);

    const creatives = normalizeVideoCreatives(adConfig?.creatives);

    useEffect(() => {
        if (!enabled || creatives.length <= 1) return;
        const intervalMs = Math.max(2000, Number(adConfig?.rotationIntervalMs) || 5000);
        const timer = setInterval(() => {
            setCreativeIndex((idx) => (idx + 1) % creatives.length);
        }, intervalMs);
        return () => clearInterval(timer);
    }, [enabled, adConfig, creatives.length]);

    if (!enabled || !adConfig || !isAdAllowedForCurrentPlatform(adConfig)) {
        return null;
    }

    const safeIdx = creativeIndex % creatives.length;
    const videoSrc = creatives[safeIdx] || DEFAULT_VIDEO_PATH;
    const dest = adConfig?.destinationUrl || "https://twincraft.netlify.app/";
    const campaignTitle = adConfig?.title || "TwinCraft Studio";
    const advertiserName = adConfig?.advertiser || "TwinCraft";

    const renderVideoShowcaseCard = (isMobileBanner = false) => (
        _jsxs("div", {
            className: isMobileBanner ? "sk-live-ad-banner-card" : "sk-live-ad-sidebar-card",
            style: {
                width: "100%",
                boxSizing: "border-box",
                background: "var(--surface2, #181c23)",
                border: "1px solid rgba(96, 165, 250, 0.25)",
                borderRadius: "10px",
                overflow: "hidden",
                boxShadow: "0 6px 18px rgba(0, 0, 0, 0.28)",
                margin: isMobileBanner ? "0" : "10px 0 6px 0"
            },
            children: [
                _jsxs("div", {
                    style: {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "6px 10px",
                        background: "rgba(0, 0, 0, 0.3)",
                        borderBottom: "1px solid rgba(255, 255, 255, 0.06)"
                    },
                    children: [
                        _jsxs("div", {
                            style: { display: "flex", alignItems: "center", gap: "6px" },
                            children: [
                                _jsx("span", {
                                    style: {
                                        fontSize: "9px",
                                        fontWeight: 700,
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em",
                                        padding: "2px 6px",
                                        borderRadius: "4px",
                                        background: "rgba(59, 130, 246, 0.18)",
                                        color: "#60a5fa"
                                    },
                                    children: "Sponsored Video"
                                })
                            ]
                        }),
                        _jsx("a", {
                            href: "/advertise.html",
                            target: "_blank",
                            rel: "noopener noreferrer",
                            style: { fontSize: "10px", color: "#94a3b8", textDecoration: "none" },
                            children: "Ad ↗"
                        })
                    ]
                }),
                _jsxs("a", {
                    href: dest,
                    target: "_blank",
                    rel: "noopener noreferrer sponsored",
                    style: {
                        display: isMobileBanner ? "grid" : "flex",
                        gridTemplateColumns: isMobileBanner ? "130px 1fr" : undefined,
                        flexDirection: isMobileBanner ? undefined : "column",
                        gap: isMobileBanner ? "12px" : "7px",
                        padding: "10px",
                        textDecoration: "none",
                        color: "inherit",
                        alignItems: isMobileBanner ? "center" : "stretch"
                    },
                    children: [
                        _jsx("div", {
                            style: {
                                width: "100%",
                                height: isMobileBanner ? "86px" : "108px",
                                overflow: "hidden",
                                borderRadius: "7px",
                                background: "#090b0e",
                                border: "1px solid rgba(255,255,255,0.08)",
                                flexShrink: 0
                            },
                            children: _jsx("video", {
                                src: videoSrc,
                                autoPlay: true,
                                muted: true,
                                loop: true,
                                playsInline: true,
                                style: {
                                    width: "100%",
                                    height: "100%",
                                    objectFit: "cover",
                                    display: "block"
                                }
                            })
                        }),
                        _jsxs("div", {
                            style: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0, overflow: "hidden" },
                            children: [
                                _jsx("div", {
                                    style: {
                                        fontSize: "10px",
                                        fontWeight: 700,
                                        textTransform: "uppercase",
                                        letterSpacing: "0.04em",
                                        color: "#60a5fa",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis"
                                    },
                                    children: advertiserName
                                }),
                                _jsx("div", {
                                    style: {
                                        fontSize: "13px",
                                        fontWeight: 700,
                                        color: "var(--text, #f8fafc)",
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis"
                                    },
                                    children: campaignTitle
                                }),
                                _jsx("div", {
                                    style: {
                                        fontSize: "11px",
                                        color: "var(--text-muted, #94a3b8)",
                                        lineHeight: 1.35,
                                        display: "-webkit-box",
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: "vertical",
                                        overflow: "hidden"
                                    },
                                    children: "Minimalist Custom Keyboards & Artisan Creator Gear"
                                }),
                                _jsx("div", {
                                    style: { fontSize: "11px", fontWeight: 700, color: "#60a5fa", marginTop: "3px" },
                                    children: "Explore Collection →"
                                })
                            ]
                        })
                    ]
                })
            ]
        })
    );

    if (variant === "banner") {
        return renderVideoShowcaseCard(true);
    }

    return (
        _jsxs("div", {
            className: "sidebar-ad-container",
            children: [
                _jsx("div", {
                    className: "sidebar-ad-desktop-only",
                    children: renderVideoShowcaseCard(false)
                }),
                _jsxs("button", {
                    type: "button",
                    className: "sidebar-ad-compact-btn",
                    title: `${campaignTitle} — Tap to preview video ad`,
                    onClick: () => setShowMobileModal(true),
                    style: {
                        background: "rgba(59, 130, 246, 0.16)",
                        border: "1px solid rgba(96, 165, 250, 0.4)",
                        borderRadius: "7px",
                        padding: "6px 8px",
                        color: "#60a5fa",
                        fontWeight: 700,
                        fontSize: "10px",
                        cursor: "pointer"
                    },
                    children: [
                        _jsx("span", { children: "🎬" }),
                        _jsx("span", { className: "sidebar-ad-badge-text", children: "AD" })
                    ]
                }),
                showMobileModal && _jsx("div", {
                    className: "modal-overlay",
                    onClick: () => setShowMobileModal(false),
                    children: _jsxs("div", {
                        className: "modal",
                        style: { maxWidth: "380px", padding: "16px" },
                        onClick: (e) => e.stopPropagation(),
                        children: [
                            renderVideoShowcaseCard(false),
                            _jsxs("div", {
                                className: "modal-actions",
                                style: { marginTop: "10px" },
                                children: [
                                    _jsx("button", { type: "button", className: "ghost sm", onClick: () => setShowMobileModal(false), children: "Close" })
                                ]
                            })
                        ]
                    })
                })
            ]
        })
    );
}

export default function Sidebar({ profile }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const isAdmin = auth.currentUser?.email === ADMIN_EMAIL || Boolean(profile?.isAdmin);
    const at = (base) => pathname === base || pathname.startsWith(base + "/");
    const go = (path) => navigate(path);
    const handleLogout = async () => {
        try {
            await signOut(auth);
            navigate("/");
        }
        catch (err) {
            console.error("Logout error:", err);
        }
    };
    return (
        _jsxs("aside", { className: "sidebar", children: [
            _jsxs("div", { className: "sidebar-brand", children: [
                _jsx("img", { className: "sidebar-brand-mark", src: "/assets/brand/silent-key-mark-160.png", alt: "", width: "42", height: "42" }),
                _jsxs("div", { children: [
                    _jsx("div", { className: "sidebar-brand-name", children: "Silent Key" }),
                    _jsx("div", { className: "sidebar-brand-sub", children: "Private messaging" })
                ] })
            ] }),
            profile && (_jsxs("div", { className: "sidebar-profile", children: [
                _jsx(Avatar, { photoURL: profile.photoURL, nickname: profile.nickname, size: 34, online: true }),
                _jsxs("div", { className: "sidebar-profile-info", children: [
                    _jsx("div", { className: "sidebar-profile-name", children: profile.nickname }),
                    _jsx("div", { className: "sidebar-profile-skid", children: profile.skid })
                ] })
            ] })),
            _jsxs("nav", { className: "sidebar-nav", children: [
                _jsxs("button", { className: `sidebar-nav-item ${at("/chat") ? "active" : ""}`, onClick: () => go("/chat"), children: [ICONS.chats, _jsx("span", { children: "Chats" })] }),
                _jsxs("button", { className: `sidebar-nav-item ${at("/settings") ? "active" : ""}`, onClick: () => go("/settings"), children: [ICONS.settings, _jsx("span", { children: "Settings" })] }),
                _jsxs("button", { className: `sidebar-nav-item ${at("/avatar") ? "active" : ""}`, onClick: () => go("/avatar"), children: [ICONS.profile, _jsx("span", { children: "Profile Photo" })] }),
                isAdmin && (_jsxs("button", { className: `sidebar-nav-item nav-admin ${at("/admin") ? "active" : ""}`, onClick: () => go("/admin"), children: [ICONS.admin, _jsx("span", { children: "Admin" })] })),
                _jsx(SidebarAdCard, { variant: "sidebar" })
            ] }),
            _jsxs("div", { className: "sidebar-footer", children: [
                _jsxs("button", {
                    className: "sidebar-nav-item sidebar-nav-full",
                    onClick: () => { cycleNextTheme(); },
                    title: "Cycle color theme",
                    style: { marginBottom: "4px" },
                    children: [
                        _jsx("span", { style: { fontSize: "16px", marginRight: "8px" }, children: "🎨" }),
                        _jsx("span", { children: "Switch Theme" })
                    ]
                }),
                _jsxs("button", { className: "sidebar-nav-item nav-danger sidebar-nav-full", onClick: handleLogout, children: [ICONS.logout, _jsx("span", { children: "Logout" })] })
            ] })
        ] })
    );
}
