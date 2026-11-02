import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { fetchAdsForPlacement } from "../utils/campaigns.js?v=14.9.788";

export default function ForcedAdOverlay() {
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

    const videoSrc = ad.videoUrl || "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=14.9.788";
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
