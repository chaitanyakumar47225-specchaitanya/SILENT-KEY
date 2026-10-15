import { collection, getDocs, doc, getDoc, query, where } from "firebase/firestore";
import { db } from "../firebase.js?v=8.5.1";
import withTimeout from "./withtimeout.js?v=8.5.1";

export const PLACEMENTS = [
    { key: "everywhere", label: "🌐 Everywhere (All Locations)" },
    { key: "apk", label: "📲 Mobile Application (Android APK)" },
    { key: "public_pages", label: "🏠 Public Website Pages" },
    { key: "sidebar", label: "💻 Desktop App Sidebar" },
    { key: "chat_banner", label: "📱 Mobile Web Chats Banner" },
    { key: "conversation_strip", label: "💬 Active Chat Screen Strip" },
    { key: "forced_overlay", label: "⚡ Forced Video Ad (Max 5s Countdown)" }
];

export const DEFAULT_AD = {
    id: "twincraft",
    advertiser: "TwinCraft",
    title: "TwinCraft Horizon 75",
    description: "CNC Aluminum Custom Mechanical Keyboard with Gasket Acoustic Dampening",
    destinationUrl: "https://twincraft.netlify.app/",
    videoUrl: "/assets/advertisements/twincraft/twincraft_video.mp4",
    posterUrl: "/assets/advertisements/twincraft/twincraft_banner.jpg",
    enabled: true,
    placements: ["everywhere", "apk", "public_pages", "sidebar", "chat_banner", "conversation_strip", "forced_overlay"],
    forcedSkipSeconds: 5,
    rotationIntervalMs: 5000
};

export function isApkEnvironment() {
    if (typeof window === "undefined") return false;
    if (window.SilentKeyAPK === true || window.__SILENTKEY_APK__ === true) return true;
    try {
        const search = window.location.search || "";
        if (search.includes("platform=apk") || search.includes("app=android")) return true;
        if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
        if (window.navigator && window.navigator.standalone === true) return true;
        const ua = navigator.userAgent || "";
        if (/wv|Android.*Version\/[0-9.]+/i.test(ua) && !/Chrome\/[0-9.]+ Mobile/i.test(ua)) return true;
    } catch {
        /* ignore */
    }
    return false;
}

export function adMatchesPlacement(ad, targetPlacement) {
    if (!ad || ad.enabled === false || ad.disabled === true || ad.status === "disabled") return false;
    const placements = Array.isArray(ad.placements) ? ad.placements : ["everywhere"];
    if (placements.includes("everywhere")) return true;

    const inApk = isApkEnvironment();
    if (inApk && targetPlacement !== "public_pages") {
        if (placements.includes("apk")) return true;
    }

    if (targetPlacement && placements.includes(targetPlacement)) return true;
    return false;
}

export async function fetchAdsForPlacement(placement = "sidebar") {
    const results = [];
    try {
        const q = query(collection(db, "advertisements"), where("enabled", "==", true));
        const snap = await withTimeout(getDocs(q), 8000, "fetch ads");
        snap.forEach((d) => {
            const data = { id: d.id, ...d.data() };
            if (adMatchesPlacement(data, placement)) {
                results.push(data);
            }
        });
    } catch (err) {
        console.warn("Could not query active advertisements collection:", err);
    }

    if (results.length === 0) {
        try {
            const twSnap = await withTimeout(getDoc(doc(db, "advertisements", "twincraft")), 4000, "fallback twincraft ad");
            if (twSnap.exists()) {
                const twData = { id: twSnap.id, ...twSnap.data() };
                if (adMatchesPlacement(twData, placement)) {
                    results.push(twData);
                }
            } else if (adMatchesPlacement(DEFAULT_AD, placement)) {
                results.push(DEFAULT_AD);
            }
        } catch {
            if (adMatchesPlacement(DEFAULT_AD, placement)) {
                results.push(DEFAULT_AD);
            }
        }
    }

    return results;
}
