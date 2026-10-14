import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { signOut } from "firebase/auth";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "../firebase.js";
import Avatar from "./avatar.js";
import { cycleNextTheme } from "../utils/theme.js";

const ADMIN_EMAIL = (typeof window !== "undefined" && window.__SILENT_KEY_ADMIN_EMAIL) || "silent.key.msg@gmail.com";

/* ── tiny inline SVG icons ───────────────────────────────── */
function Icon({ d, d2, circle, viewBox = "0 0 24 24" }) {
    return (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: viewBox, fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [circle && _jsx("circle", { cx: circle.cx, cy: circle.cy, r: circle.r }), d && _jsx("path", { d: d }), d2 && _jsx("path", { d: d2 })] }));
}
const ICONS = {
    chats: (_jsx(Icon, { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" })),
    settings: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "12", cy: "12", r: "3" }), _jsx("path", { d: "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06\n               a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09\n               A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06\n               a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15\n               a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09\n               A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06\n               a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68\n               a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09\n               a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06\n               a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9\n               a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09\n               a1.65 1.65 0 0 0-1.51 1z" })] })),
    profile: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" }), _jsx("circle", { cx: "12", cy: "7", r: "4" })] })),
    admin: (_jsx(Icon, { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" })),
    logout: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }), _jsx("polyline", { points: "16 17 21 12 16 7" }), _jsx("line", { x1: "21", y1: "12", x2: "9", y2: "12" })] })),
};

