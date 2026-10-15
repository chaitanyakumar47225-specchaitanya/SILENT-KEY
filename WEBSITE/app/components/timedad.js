/**
 * Silent Key — Timed Ad Component
 * Displays a non-intrusive 3-second advertisement after 15 minutes of usage,
 * strictly when the user is not actively chatting.
 */

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase.js?v=8.2.3";

const DEFAULT_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const DISPLAY_DURATION_SECONDS = 3; // 3 seconds


function isRunningInMobileApk() {
    if (typeof window === "undefined") return false;
    if (window.isSilentKeyNative === true || window.isNativeApp === true || window.isApk === true) return true;
    if (window.SilentKeyNative && typeof window.SilentKeyNative.isNativeApp === "function" && window.SilentKeyNative.isNativeApp()) return true;
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform()) return true;
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    if (ua.includes("SilentKeyAPK") || ua.includes("SilentKeyApp")) return true;
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches && /Android/i.test(ua)) return true;
    return false;
}

function isAdAllowedForCurrentPlatform(adData) {
    if (!adData) return true;
    const rawTarget = String(adData.targetPlatform || adData.placement || "both").toLowerCase().trim();
    const inApk = isRunningInMobileApk();
    if (rawTarget === "website" || rawTarget === "web" || rawTarget === "only-website" || rawTarget.includes("only website")) {
        return !inApk;
    }
    if (rawTarget === "mobile" || rawTarget === "apk" || rawTarget === "only-mobile" || rawTarget.includes("mobile application") || rawTarget.includes("android apk")) {
        return inApk;
    }
    return true; // "both"
}

const DEFAULT_AD = {
    targetPlatform: "both",
    advertiser: "TwinCraft",
    title: "TwinCraft Studio",
    destinationUrl: "https://twincraft.netlify.app/",
    creative: "/assets/advertisements/twincraft/twincraft_banner.jpg",
    enabled: true
};

