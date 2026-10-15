import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=8.2.3";
import withTimeout from "../utils/withtimeout.js?v=8.2.3";
import { compressAvatar } from "../utils/avatarimage.js?v=8.2.3";
import Avatar from "../components/avatar.js?v=8.2.3";
import Toast from "../components/toast.js?v=8.2.3";

export default function AvatarPage() {
    const fileInputRef = useRef(null);
    const [profile, setProfile] = useState(null);
    const [preview, setPreview] = useState("");
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState(null);
    const [forcedAd, setForcedAd] = useState(false);
    const [adSecondsLeft, setAdSecondsLeft] = useState(5);
    const [pendingPhoto, setPendingPhoto] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);

    
function isRunningInMobileApk() {
    if (typeof window === "undefined") return false;
    if (window.isSilentKeyNative === true || window.isNativeApp === true || window.isApk === true) return true;
    if (window.SilentKeyNative && typeof window.SilentKeyNative.isNativeApp === "function" && window.SilentKeyNative.isNativeApp()) return true;
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform()) return true;
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    if (ua.includes("SilentKeyAPK") || ua.includes("SilentKeyApp")) return true;
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches && /Android/i.test(ua)) return true;
    return false;
}

function isAdAllowedForCurrentPlatform(adData) {
    if (!adData) return true;
    const rawTarget = String(adData.targetPlatform || adData.placement || "both").toLowerCase().trim();
    const inApk = isRunningInMobileApk();
    if (rawTarget === "website" || rawTarget === "web" || rawTarget === "only-website" || rawTarget.includes("only website")) {
        return !inApk;
    }
    if (rawTarget === "mobile" || rawTarget === "apk" || rawTarget === "only-mobile" || rawTarget.includes("mobile application") || rawTarget.includes("android apk")) {
        return inApk;
    }
    return true; // "both"
}

    const checkIsAdActive = async () => {
        try {
            if (typeof localStorage !== "undefined") {
                if (localStorage.getItem("silentkey_twincraft_ad_disabled") === "true" ||
                    localStorage.getItem("silentkey_ads_disabled") === "true") {
                    return false;
                }
            }
            const snap = await withTimeout(getDoc(doc(db, "advertisements", "twincraft")), 3000, "ad check");
            if (!snap.exists()) {
                return false;
            }
            const data = snap.data();
            return Boolean(data && data.enabled === true && data.disabled !== true && data.status !== "disabled" && data.active !== false && isAdAllowedForCurrentPlatform(data));
        } catch {
            // Permission denied or network issue means ad is disabled by admin rules
            return false;
        }
    };

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            if (!auth.currentUser)
                return;
            setLoadError(false);
            try {
                const snap = await withTimeout(getDoc(doc(db, "users", auth.currentUser.uid)), 10000, "profile photo load");
                if (cancelled)
                    return;
                if (snap.exists()) {
                    const data = snap.data();
                    setProfile(data);
                    setPreview(data.photoURL || "");
                }
            }
            catch (err) {
                console.error(err);
                if (!cancelled)
                    setLoadError(true);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [loadAttempt]);

    useEffect(() => {
        if (!forcedAd) return;
        if (adSecondsLeft <= 0) {
            commitAvatarSave();
            return;
        }
        const timer = setTimeout(() => {
            setAdSecondsLeft((s) => Math.max(0, s - 1));
        }, 1000);
        return () => clearTimeout(timer);
    }, [forcedAd, adSecondsLeft]);

    const commitAvatarSave = async (photoOverride = null) => {
        const photo = photoOverride || pendingPhoto;
        if (!photo) {
            setForcedAd(false);
            return;
        }
        setSaving(true);
        try {
            await withTimeout(updateDoc(doc(db, "users", auth.currentUser.uid), {
                photoURL: photo,
            }), 10000, "avatar save");
            setPreview(photo);
            setProfile((p) => ({ ...p, photoURL: photo }));
            window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { photoURL: photo } }));
            setToast({ type: "success", message: "Profile photo updated successfully." });
        } catch (err) {
            console.error(err);
            setToast({
                type: "error",
                message: err.message || "Could not save profile photo.",
            });
        } finally {
            setSaving(false);
            setForcedAd(false);
            setPendingPhoto(null);
        }
    };

    const chooseFile = () => {
        fileInputRef.current?.click();
    };

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file)
            return;
        try {
            const dataUrl = await compressAvatar(file, {
                maxSize: 128,
                maxBytes: 80000,
            });
            const isAdActive = await checkIsAdActive();
            if (!isAdActive) {
                await commitAvatarSave(dataUrl);
            } else {
                setPendingPhoto(dataUrl);
                setAdSecondsLeft(5);
                setForcedAd(true);
            }
        }
        catch (err) {
            console.error(err);
            setToast({
                type: "error",
                message: err.message || "Could not prepare profile photo.",
            });
        }
    };

    const useGooglePhoto = async () => {
        const googlePhoto = auth.currentUser?.photoURL || "";
        if (!googlePhoto) {
            setToast({ type: "info", message: "This Google account has no photo." });
            return;
        }
        const isAdActive = await checkIsAdActive();
        if (!isAdActive) {
            await commitAvatarSave(googlePhoto);
        } else {
            setPendingPhoto(googlePhoto);
            setAdSecondsLeft(5);
            setForcedAd(true);
        }
    };

    const removePhoto = async () => {
        setSaving(true);
        try {
            await withTimeout(updateDoc(doc(db, "users", auth.currentUser.uid), {
                photoURL: "",
            }), 10000, "avatar remove");
            setPreview("");
            setProfile((p) => ({ ...p, photoURL: "" }));
            window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { photoURL: "" } }));
            setToast({ type: "success", message: "Profile photo removed." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not remove profile photo." });
        }
        finally {
            setSaving(false);
        }
    };

    if (loadError) {
        return (_jsx("div", { className: "page", children: _jsxs("div", { className: "load-error-box", children: [_jsx("div", { className: "load-error-icon", children: "\u26A0\uFE0F" }), _jsx("div", { className: "load-error-title", children: "Couldn't load your profile photo" }), _jsx("div", { className: "load-error-body", children: "This is usually a brief connection hiccup. Try again." }), _jsx("div", { className: "load-error-actions", children: _jsx("button", { onClick: () => setLoadAttempt((n) => n + 1), children: "Retry" }) })] }) }));
    }

    return (_jsxs("div", { className: "page", children: [_jsx("div", { className: "page-title", children: "Profile Photo" }), _jsx("div", { className: "page-sub", children: "Upload a tiny compressed avatar saved inside your profile" }), _jsxs("div", { className: "card avatar-card-center", children: [_jsx("div", { className: "avatar-page-center", children: _jsx(Avatar, { photoURL: preview, nickname: profile?.nickname || "?", size: 112, online: true }) }), _jsx("div", { className: "avatar-page-name", children: profile?.nickname || "…" }), _jsx("div", { className: "avatar-page-skid", children: profile?.skid || "" }), _jsx("input", { ref: fileInputRef, className: "avatar-file-input", type: "file", accept: "image/*", onChange: handleFile, disabled: saving }), _jsxs("div", { className: "avatar-actions", children: [_jsx("button", { onClick: chooseFile, disabled: saving, children: saving ? "Saving…" : "Upload Custom Photo" }), _jsx("button", { className: "ghost", onClick: useGooglePhoto, disabled: saving, children: "Use Google Photo" }), _jsx("button", { className: "danger", onClick: removePhoto, disabled: saving || !preview, children: "Remove Photo" })] }), _jsx("p", { className: "avatar-page-note", children: "The image is cropped square, resized to 128x128, compressed to WebP, and saved as a tiny data URL in Firestore. No Firebase Storage needed." })] }), forcedAd && (_jsx("div", { className: "avatar-ad-overlay", children: _jsxs("div", { className: "avatar-ad-card", children: [_jsxs("div", { className: "avatar-ad-top", children: [_jsx("span", { className: "avatar-ad-badge", children: "Sponsored Partner" }), _jsxs("span", { className: "avatar-ad-timer", children: ["Updating in ", adSecondsLeft, "s..."] })] }), _jsx("div", { className: "avatar-ad-progress-track", children: _jsx("div", { className: "avatar-ad-progress-fill", style: { width: ((5 - adSecondsLeft) / 5 * 100) + "%" } }) }), _jsx("div", { className: "avatar-ad-media", children: _jsx("img", { src: "/assets/advertisements/twincraft/twincraft_banner.jpg", alt: "TwinCraft Studio" }) }), _jsxs("div", { className: "avatar-ad-details", children: [_jsx("div", { className: "avatar-ad-title", children: "TwinCraft Studio — Handcrafted Miniatures" }), _jsx("div", { className: "avatar-ad-text", children: "Custom scale models, architectural dioramas, and limited collectibles. Discover handcrafted excellence." }), _jsx("a", { href: "https://twincraft.netlify.app/", target: "_blank", rel: "noopener noreferrer sponsored", className: "avatar-ad-link", children: "Explore TwinCraft Collections ↗" }), _jsx("div", { className: "avatar-ad-notice", children: "Your profile photo will be automatically saved when this countdown completes." })] })] }) })), toast && (_jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) }))] }));
}
