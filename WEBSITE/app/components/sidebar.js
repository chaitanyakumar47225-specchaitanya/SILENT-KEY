import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { signOut } from "firebase/auth";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=8.8.0";
import Avatar from "./avatar.js?v=8.8.0";
import { cycleNextTheme } from "../utils/theme.js?v=8.8.0";
import { fetchAdsForPlacement } from "../utils/campaigns.js?v=8.8.0";

const ADMIN_EMAILS = ["silent.key.msg@gmail.com", "chaitanyakumar47225@gmail.com"];
const ADMIN_EMAIL = "silent.key.msg@gmail.com";

function Icon({ d, d2, circle, viewBox = "0 0 24 24" }) {
    return (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: viewBox, fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [circle && _jsx("circle", { cx: circle.cx, cy: circle.cy, r: circle.r }), d && _jsx("path", { d: d }), d2 && _jsx("path", { d: d2 })] }));
}

const ICONS = {
    chats: (_jsx(Icon, { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" })),
    settings: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("circle", { cx: "12", cy: "12", r: "3" }), _jsx("path", { d: "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06\n               a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09\n               A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06\n               a2 2 0 0 1-2.83-2.83l.06.06A1.65 1.65 0 0 0 4.68 15\n               a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09\n               A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06\n               a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68\n               a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09\n               a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06.06\n               a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9\n               a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09\n               a1.65 1.65 0 0 0-1.51 1z" })] })),
    profile: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" }), _jsx("circle", { cx: "12", cy: "7", r: "4" })] })),
    admin: (_jsx(Icon, { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" })),
    logout: (_jsxs("svg", { className: "sidebar-nav-icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [_jsx("path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }), _jsx("polyline", { points: "16 17 21 12 16 7" }), _jsx("line", { x1: "21", y1: "12", x2: "9", y2: "12" })] })),
};

const TWINCRAFT_CATALOG = {
    "/assets/advertisements/twincraft/twincraft_product_01.jpg": {
        title: "TwinCraft Horizon 75",
        category: "Custom Mechanical Keyboard",
        desc: "Gasket-mounted acoustic dampening with swappable switches"
    },
    "/assets/advertisements/twincraft/twincraft_product_02.jpg": {
        title: "TwinCraft Artisan Caps",
        category: "Artisan Keycaps",
        desc: "Solid brass artisan keycaps with ergonomic cherry profile"
    },
    "/assets/advertisements/twincraft/twincraft_product_03.jpg": {
        title: "TwinCraft Desk Surface",
        category: "Minimalist Desk Mat",
        desc: "Hydrophobic wool felt and vegan leather desk pad"
    },
    "/assets/advertisements/twincraft/twincraft_product_04.jpg": {
        title: "TwinCraft Studio Acoustic",
        category: "Linear Switches",
        desc: "Factory lubed POM stems for ultra-smooth silent keystrokes"
    },
    "/assets/advertisements/twincraft/twincraft_product_05.jpg": {
        title: "TwinCraft Elevation Riser",
        category: "Ergonomic Stand",
        desc: "Multi-angle aluminum riser with integrated cable channels"
    },
    "/assets/advertisements/twincraft/twincraft_product_06.jpg": {
        title: "TwinCraft Aviator Link",
        category: "Coiled Cables",
        desc: "Detachable 4-pin GX16 metal aviator connector & gold USB-C"
    },
    "/assets/advertisements/twincraft/twincraft_product_07.jpg": {
        title: "TwinCraft Ambient Glow",
        category: "Workspace Luminaire",
        desc: "Anti-glare asymmetric optical lighting with touch dimmer"
    },
    "/assets/advertisements/twincraft/twincraft_product_08.jpg": {
        title: "TwinCraft Leather Folio",
        category: "Tech Organizers",
        desc: "Full-grain leather sleeve with magnetic rapid closure"
    },
    "/assets/advertisements/twincraft/twincraft_product_09.jpg": {
        title: "TwinCraft Rotary Dial",
        category: "Media Controller",
        desc: "Programmable stepped optical encoder with push mute"
    },
    "/assets/advertisements/twincraft/twincraft_product_10.jpg": {
        title: "TwinCraft Sound Dampener",
        category: "Acoustic Tuning",
        desc: "Acoustic resonance pads for deeper keystroke sound signature"
    },
    "/assets/advertisements/twincraft/twincraft_product_11.jpg": {
        title: "TwinCraft Walnut Rest",
        category: "Ergonomic Wrist Rest",
        desc: "Contoured natural walnut with non-slip silicone base"
    },
    "/assets/advertisements/twincraft/twincraft_product_12.jpg": {
        title: "TwinCraft Toolkit Pro",
        category: "Maintenance Suite",
        desc: "CNC switch opener, precision tweezers & titanium key puller"
    },
    "/assets/advertisements/twincraft/twincraft_banner.jpg": {
        title: "TwinCraft Studio",
        category: "Master Workspace Collection",
        desc: "Minimalist Custom Keyboards & Artisan Creator Gear"
    }
};

