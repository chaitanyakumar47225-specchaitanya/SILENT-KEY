/**
 * Silent Key — Daily Login Sponsored Full-Screen Ad
 * Displays a full-screen 5-second advertisement exactly once per calendar day on login.
 * Does not conflict with the permanent sidebar ad placement.
 */

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase.js";

const DISPLAY_DURATION_SECONDS = 5; // 5 seconds full-screen

const DEFAULT_AD = {
    advertiser: "TwinCraft",
    title: "Upgrade Your Tech Style with TwinCraft",
    destinationUrl: "https://twincraft.netlify.app/",
    creative: "/assets/advertisements/twincraft/twincraft_banner.jpg",
    subtitle: "Trending wireless earbuds, curated wristwatches & daily tech accessories at budget prices.",
    price: "From ₹805 • Up to 30% OFF",
    enabled: true
};

export default function TimedAd() {
    const [visible, setVisible] = useState(false);
    const [secondsLeft, setSecondsLeft] = useState(DISPLAY_DURATION_SECONDS);
    const [adData, setAdData] = useState(DEFAULT_AD);
    const [isHovered, setIsHovered] = useState(false);

    // Check once per day on login / session start
    useEffect(() => {
        const checkAndShowDailyAd = async () => {
            if (typeof localStorage === "undefined") return;

            // Check if disabled by local developer override
            if (localStorage.getItem("silentkey_twincraft_ad_disabled") === "true") {
                return;
            }

            const today = new Date().toISOString().slice(0, 10);
            const lastShownDate = localStorage.getItem("silentkey_daily_ad_shown_date");

            // Only show one time per calendar day
            if (lastShownDate === today) {
                return;
            }

            // Fetch live ad from Firestore if available
            let currentAd = DEFAULT_AD;
            try {
                const snap = await getDoc(doc(db, "advertisements", "twincraft"));
                if (snap.exists()) {
                    const data = snap.data();
                    if (data.enabled === false) {
                        return; // Disabled by admin
                    }
                    currentAd = {
                        advertiser: data.advertiser || DEFAULT_AD.advertiser,
                        title: data.title || DEFAULT_AD.title,
                        destinationUrl: data.destinationUrl || DEFAULT_AD.destinationUrl,
                        creative: (data.creatives && data.creatives[0]) || DEFAULT_AD.creative,
                        subtitle: "Discover curated watches, wireless earbuds, and daily-use tech.",
                        price: "Verified Products • 3-7 Days Delivery",
                        enabled: data.enabled !== false
                    };
                }
            } catch (e) {
                currentAd = DEFAULT_AD;
            }

            // Mark shown for today immediately
            localStorage.setItem("silentkey_daily_ad_shown_date", today);
            setAdData(currentAd);
            setSecondsLeft(DISPLAY_DURATION_SECONDS);
            setVisible(true);
        };

        const timer = setTimeout(checkAndShowDailyAd, 1500);
        return () => clearTimeout(timer);
    }, []);

    // 5-second countdown timer that reliably and automatically ends
    useEffect(() => {
        if (!visible) return;

        const startTime = Date.now();
        const durationMs = DISPLAY_DURATION_SECONDS * 1000;

        const interval = setInterval(() => {
            const elapsed = Date.now() - startTime;
            const remaining = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
            setSecondsLeft(remaining);
            if (remaining <= 0) {
                clearInterval(interval);
                setVisible(false);
            }
        }, 250);

        // Hard safety timeout: guaranteed auto-dismiss after exactly 5.5 seconds
        const safetyTimer = setTimeout(() => {
            setVisible(false);
        }, durationMs + 500);

        return () => {
            clearInterval(interval);
            clearTimeout(safetyTimer);
        };
    }, [visible]);

    if (!visible) return null;

    const progressPct = ((DISPLAY_DURATION_SECONDS - secondsLeft) / DISPLAY_DURATION_SECONDS) * 100;

    return (
        _jsx("div", {
            className: "daily-fullscreen-ad-overlay",
            role: "dialog",
            "aria-modal": "true",
            "aria-label": "Sponsored Daily Partner",
            children: _jsxs("div", {
                className: "daily-fullscreen-ad-card",
                onMouseEnter: () => setIsHovered(true),
                onMouseLeave: () => setIsHovered(false),
                children: [
                    _jsxs("div", {
                        className: "daily-ad-header",
                        children: [
                            _jsxs("div", {
                                className: "daily-ad-badge-group",
                                children: [
                                    _jsx("span", { className: "daily-ad-sponsor-badge", children: "Daily Partner Showcase" }),
                                    _jsx("span", { className: "daily-ad-brand-name", children: adData.advertiser })
                                ]
                            }),
                            _jsxs("div", {
                                className: "daily-ad-timer-group",
                                children: [
                                    _jsxs("span", { className: "daily-ad-timer-text", children: ["Continuing in ", secondsLeft, "s..."] }),
                                    _jsx("button", {
                                        type: "button",
                                        className: "daily-ad-skip-btn",
                                        onClick: () => setVisible(false),
                                        children: "Skip ✕"
                                    })
                                ]
                            })
                        ]
                    }),
                    _jsx("div", {
                        className: "daily-ad-progress-bar",
                        children: _jsx("div", {
                            className: "daily-ad-progress-fill",
                            style: { width: `${progressPct}%` }
                        })
                    }),
                    _jsxs("div", {
                        className: "daily-ad-body",
                        children: [
                            _jsx("div", {
                                className: "daily-ad-media-wrap",
                                children: _jsx("img", {
                                    src: adData.creative,
                                    alt: adData.title,
                                    className: "daily-ad-image",
                                    width: "1200",
                                    height: "675"
                                })
                            }),
                            _jsxs("div", {
                                className: "daily-ad-content-wrap",
                                children: [
                                    _jsx("div", { className: "daily-ad-kicker", children: "Official Store Sponsor" }),
                                    _jsx("h3", { className: "daily-ad-title", children: adData.title }),
                                    _jsx("p", { className: "daily-ad-subtitle", children: adData.subtitle }),
                                    _jsx("div", { className: "daily-ad-price-tag", children: adData.price }),
                                    _jsxs("div", {
                                        className: "daily-ad-actions-row",
                                        children: [
                                            _jsx("a", {
                                                href: adData.destinationUrl,
                                                target: "_blank",
                                                rel: "noopener noreferrer sponsored",
                                                className: "button daily-ad-primary-btn",
                                                children: "Explore Store ↗"
                                            }),
                                            _jsx("button", {
                                                type: "button",
                                                className: "ghost daily-ad-continue-btn",
                                                onClick: () => setVisible(false),
                                                children: secondsLeft <= 0 ? "Continue to Silent Key" : `Continue (${secondsLeft}s)`
                                            })
                                        ]
                                    })
                                ]
                            })
                        ]
                    })
                ]
            })
        })
    );
}
