import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase.js?v=11.2.5.1";

const ALLOWED_TYPES = new Set(["info", "success", "warning", "danger"]);

function readSessionValue(key) {
    try {
        return sessionStorage.getItem(key);
    }
    catch {
        return null;
    }
}

function writeSessionValue(key, value) {
    try {
        sessionStorage.setItem(key, value);
    }
    catch {
        // The announcement still works if session storage is unavailable.
    }
}

export default function AnnouncementBar() {
    const [announcement, setAnnouncement] = useState(null);
    const [dismissedKey, setDismissedKey] = useState("");

    useEffect(() => {
        const announcementRef = doc(db, "appConfig", "announcement");
        const unsubscribe = onSnapshot(announcementRef, (snapshot) => {
            if (!snapshot.exists()) {
                setAnnouncement(null);
                setDismissedKey("");
                return;
            }

            const data = snapshot.data() || {};
            const message = String(data.message || "").trim().slice(0, 500);
            if (data.enabled !== true || !message) {
                setAnnouncement(null);
                setDismissedKey("");
                return;
            }

            const requestedType = String(data.type || "info").trim().toLowerCase();
            const type = ALLOWED_TYPES.has(requestedType) ? requestedType : "info";
            const key = `${type}:${message}`;
            const storageKey = `silentKeyAnnouncementDismissed:${key}`;

            if (readSessionValue(storageKey) === "true") {
                setDismissedKey(key);
                setAnnouncement(null);
                return;
            }

            setDismissedKey(key);
            setAnnouncement({ type, message });
        }, (error) => {
            console.error("Announcement load error:", error);
            setAnnouncement(null);
            setDismissedKey("");
        });

        return unsubscribe;
    }, []);

    if (!announcement)
        return null;

    const dismiss = () => {
        if (dismissedKey) {
            writeSessionValue(`silentKeyAnnouncementDismissed:${dismissedKey}`, "true");
        }
        setAnnouncement(null);
    };

    return (_jsxs("div", {
        className: `announcement-bar announcement-${announcement.type}`,
        role: "status",
        children: [
            _jsx("div", { className: "announcement-icon", "aria-hidden": "true", children: "📢" }),
            _jsx("div", { className: "announcement-text", children: announcement.message }),
            _jsx("button", {
                className: "announcement-close",
                type: "button",
                onClick: dismiss,
                title: "Hide announcement",
                "aria-label": "Hide announcement",
                children: "×",
            }),
        ],
    }));
}
