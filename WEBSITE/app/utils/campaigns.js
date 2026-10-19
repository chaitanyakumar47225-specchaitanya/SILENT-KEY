import { collection, getDocs, doc, getDoc, query, where } from "firebase/firestore";
import { db } from "../firebase.js?v=11.2.5.1";
import withTimeout from "./withtimeout.js?v=11.2.5.1";

export const PLACEMENTS = [
    { key: "everywhere", label: "🌐 Everywhere (All Locations)" },
    { key: "apk", label: "📲 Mobile Application (Android APK)" },
    { key: "public_pages", label: "🏠 Public Website Pages" },
    { key: "sidebar", label: "💻 Desktop App Sidebar" },
    { key: "chat_banner", label: "📱 Mobile Web Chats Banner" },
    { key: "conversation_strip", label: "💬 Active Chat Screen Strip" }
];

export const DEFAULT_AD = {
    id: "twincraft",
    advertiser: "TwinCraft",
    title: "TwinCraft Studio",
    description: "Minimalist Custom Keyboards & Artisan Creator Gear",
    destinationUrl: "https://twincraft.netlify.app/",
    videoUrl: "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=11.2.5.1",
    posterUrl: "/assets/advertisements/twincraft/twincraft_banner.jpg",
    enabled: true,
    placements: ["everywhere", "apk", "public_pages", "sidebar", "chat_banner", "conversation_strip"],
    forcedAd: false,
    forcedSkipSeconds: 5,
    rotationIntervalMs: 45000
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

    // Forced overlay ONLY triggers when forcedAd is explicitly enabled on the campaign
    if (targetPlacement === "forced_overlay") {
        return Boolean(ad.forcedAd === true);
    }

    if (placements.includes("everywhere")) return true;

    const inApk = isApkEnvironment();
    if (inApk && targetPlacement !== "public_pages") {
        if (placements.includes("apk")) return true;
    }

    if (targetPlacement && placements.includes(targetPlacement)) return true;
    return false;
}

function normalizeTwinCraftVideo(url, advertiser, id) {
    const u = String(url || "").trim();
    const isTc = (id === "twincraft") || String(advertiser || "").toLowerCase().includes("twincraft");
    if (!u || u.includes("twincraft_video.mp4") || (isTc && (u.endsWith(".jpg") || u.endsWith(".webp") || u.endsWith(".png")))) {
        return "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=11.2.5.1";
    }
    return u;
}

function mergeLocalExtended(adData, id) {
    if (typeof localStorage === "undefined" || !id) return adData;
    try {
        const raw = localStorage.getItem("silentkey_ad_ext_" + id);
        if (raw) {
            const ext = JSON.parse(raw);
            return {
                ...adData,
                description: adData.description || ext.description || DEFAULT_AD.description,
                videoUrl: normalizeTwinCraftVideo(adData.videoUrl || ext.videoUrl || DEFAULT_AD.videoUrl, adData.advertiser, id),
                posterUrl: adData.posterUrl || ext.posterUrl || DEFAULT_AD.posterUrl,
                placements: Array.isArray(adData.placements) && adData.placements.length > 0 ? adData.placements : (ext.placements || ["everywhere"]),
                forcedAd: adData.forcedAd !== undefined ? Boolean(adData.forcedAd) : Boolean(ext.forcedAd),
                forcedSkipSeconds: Math.min(5, Math.max(1, Number(adData.forcedSkipSeconds || ext.forcedSkipSeconds || 5)))
            };
        }
    } catch (e) {}
    return {
        ...DEFAULT_AD,
        ...adData,
        videoUrl: normalizeTwinCraftVideo(adData.videoUrl || DEFAULT_AD.videoUrl, adData.advertiser, id),
        posterUrl: adData.posterUrl || DEFAULT_AD.posterUrl,
        description: adData.description || DEFAULT_AD.description
    };
}

export async function fetchAdsForPlacement(placement = "sidebar") {
    const results = [];
    let explicitlyDisabledAll = false;
    try {
        const q = query(collection(db, "advertisements"), where("enabled", "==", true));
        const snap = await withTimeout(getDocs(q), 8000, "fetch ads");
        snap.forEach((d) => {
            const raw = { id: d.id, ...d.data() };
            const merged = mergeLocalExtended(raw, d.id);
            if (adMatchesPlacement(merged, placement)) {
                results.push(merged);
            }
        });
    } catch (err) {
        console.warn("Could not query active advertisements collection:", err);
    }

    if (results.length === 0) {
        try {
            const twSnap = await withTimeout(getDoc(doc(db, "advertisements", "twincraft")), 4000, "fallback twincraft ad");
            if (twSnap.exists()) {
                const raw = { id: twSnap.id, ...twSnap.data() };
                if (raw.enabled === false) {
                    explicitlyDisabledAll = true;
                } else {
                    const merged = mergeLocalExtended(raw, "twincraft");
                    if (adMatchesPlacement(merged, placement)) {
                        results.push(merged);
                    }
                }
            } else if (!explicitlyDisabledAll && adMatchesPlacement(DEFAULT_AD, placement)) {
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