const PRODUCT_CREATIVES_LIST = Object.keys(TWINCRAFT_CATALOG).filter(
    (k) => !k.endsWith("twincraft_banner.jpg")
);

const DEFAULT_AD_CONFIG = {
    advertiser: "TwinCraft",
    title: "TwinCraft Studio",
    destinationUrl: "https://twincraft.netlify.app/",
    rotationIntervalMs: 3000,
    enabled: true,
    creatives: PRODUCT_CREATIVES_LIST
};

export function SidebarAdCard({ variant = "sidebar" }) {
    const [ads, setAds] = useState([]);
    const [activeIdx, setActiveIdx] = useState(0);
    const [isMuted, setIsMuted] = useState(true);
    const [showMobileModal, setShowMobileModal] = useState(false);
    const videoRef = useRef(null);

    const loadAds = async () => {
        try {
            const list = await fetchAdsForPlacement(variant === "banner" ? "chat_banner" : "sidebar");
            setAds(list || []);
        } catch (err) {
            console.warn("Failed to load sidebar ads:", err);
        }
    };

    useEffect(() => {
        loadAds();
        const onAdUpdated = () => loadAds();
        window.addEventListener("silentkey:ad-updated", onAdUpdated);
        return () => window.removeEventListener("silentkey:ad-updated", onAdUpdated);
    }, [variant]);

    // Auto rotate across organizations if multiple ads exist
    useEffect(() => {
        if (!ads || ads.length <= 1) return;
        const currentAd = ads[activeIdx % ads.length];
        const intervalMs = Math.max(3000, Number(currentAd?.rotationIntervalMs) || 6000);
        const timer = setInterval(() => {
            setActiveIdx((idx) => (idx + 1) % ads.length);
        }, intervalMs);
        return () => clearInterval(timer);
    }, [ads, activeIdx]);

    if (!ads || ads.length === 0) {
        return null;
    }

    const currentAd = ads[activeIdx % ads.length];
    const totalAds = ads.length;
    const dest = currentAd.destinationUrl || "https://twincraft.netlify.app/";
    const videoSrc = currentAd.videoUrl || "/assets/advertisements/twincraft/twincraft_video.mp4";
    const posterSrc = currentAd.posterUrl || "/assets/advertisements/twincraft/twincraft_banner.jpg";

    const stepPrev = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveIdx((idx) => (idx - 1 + totalAds) % totalAds);
    };

    const stepNext = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setActiveIdx((idx) => (idx + 1) % totalAds);
    };

    const toggleSound = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsMuted((prev) => !prev);
        if (videoRef.current) {
            videoRef.current.muted = !videoRef.current.muted;
        }
    };

    const renderCard = (isMobileBanner = false) => (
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
                        background: "rgba(0, 0, 0, 0.35)",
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
                                    children: "Sponsored"
                                }),
                                totalAds > 1 && _jsxs("span", {
                                    style: { fontSize: "10px", color: "#94a3b8", fontWeight: 600 },
                                    children: [(activeIdx % totalAds) + 1, " / ", totalAds]
                                })
                            ]
                        }),
                        _jsxs("div", {
                            style: { display: "flex", alignItems: "center", gap: "4px" },
                            children: [
                                _jsx("button", {
                                    type: "button",
                                    onClick: toggleSound,
                                    title: isMuted ? "Unmute audio" : "Mute audio",
                                    style: {
                                        background: "rgba(255,255,255,0.08)",
                                        border: "none",
                                        color: "#cbd5e1",
                                        borderRadius: "4px",
                                        padding: "2px 5px",
                                        fontSize: "10px",
                                        cursor: "pointer"
                                    },
                                    children: isMuted ? "🔇" : "🔊"
                                }),
                                totalAds > 1 && _jsxs(_Fragment, {
                                    children: [
                                        _jsx("button", {
                                            type: "button",
                                            onClick: stepPrev,
                                            title: "Previous Sponsor",
                                            style: {
                                                background: "rgba(255,255,255,0.07)",
                                                border: "none",
                                                color: "#cbd5e1",
                                                borderRadius: "4px",
                                                padding: "1px 6px",
                                                fontSize: "11px",
                                                cursor: "pointer",
                                                lineHeight: 1.2
                                            },
                                            children: "‹"
                                        }),
                                        _jsx("button", {
                                            type: "button",
                                            onClick: stepNext,
                                            title: "Next Sponsor",
                                            style: {
                                                background: "rgba(255,255,255,0.07)",
                                                border: "none",
                                                color: "#cbd5e1",
                                                borderRadius: "4px",
                                                padding: "1px 6px",
                                                fontSize: "11px",
                                                cursor: "pointer",
                                                lineHeight: 1.2
                                            },
                                            children: "›"
                                        })
                                    ]
                                }),
                                _jsx("a", {
                                    href: "/advertise.html",
                                    target: "_blank",
                                    rel: "noopener noreferrer",
                                    style: { fontSize: "10px", color: "#94a3b8", textDecoration: "none", marginLeft: "2px" },
                                    children: "Ad ↗"
                                })
                            ]
                        })
                    ]
                }),
                _jsxs("a", {
                    href: dest,
                    target: "_blank",
                    rel: "noopener noreferrer sponsored",
                    style: {
                        display: isMobileBanner ? "grid" : "flex",
                        gridTemplateColumns: isMobileBanner ? "120px 1fr" : undefined,
                        flexDirection: isMobileBanner ? undefined : "column",
                        gap: isMobileBanner ? "12px" : "8px",
                        padding: "10px",
                        textDecoration: "none",
                        color: "inherit",
                        alignItems: isMobileBanner ? "center" : "stretch"
                    },
                    children: [
                        _jsx("div", {
                            style: {
                                width: "100%",
                                height: isMobileBanner ? "86px" : "110px",
                                overflow: "hidden",
                                borderRadius: "7px",
                                background: "#000",
                                border: "1px solid rgba(255,255,255,0.08)",
                                flexShrink: 0,
                                position: "relative"
                            },
                            children: _jsx("video", {
                                ref: videoRef,
                                src: videoSrc,
                                poster: posterSrc,
                                autoPlay: true,
                                muted: isMuted,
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
                                    children: currentAd.advertiser || "Sponsored Partner"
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
                                    children: currentAd.title || "Featured Sponsor"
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
                                    children: currentAd.description || "Discover minimalist workspace gear and artisan essentials."
                                }),
                                _jsx("div", {
                                    style: { fontSize: "11px", fontWeight: 700, color: "#60a5fa", marginTop: "3px" },
                                    children: "Visit Sponsor →"
                                })
                            ]
                        })
                    ]
                })
            ]
        })
    );

    if (variant === "banner") {
        return renderCard(true);
    }

    return (
        _jsxs("div", {
            className: "sidebar-ad-container",
            children: [
                _jsx("div", {
                    className: "sidebar-ad-desktop-only",
                    children: renderCard(false)
                }),
                _jsxs("button", {
                    type: "button",
                    className: "sidebar-ad-compact-btn",
                    title: `${currentAd.title || "Sponsor"} — Tap to preview`,
                    onClick: () => setShowMobileModal(true),
                    style: { background: "none", border: "none", cursor: "pointer" },
                    children: [
                        _jsx("img", {
                            src: posterSrc,
                            alt: currentAd.title || "Ad",
                            style: {
                                width: "36px",
                                height: "36px",
                                borderRadius: "7px",
                                objectFit: "cover",
                                border: "1px solid rgba(96, 165, 250, 0.5)",
                                display: "block"
                            }
                        }),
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
                            renderCard(false),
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
    const isAdmin = (ADMIN_EMAILS.includes((auth.currentUser?.email || "").toLowerCase()) || auth.currentUser?.email === ADMIN_EMAIL) || Boolean(profile?.isAdmin);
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