export function SidebarAdCard() {
    const [adConfig, setAdConfig] = useState(null);
    const [enabled, setEnabled] = useState(false);
    const [creativeIndex, setCreativeIndex] = useState(0);

    const checkStatus = async () => {
        try {
            // 1. Check primary twincraft doc first
            let activeAd = null;
            try {
                const snap = await getDoc(doc(db, "advertisements", "twincraft"));
                if (snap.exists()) {
                    const d = snap.data();
                    if (d && d.enabled !== false && d.disabled !== true && d.status !== "disabled" && d.active !== false) {
                        activeAd = { id: snap.id, ...d };
                    }
                }
            } catch { /* fallback to collection query */ }

            // 2. If twincraft doc wasn't found or was disabled, check any enabled campaign in advertisements collection
            if (!activeAd) {
                try {
                    const q = query(collection(db, "advertisements"), where("enabled", "==", true));
                    const listSnap = await getDocs(q);
                    listSnap.forEach((d) => {
                        if (!activeAd) {
                            const data = d.data();
                            if (data && data.enabled !== false) {
                                activeAd = { id: d.id, ...data };
                            }
                        }
                    });
                } catch { /* ignore */ }
            }

            if (activeAd) {
                if (typeof localStorage !== "undefined") {
                    localStorage.setItem("silentkey_twincraft_ad_disabled", "false");
                    localStorage.setItem("silentkey_ads_disabled", "false");
                }
                setAdConfig(activeAd);
                setCreativeIndex(0);
                setEnabled(true);
            } else {
                setEnabled(false);
            }
        } catch {
            setEnabled(false);
        }
    };

    useEffect(() => {
        checkStatus();
        const onAdUpdated = () => checkStatus();
        window.addEventListener("silentkey:ad-updated", onAdUpdated);
        return () => window.removeEventListener("silentkey:ad-updated", onAdUpdated);
    }, []);

    // Rotate through creatives according to rotationIntervalMs configured in Admin
    useEffect(() => {
        if (!enabled || !adConfig) return;
        const creatives = Array.isArray(adConfig.creatives) && adConfig.creatives.length > 0
            ? adConfig.creatives
            : ["/assets/advertisements/twincraft/twincraft_banner.jpg"];
        if (creatives.length <= 1) return;
        const intervalMs = Math.max(1000, Number(adConfig.rotationIntervalMs) || 5000);
        const timer = setInterval(() => {
            setCreativeIndex((idx) => (idx + 1) % creatives.length);
        }, intervalMs);
        return () => clearInterval(timer);
    }, [enabled, adConfig]);

    if (!enabled || !adConfig) {
        return null;
    }

    const title = adConfig?.title || "TwinCraft Studio";
    const dest = adConfig?.destinationUrl || "https://twincraft.netlify.app/";
    const creatives = Array.isArray(adConfig?.creatives) && adConfig.creatives.length > 0
        ? adConfig.creatives
        : ["/assets/advertisements/twincraft/twincraft_banner.jpg"];
    const thumb = creatives[creativeIndex % creatives.length] || "/assets/advertisements/twincraft/twincraft_banner.jpg";

    return (
        _jsxs("div", {
            className: "sidebar-ad-container",
            children: [
                _jsxs("div", {
                    className: "sidebar-ad-card sidebar-ad-full",
                    style: {
                        width: "100%",
                        maxWidth: "100%",
                        boxSizing: "border-box",
                        overflow: "hidden",
                        margin: "12px 0 6px 0"
                    },
                    children: [
                        _jsxs("div", {
                            className: "sidebar-ad-header",
                            style: {
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                padding: "5px 10px",
                                boxSizing: "border-box"
                            },
                            children: [
                                _jsx("span", {
                                    className: "sidebar-ad-pill",
                                    style: { fontSize: "9px", padding: "2px 6px" },
                                    children: "Sponsored"
                                }),
                                _jsx("a", {
                                    href: "/advertise.html",
                                    target: "_blank",
                                    rel: "noopener noreferrer",
                                    className: "sidebar-ad-info-link",
                                    style: { fontSize: "10px", textDecoration: "none" },
                                    children: "Ad ↗"
                                })
                            ]
                        }),
                        _jsxs("a", {
                            href: dest,
                            target: "_blank",
                            rel: "noopener noreferrer sponsored",
                            className: "sidebar-ad-link",
                            style: {
                                display: "flex",
                                flexDirection: "column",
                                gap: "6px",
                                padding: "8px 10px",
                                textDecoration: "none",
                                boxSizing: "border-box",
                                overflow: "hidden"
                            },
                            children: [
                                _jsx("div", {
                                    className: "sidebar-ad-thumb",
                                    style: {
                                        width: "100%",
                                        height: "72px",
                                        overflow: "hidden",
                                        borderRadius: "4px",
                                        background: "#090b0e"
                                    },
                                    children: _jsx("img", {
                                        src: thumb,
                                        alt: title,
                                        style: {
                                            width: "100%",
                                            height: "100%",
                                            objectFit: "cover",
                                            display: "block"
                                        }
                                    })
                                }),
                                _jsxs("div", {
                                    className: "sidebar-ad-details",
                                    style: { display: "flex", flexDirection: "column", gap: "2px", overflow: "hidden" },
                                    children: [
                                        _jsx("div", {
                                            className: "sidebar-ad-title",
                                            style: {
                                                fontSize: "12px",
                                                fontWeight: 700,
                                                whiteSpace: "nowrap",
                                                overflow: "hidden",
                                                textOverflow: "ellipsis"
                                            },
                                            children: title
                                        }),
                                        _jsx("div", {
                                            className: "sidebar-ad-sub",
                                            style: {
                                                fontSize: "11px",
                                                color: "var(--text-muted, #94a3b8)",
                                                whiteSpace: "nowrap",
                                                overflow: "hidden",
                                                textOverflow: "ellipsis"
                                            },
                                            children: adConfig?.advertiser ? `${adConfig.advertiser} • Partner` : "Custom 3D Art & Scale Models"
                                        }),
                                        _jsx("div", {
                                            className: "sidebar-ad-cta",
                                            style: { fontSize: "11px", fontWeight: 600, color: "#60a5fa", marginTop: "2px" },
                                            children: "Visit Partner ↗"
                                        })
                                    ]
                                })
                            ]
                        })
                    ]
                }),
                _jsxs("a", {
                    href: dest,
                    target: "_blank",
                    rel: "noopener noreferrer sponsored",
                    className: "sidebar-ad-compact-btn",
                    title: `${title} - Sponsored Ad`,
                    style: {
                        textDecoration: "none"
                    },
                    children: [
                        _jsx("span", { style: { fontSize: "19px", lineHeight: "1" }, children: "📢" }),
                        _jsx("span", { className: "sidebar-ad-badge-text", children: "AD" })
                    ]
                })
            ]
        }));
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
                _jsx(SidebarAdCard, {})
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
