import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { getNotificationsEnabled, enableNotifications } from "../utils/notifications.js?v=14.9.788";

export default function NotificationPrompt() {
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const checkStatus = () => {
            if (getNotificationsEnabled()) {
                setVisible(false);
                return;
            }
            const cd = Number(localStorage.getItem("silentkey_notif_cooldown") || 0);
            if (Date.now() > cd) {
                setVisible(true);
            }
        };
        checkStatus();
        const interval = setInterval(checkStatus, 60000);
        return () => clearInterval(interval);
    }, []);

    const handleEnable = async () => {
        setBusy(true);
        try {
            await enableNotifications();
            setVisible(false);
        } catch (e) {
            localStorage.setItem("silentkey_notif_cooldown", String(Date.now() + 60 * 60 * 1000));
            setVisible(false);
        }
        setBusy(false);
    };

    const handleRemindLater = () => {
        localStorage.setItem("silentkey_notif_cooldown", String(Date.now() + 45 * 60 * 1000));
        setVisible(false);
    };

    if (!visible) return null;

    return _jsxs("div", {
        className: "sk-notif-prompt-banner",
        style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
            padding: "10px 16px",
            background: "linear-gradient(90deg, rgba(16,185,129,0.2) 0%, rgba(15,23,42,0.96) 100%)",
            borderBottom: "1px solid rgba(52,211,153,0.38)",
            color: "#f8fafc",
            fontSize: "12.5px",
            zIndex: 30
        },
        children: [
            _jsxs("div", {
                style: { display: "flex", alignItems: "center", gap: "8px" },
                children: [
                    _jsx("span", { style: { fontSize: "16px" }, children: "🔔" }),
                    _jsx("span", {
                        children: "Enable Notifications to receive incoming calls & message alerts even when using other apps."
                    })
                ]
            }),
            _jsxs("div", {
                style: { display: "flex", alignItems: "center", gap: "8px" },
                children: [
                    _jsx("button", {
                        type: "button",
                        onClick: handleEnable,
                        disabled: busy,
                        style: {
                            padding: "6px 14px",
                            borderRadius: "6px",
                            background: "#10b981",
                            color: "#05130d",
                            border: "none",
                            fontWeight: 700,
                            fontSize: "12px",
                            cursor: "pointer"
                        },
                        children: busy ? "Enabling…" : "Turn On"
                    }),
                    _jsx("button", {
                        type: "button",
                        onClick: handleRemindLater,
                        style: {
                            padding: "5px 10px",
                            borderRadius: "6px",
                            background: "transparent",
                            color: "#94a3b8",
                            border: "1px solid rgba(148,163,184,0.3)",
                            fontSize: "12px",
                            cursor: "pointer"
                        },
                        children: "Later"
                    })
                ]
            })
        ]
    });
}