export default function TimedAd() {
    const [visible, setVisible] = useState(false);
    const [secondsLeft, setSecondsLeft] = useState(DISPLAY_DURATION_SECONDS);
    const [adData, setAdData] = useState(DEFAULT_AD);
    const [isHovered, setIsHovered] = useState(false);

    const lastActivityTimeRef = useRef(Date.now());
    const lastChatTypingRef = useRef(0);
    const isShowingRef = useRef(false);

    // Track user typing in chat inputs to detect if they are chatting
    useEffect(() => {
        const handleUserTyping = (e) => {
            const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
            if (tag === "textarea" || tag === "input") {
                lastChatTypingRef.current = Date.now();
            }
            lastActivityTimeRef.current = Date.now();
        };

        const handleGeneralActivity = () => {
            lastActivityTimeRef.current = Date.now();
        };

        window.addEventListener("keydown", handleUserTyping, { passive: true });
        window.addEventListener("input", handleUserTyping, { passive: true });
        window.addEventListener("mousemove", handleGeneralActivity, { passive: true });
        window.addEventListener("touchstart", handleGeneralActivity, { passive: true });

        return () => {
            window.removeEventListener("keydown", handleUserTyping);
            window.removeEventListener("input", handleUserTyping);
            window.removeEventListener("mousemove", handleGeneralActivity);
            window.removeEventListener("touchstart", handleGeneralActivity);
        };
    }, []);

    // Function to trigger the 3-second ad
    const triggerAd = async () => {
        if (isShowingRef.current) return;

        if (typeof localStorage !== "undefined") {
            if (localStorage.getItem("silentkey_twincraft_ad_disabled") === "true" ||
                localStorage.getItem("silentkey_ads_disabled") === "true") {
                return false;
            }
        }

        // Condition: User must NOT be actively chatting
        // If user typed within the last 20 seconds, defer
        const isCurrentlyChatting = (Date.now() - lastChatTypingRef.current) < 20000;
        if (isCurrentlyChatting) {
            // Defer check by 15 seconds
            return false;
        }

        // Fetch live advertisement configuration from Firestore
        let currentAd = DEFAULT_AD;
        try {
            const snap = await getDoc(doc(db, "advertisements", "twincraft"));
            if (snap.exists()) {
                const data = snap.data();
                if (data.enabled === false || !isAdAllowedForCurrentPlatform(data)) {
                    // Advertisement is disabled by admin in Firestore
                    return false;
                }
                currentAd = {
                    advertiser: data.advertiser || DEFAULT_AD.advertiser,
                    title: data.title || DEFAULT_AD.title,
                    destinationUrl: data.destinationUrl || DEFAULT_AD.destinationUrl,
                    creative: (data.creatives && data.creatives[0]) || DEFAULT_AD.creative,
                    enabled: data.enabled !== false,
                    targetPlatform: data.targetPlatform || "both"
                };
            }
        } catch (err) {
            // Permission denied or network block indicates ad is disabled
            return false;
        }

        if (currentAd.enabled === false) {
            return false;
        }

        setAdData(currentAd);
        setSecondsLeft(DISPLAY_DURATION_SECONDS);
        setIsHovered(false);
        setVisible(true);
        isShowingRef.current = true;
        return true;
    };

    // 15-minute usage timer
    useEffect(() => {
        // Retrieve accumulated session time if available
        let accumulatedMs = 0;
        try {
            accumulatedMs = Number(sessionStorage.getItem("silentkey_session_usage_ms") || 0);
        } catch (e) {}

        const intervalTimer = setInterval(() => {
            accumulatedMs += 5000;
            try {
                sessionStorage.setItem("silentkey_session_usage_ms", String(accumulatedMs));
            } catch (e) {}

            if (accumulatedMs >= DEFAULT_INTERVAL_MS && !isShowingRef.current) {
                triggerAd().then((shown) => {
                    if (shown) {
                        // Reset accumulated usage counter for the next 15-minute period
                        accumulatedMs = 0;
                        try {
                            sessionStorage.setItem("silentkey_session_usage_ms", "0");
                        } catch (e) {}
                    }
                });
            }
        }, 5000);

        // Expose helper on window for dev/test verification
        if (typeof window !== "undefined") {
            window.__trigger15MinAd = () => {
                lastChatTypingRef.current = 0;
                return triggerAd();
            };
        }

        return () => {
            clearInterval(intervalTimer);
        };
    }, []);

    // 3-second countdown timer when ad is visible
    useEffect(() => {
        if (!visible) return;

        if (secondsLeft <= 0) {
            setVisible(false);
            isShowingRef.current = false;
            return;
        }

        if (isHovered) {
            // Pause timer if user hovers to read or click
            return;
        }

        const timer = setTimeout(() => {
            setSecondsLeft((s) => s - 1);
        }, 1000);

        return () => clearTimeout(timer);
    }, [visible, secondsLeft, isHovered]);

    if (!visible) return null;

    return (
        _jsx("div", {
            className: "timed-ad-overlay",
            role: "dialog",
            "aria-label": "Sponsored Advertisement",
            onMouseEnter: () => setIsHovered(true),
            onMouseLeave: () => setIsHovered(false),
            children: _jsxs("div", {
                className: "timed-ad-card",
                children: [
                    _jsxs("div", {
                        className: "timed-ad-header",
                        children: [
                            _jsxs("div", {
                                className: "timed-ad-badge-group",
                                children: [
                                    _jsx("span", { className: "timed-ad-badge", children: "Sponsored" }),
                                    _jsx("span", { className: "timed-ad-advertiser", children: adData.advertiser })
                                ]
                            }),
                            _jsxs("div", {
                                className: "timed-ad-countdown-group",
                                children: [
                                    _jsxs("span", { className: "timed-ad-timer", children: ["Closing in ", secondsLeft, "s"] }),
                                    _jsx("button", {
                                        type: "button",
                                        className: "timed-ad-close-btn",
                                        onClick: () => {
                                            setVisible(false);
                                            isShowingRef.current = false;
                                        },
                                        "aria-label": "Close Advertisement",
                                        children: "✕"
                                    })
                                ]
                            })
                        ]
                    }),
                    _jsxs("a", {
                        className: "timed-ad-content",
                        href: adData.destinationUrl,
                        target: "_blank",
                        rel: "noopener noreferrer sponsored",
                        children: [
                            _jsx("div", {
                                className: "timed-ad-media",
                                children: _jsx("img", {
                                    src: adData.creative,
                                    alt: adData.title,
                                    width: "480",
                                    height: "270",
                                    loading: "eager"
                                })
                            }),
                            _jsxs("div", {
                                className: "timed-ad-info",
                                children: [
                                    _jsx("h4", { className: "timed-ad-title", children: adData.title }),
                                    _jsx("p", { className: "timed-ad-desc", children: "Minimalist Workspace & Artisan Creator Mechanical Keyboards" }),
                                    _jsx("span", { className: "timed-ad-cta", children: "Explore Collection →" })
                                ]
                            })
                        ]
                    })
                ]
            })
        })
    );
}
