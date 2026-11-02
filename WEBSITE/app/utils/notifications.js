/**
 * Silent Key — Web & Background Push Notification Engine (v14.9.788)
 * Supports:
 * 1. Standard HTML5 Notification API when window/tab is active.
 * 2. Background Web Push notifications via Service Worker (sw.js) when tab/phone is asleep.
 * 3. Native call ring notifications with 'Answer' & 'Decline' actions and custom vibration patterns.
 */

const STORAGE_KEY = "silentKeyNotificationsEnabled";
const PUSH_SUB_KEY = "silentKeyPushSubscription";

export function notificationsSupported() {
  return typeof window !== "undefined" && ("Notification" in window || "serviceWorker" in navigator);
}

export function getNotificationsEnabled() {
  if (!notificationsSupported()) return false;
  return localStorage.getItem(STORAGE_KEY) === "true";
}

export function setNotificationsEnabled(value) {
  if (!notificationsSupported()) return false;
  localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
  return value;
}

export async function enableNotifications() {
  if (!notificationsSupported()) {
    throw new Error("This browser does not support message notifications.");
  }
  if (typeof Notification !== "undefined" && Notification.permission === "denied") {
    setNotificationsEnabled(false);
    throw new Error("Notifications are blocked in your browser settings.");
  }
  const permission = typeof Notification !== "undefined"
    ? (Notification.permission === "granted" ? "granted" : await Notification.requestPermission())
    : "default";
  if (permission !== "granted") {
    setNotificationsEnabled(false);
    throw new Error("Notification permission was not granted.");
  }
  setNotificationsEnabled(true);
  try {
    await registerServiceWorkerPush();
  } catch (err) {
    console.warn("Background push registration notice:", err);
  }
  return true;
}

export function disableNotifications() {
  setNotificationsEnabled(false);
}

export function notificationStatusText() {
  if (!notificationsSupported()) return "Not supported";
  if (typeof Notification !== "undefined" && Notification.permission === "denied") return "Blocked in browser";
  if (getNotificationsEnabled() && (typeof Notification === "undefined" || Notification.permission === "granted")) return "Enabled";
  return "Off";
}

export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers browser push subscription with Service Worker.
 */
export async function registerServiceWorkerPush(vapidPublicKey = "") {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && vapidPublicKey) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
      });
    }
    if (sub) {
      try {
        localStorage.setItem(PUSH_SUB_KEY, JSON.stringify(sub));
      } catch {}
    }
    return sub;
  } catch (err) {
    console.warn("Could not register push subscription:", err);
    return null;
  }
}

/**
 * Shows an encrypted message or call notification.
 * Prefers Service Worker registration.showNotification for background persistence and action buttons.
 */
export async function showMessageNotification({ title, body, url, tag, type = "message", actions = [] }) {
  if (!notificationsSupported() || !getNotificationsEnabled()) return false;
  if (typeof Notification !== "undefined" && Notification.permission !== "granted") return false;

  const isCall = type === "call" || (title && title.includes("Call"));
  const defaultActions = isCall
    ? [
        { action: "answer", title: "🟢 Answer" },
        { action: "decline", title: "🔴 Decline" }
      ]
    : [
        { action: "open", title: "💬 Open Chat" }
      ];

  const notificationOptions = {
    body: body || "You have a new encrypted message.",
    icon: "/favicon-32.png",
    badge: "/favicon-16.png",
    tag: tag || (isCall ? "sk-call-alert" : "sk-msg-alert"),
    silent: false,
    vibrate: isCall ? [300, 150, 300, 150, 300] : [150, 80, 150],
    renotify: true,
    requireInteraction: Boolean(isCall),
    data: { url: url || "/chat", type },
    actions: actions.length > 0 ? actions : defaultActions
  };

  // Attempt Service Worker native notification first (works in background & minimized screens)
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && "showNotification" in reg) {
        await reg.showNotification(title || "Silent Key", notificationOptions);
        return true;
      }
    } catch {}
  }

  // Fallback to standard window Notification
  if (typeof Notification !== "undefined") {
    try {
      const notif = new Notification(title || "Silent Key", {
        body: notificationOptions.body,
        icon: notificationOptions.icon,
        tag: notificationOptions.tag
      });
      notif.onclick = () => {
        try {
          window.focus();
          if (url) window.location.href = url;
          notif.close();
        } catch {
          notif.close();
        }
      };
      return true;
    } catch {}
  }

  return false;
}
