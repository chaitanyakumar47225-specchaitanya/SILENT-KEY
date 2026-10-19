import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState, useRef } from "react";
import { useLocation } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=11.2.5.1";
import Toast from "../components/toast.js?v=11.2.5.1";
export default function Success() {
    const location = useLocation();
    const [skid, setSkid] = useState(location.state?.skid || "");
    const [toast, setToast] = useState(null);
    const [copied, setCopied] = useState(false);
    const timerRef = useRef(null);
    useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);
    useEffect(() => {
        let cancelled = false;
        if (skid || !auth.currentUser)
            return undefined;
        getDoc(doc(db, "users", auth.currentUser.uid))
            .then((snap) => {
            if (!cancelled && snap.exists())
                setSkid(snap.data()?.skid || "");
        })
            .catch(() => {
            if (!cancelled)
                setToast({ type: "error", message: "Could not load your SK-ID." });
        });
        return () => { cancelled = true; };
    }, [skid]);
    const copySkId = async () => {
        if (!skid)
            return;
        try {
            await navigator.clipboard.writeText(skid);
            setCopied(true);
            setToast({ message: "SK-ID copied to clipboard!", type: "success" });
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setCopied(false), 2000);
        }
        catch {
            setToast({ message: "Could not copy. Please copy it manually.", type: "error" });
        }
    };
    return (_jsxs("div", { className: "auth-page", children: [_jsxs("div", { className: "auth-card", children: [_jsx("img", { className: "auth-brand-mark", src: "/assets/brand/silent-key-mark-160.png", alt: "", width: "88", height: "88" }), _jsx("div", { className: "auth-logo", children: "You're all set!" }), _jsx("div", { className: "auth-tagline", children: "Your Silent Key account has been created" }), _jsxs("div", { className: "auth-skid-section", children: [_jsx("span", { className: "auth-skid-label", children: "Your SK-ID" }), _jsx("div", { className: "skid-display", children: skid || "Loading…" })] }), _jsx("div", { className: "auth-warning", children: "\u26A0\uFE0F Save your SK-ID. Share it only with people you want to chat with. You can always find it in Settings." }), _jsx("button", { className: `auth-full-btn ${copied ? "success" : ""}`, onClick: copySkId, disabled: !skid, children: copied ? "✓ Copied!" : "Copy SK-ID" }), _jsx("button", { className: "ghost auth-full-btn-last", onClick: () => window.location.replace("/chat"), disabled: !skid, children: "Go to Chats \u2192" })] }), toast && _jsx(Toast, { message: toast.message, type: toast.type, onClose: () => setToast(null) })] }));
}
