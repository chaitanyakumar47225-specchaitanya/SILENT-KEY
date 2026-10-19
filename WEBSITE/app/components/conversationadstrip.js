import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { fetchAdsForPlacement } from "../utils/campaigns.js?v=11.2.5.1";

export default function ConversationAdStrip() {
    const [ad, setAd] = useState(null);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("silentkey_convo_ad_dismissed")) {
                    return;
                }
                const ads = await fetchAdsForPlacement("conversation_strip");
                if (mounted && ads && ads.length > 0) {
                    setAd(ads[Math.floor(Math.random() * ads.length)]);
                }
            } catch (err) {
                console.warn("Could not load conversation ad strip:", err);
            }
        };
        load();
        return () => { mounted = false; };
    }, []);

    const dismiss = () => {
        setDismissed(true);
        if (typeof sessionStorage !== "undefined") {
            sessionStorage.setItem("silentkey_convo_ad_dismissed", "true");
        }
    };

    if (dismissed || !ad) return null;

    return (
        _jsxs("div", {
            className: "conv-ad-strip",
            style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "5px 14px",
                background: "rgba(15, 23, 42, 0.8)",
                borderBottom: "1px solid rgba(52, 211, 153, 0.2)",
                fontSize: "11px",
                zIndex: 2,
                position: "relative"
            },
            children: [
                _jsxs("div", {
                    style: { display: "flex", alignItems: "center", gap: "6px", overflow: "hidden", whiteSpace: "nowrap" },
                    children: [
                        _jsx("span", {
                            style: {
                                background: "rgba(16, 185, 129, 0.2)",
                                color: "#34d399",
                                fontWeight: 700,
                                padding: "1px 5px",
                                borderRadius: "3px",
                                textTransform: "uppercase",
                                fontSize: "9px"
                            },
                            children: "Sponsored"
                        }),
                        _jsx("strong", { style: { color: "#e2e8f0" }, children: ad.advertiser }),
                        _jsxs("span", { style: { color: "#94a3b8" }, children: ["• ", ad.title] })
                    ]
                }),
                _jsxs("div", {
                    style: { display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 },
                    children: [
                        _jsx("a", {
                            href: ad.destinationUrl,
                            target: "_blank",
                            rel: "noopener noreferrer sponsored",
                            style: { color: "#34d399", fontWeight: 700, textDecoration: "none" },
                            children: "Visit Sponsor ↗"
                        }),
                        _jsx("button", {
                            type: "button",
                            onClick: dismiss,
                            style: { background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: "12px", padding: 0, lineHeight: 1 },
                            title: "Dismiss ad for this session",
                            children: "✕"
                        })
                    ]
                })
            ]
        })
    );
}
