const STORAGE_KEY = "silentKeyNotificationsEnabled";
const PREVIEWS_STORAGE_KEY = "silentKeyNotificationPreviewsEnabled";

export function notificationsSupported() {
    return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationsEnabled() {
    if (!notificationsSupported())
        return false;
    return localStorage.getItem(STORAGE_KEY) === "true";
}

export function setNotificationsEnabled(value) {
    if (!notificationsSupported())
        return false;
    localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
    return value;
}

export function getNotificationPreviewsEnabled() {
    if (typeof localStorage === "undefined")
        return false;
    // Default to false for privacy preservation: "New message from Alex"
    return localStorage.getItem(PREVIEWS_STORAGE_KEY) === "true";
}

export function setNotificationPreviewsEnabled(value) {
    if (typeof localStorage === "undefined")
        return false;
    localStorage.setItem(PREVIEWS_STORAGE_KEY, value ? "true" : "false");
    return value;
}

export async function enableNotifications() {
    if (!notificationsSupported()) {
        throw new Error("This browser does not support message notifications.");
    }
    if (Notification.permission === "denied") {
        setNotificationsEnabled(false);
        throw new Error("Notifications are blocked in your browser settings.");
    }
    const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    if (permission !== "granted") {
        setNotificationsEnabled(false);
        throw new Error("Notification permission was not granted.");
    }
    setNotificationsEnabled(true);
    return true;
}

export function disableNotifications() {
    setNotificationsEnabled(false);
}

export function notificationStatusText() {
    if (!notificationsSupported())
        return "Not supported";
    if (Notification.permission === "denied")
        return "Blocked in browser";
    if (getNotificationsEnabled() && Notification.permission === "granted")
        return "Enabled";
    return "Off";
}

export function showMessageNotification({ title, senderName, body, url, tag }) {
    if (!notificationsSupported())
        return false;
    if (!getNotificationsEnabled())
        return false;
    if (Notification.permission !== "granted")
        return false;

    // Check preview privacy setting
    const allowPreview = getNotificationPreviewsEnabled();
    const notificationTitle = title || "Silent Key";
    const notificationBody = allowPreview
        ? (body || "You have a new message.")
        : (senderName ? `New message from ${senderName}` : "New message received.");

    try {
        const notification = new Notification(notificationTitle, {
            body: notificationBody,
            tag: tag || "silent-key-message",
            silent: false,
            icon: "/icon-192.png",
            badge: "/favicon-64.png",
        });

        notification.onclick = () => {
            try {
                window.focus();
                if (url)
                    window.location.href = url;
                notification.close();
            } catch {
                notification.close();
            }
        };
        return true;
    } catch (e) {
        console.warn("[Notifications] Delivery error:", e);
        return false;
    }
}
