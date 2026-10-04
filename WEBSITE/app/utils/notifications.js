const STORAGE_KEY = "silentKeyNotificationsEnabled";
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
export function showMessageNotification({ title, body, url, tag }) {
    if (!notificationsSupported())
        return false;
    if (!getNotificationsEnabled())
        return false;
    if (Notification.permission !== "granted")
        return false;
    const notification = new Notification(title || "New Silent Key message", {
        body: body || "You have a new message.",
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
        }
        catch {
            notification.close();
        }
    };
    return true;
}
