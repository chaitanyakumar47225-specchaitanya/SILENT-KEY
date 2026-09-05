import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js";
import withTimeout from "../utils/withTimeout.js";
import { compressAvatar } from "../utils/avatarImage.js";
import Avatar from "../components/Avatar.js";
import Toast from "../components/Toast.js";
export default function AvatarPage() {
    const fileInputRef = useRef(null);
    const [profile, setProfile] = useState(null);
    const [preview, setPreview] = useState("");
    const [saving, setSaving] = useState(false);
    const [toast, setToast] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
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
    const chooseFile = () => {
        fileInputRef.current?.click();
    };
    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file)
            return;
        setSaving(true);
        try {
            const dataUrl = await compressAvatar(file, {
                maxSize: 128,
                maxBytes: 80000,
            });
            setPreview(dataUrl);
            await withTimeout(updateDoc(doc(db, "users", auth.currentUser.uid), {
                photoURL: dataUrl,
            }), 10000, "avatar save");
            setProfile((p) => ({ ...p, photoURL: dataUrl }));
            window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { photoURL: dataUrl } }));
            setToast({ type: "success", message: "Profile photo updated." });
        }
        catch (err) {
            console.error(err);
            setToast({
                type: "error",
                message: err.message || "Could not save profile photo.",
            });
        }
        finally {
            setSaving(false);
        }
    };
    const useGooglePhoto = async () => {
        const googlePhoto = auth.currentUser?.photoURL || "";
        if (!googlePhoto) {
            setToast({ type: "info", message: "This Google account has no photo." });
            return;
        }
        setSaving(true);
        try {
            await withTimeout(updateDoc(doc(db, "users", auth.currentUser.uid), {
                photoURL: googlePhoto,
            }), 10000, "google photo save");
            setPreview(googlePhoto);
            setProfile((p) => ({ ...p, photoURL: googlePhoto }));
            window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { photoURL: googlePhoto } }));
            setToast({ type: "success", message: "Google photo restored." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not restore Google photo." });
        }
        finally {
            setSaving(false);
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
    return (_jsxs("div", { className: "page", children: [_jsx("div", { className: "page-title", children: "Profile Photo" }), _jsx("div", { className: "page-sub", children: "Upload a tiny compressed avatar saved inside your profile" }), _jsxs("div", { className: "card avatar-card-center", children: [_jsx("div", { className: "avatar-page-center", children: _jsx(Avatar, { photoURL: preview, nickname: profile?.nickname || "?", size: 112, online: true }) }), _jsx("div", { className: "avatar-page-name", children: profile?.nickname || "…" }), _jsx("div", { className: "avatar-page-skid", children: profile?.skid || "" }), _jsx("input", { ref: fileInputRef, className: "avatar-file-input", type: "file", accept: "image/*", onChange: handleFile, disabled: saving }), _jsxs("div", { className: "avatar-actions", children: [_jsx("button", { onClick: chooseFile, disabled: saving, children: saving ? "Saving…" : "Upload Custom Photo" }), _jsx("button", { className: "ghost", onClick: useGooglePhoto, disabled: saving, children: "Use Google Photo" }), _jsx("button", { className: "danger", onClick: removePhoto, disabled: saving || !preview, children: "Remove Photo" })] }), _jsx("p", { className: "avatar-page-note", children: "The image is cropped square, resized to 128x128, compressed to WebP, and saved as a tiny data URL in Firestore. No Firebase Storage needed." })] }), toast && (_jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) }))] }));
}
