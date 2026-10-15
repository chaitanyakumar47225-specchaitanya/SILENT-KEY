import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase.js?v=8.5.4";
import {
    isAdAllowedForCurrentPlatform,
    normalizeVideoCreatives,
    DEFAULT_VIDEO_PATH
} from "./sidebar.js?v=8.5.4";

const DEFAULT_INTERVAL_MS = 15 * 60 * 1000;
const DISPLAY_DURATION_SECONDS = 5;

const DEFAULT_AD = {
    advertiser: "TwinCraft",
    title: "TwinCraft Studio",
    destinationUrl: "https://twincraft.netlify.app/",
    creative: DEFAULT_VIDEO_PATH,
    targetPlatform: "both",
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

        // Close immediately if admin disables or switches platform target away from current platform
        let unsub = null;
        try {
            unsub = onSnapshot(doc(db, "advertisements", "twincraft"), (snap) => {
                if (!snap.exists() || !isAdAllowedForCurrentPlatform(snap.data())) {
                    setVisible(false);
                    isShowingRef.current = false;
                }
            });
        } catch {}

        return () => {
            if (typeof unsub === "function") unsub();
            window.removeEventListener("keydown", handleUserTyping);
            window.removeEventListener("input", handleUserTyping);
            window.removeEventListener("mousemove", handleGeneralActivity);
            window.removeEventListener("touchstart", handleGeneralActivity);
        };
    }, []);

    const triggerAd = async () => {
        if (isShowingRef.current) return false;

        const isCurrentlyChatting = (Date.now() - lastChatTypingRef.current) < 20000;
        if (isCurrentlyChatting) {
            return false;
        }

        try {
            const snap = await getDoc(doc(db, "advertisements", "twincraft"));
            if (!snap.exists()) return false;
            const data = snap.data();
            if (!isAdAllowedForCurrentPlatform(data)) {
                return false;
            }
            const videoList = normalizeVideoCreatives(data.creatives);
            const currentAd = {
                advertiser: data.advertiser || DEFAULT_AD.advertiser,
                title: data.title || DEFAULT_AD.title,
                destinationUrl: data.destinationUrl || DEFAULT_AD.destinationUrl,
                creative: videoList[0] || DEFAULT_VIDEO_PATH,
                targetPlatform: data.targetPlatform || "both",
                enabled: true
            };
            setAdData(currentAd);
            setSecondsLeft(DISPLAY_DURATION_SECONDS);
            setIsHovered(false);
            setVisible(true);
            isShowingRef.current = true;
            return true;
        } catch {
            return false;
        }
    };

    useEffect(() => {
        let accumulatedMs = 0;
        try {
            accumulatedMs = Number(sessionStorage.getItem("silentkey_session_usage_ms") || 0);
        } catch {}

        const intervalTimer = setInterval(() => {
            accumulatedMs += 5000;
            try {
                sessionStorage.setItem("silentkey_session_usage_ms", String(accumulatedMs));
            } catch {}

            if (accumulatedMs >= DEFAULT_INTERVAL_MS && !isShowingRef.current) {
                triggerAd().then((shown) => {
                    if (shown) {
                        accumulatedMs = 0;
                        try {
                            sessionStorage.setItem("silentkey_session_usage_ms", "0");
                        } catch {}
                    }
                });
            }
        }, 5000);

        if (typeof window !== "undefined") {
            window.__trigger15MinAd = () => {
                lastChatTypingRef.current = 0;
                return triggerAd();
            };
        }

        return () => clearInterval(intervalTimer);
    }, []);

    useEffect(() => {
        if (!visible) return;
        if (secondsLeft <= 0) {
            setVisible(false);
            isShowingRef.current = false;
            return;
        }
        if (isHovered) return;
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
            "aria-label": "Sponsored Video Advertisement",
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
                                    _jsx("span", { className: "timed-ad-badge", children: "Sponsored Video" }),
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
                                children: _jsx("video", {
                                    src: adData.creative,
                                    autoPlay: true,
                                    muted: true,
                                    loop: true,
                                    playsInline: true,
                                    width: "480",
                                    height: "270",
                                    style: { width: "100%", height: "auto", display: "block", objectFit: "cover" }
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
