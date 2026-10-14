import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "../firebase.js?v=8.2.2";
import Toast from "../components/toast.js?v=8.2.2";
import withTimeout from "../utils/withtimeout.js?v=8.2.2";

function friendlySignInMessage(error) {
    const code = String(error?.code || "");

    if (code === "auth/popup-closed-by-user")
        return "Google sign-in was closed before it finished. Please try again.";
    if (code === "auth/cancelled-popup-request")
        return "Another Google sign-in request was already open. Please try again.";
    if (code === "auth/popup-blocked")
        return "Your browser blocked the Google sign-in window. Allow popups for this site and try again.";
    if (code === "auth/network-request-failed")
        return "Google sign-in could not connect. Check your internet connection and try again.";
    if (code === "auth/unauthorized-domain")
        return "This website domain is not authorized in Firebase Authentication.";
    if (code === "auth/account-exists-with-different-credential")
        return "This email already uses a different sign-in method.";
    if (code === "auth/operation-not-supported-in-this-environment")
        return "Google sign-in is not supported in this browser environment.";
    if (code === "auth/web-storage-unsupported")
        return "Your browser blocked the storage required for Google sign-in.";
    if (String(error?.message || "").includes("Timed out waiting for Google sign-in"))
        return "The Google sign-in window did not respond. Close it, then try again in the clean browser window.";

    return "Google sign-in failed. Please try again.";
}

export default function Login() {
    const [loading, setLoading] = useState(false);
    const [toast, setToast] = useState(null);

    const [pendingConnect, setPendingConnect] = useState("");

    useEffect(() => {
        try {
            import("https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js").then((m) => m.getRedirectResult && m.getRedirectResult(auth)).catch(() => {});
        } catch (e) {}
        try {
            const params = new URLSearchParams(window.location.search);
            const connectParam = (params.get("connect") || params.get("to") || "").toUpperCase().replace(/\s+/g, "");
            if (connectParam) {
                sessionStorage.setItem("silentkey_pending_connect", connectParam);
                localStorage.setItem("silentkey_pending_connect", connectParam);
                setPendingConnect(connectParam);
            } else {
                const existing = sessionStorage.getItem("silentkey_pending_connect") || localStorage.getItem("silentkey_pending_connect") || "";
                if (existing) setPendingConnect(existing);
            }
        } catch (e) {}
    }, []);

    const login = () => {
        if (loading)
            return;

        setLoading(true);
        setToast(null);

        // Start the popup directly inside the click event. Do not await any
        // other work first, because browsers may otherwise treat it as blocked.
        const provider = new GoogleAuthProvider();
        const signInPromise = signInWithPopup(auth, provider);

        withTimeout(signInPromise, 60000, "Google sign-in")
            .catch(async (error) => {
                const code = String(error?.code || "");
                if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
                    try {
                        setToast({ type: "info", message: "Popup blocked — redirecting to Google Sign-In in this tab…" });
                        const { signInWithRedirect } = await import("https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js");
                        await signInWithRedirect(auth, provider);
                        return;
                    } catch (redirErr) {
                        console.error("Redirect sign-in fallback failed:", redirErr);
                    }
                }
                if (code === "auth/popup-closed-by-user"
                    || code === "auth/cancelled-popup-request") {
                    console.info("Google sign-in did not complete:", code);
                }
                else {
                    console.error("Google sign-in failed:", error);
                }

                setToast({
                    type: "error",
                    message: friendlySignInMessage(error),
                });
            })
            .finally(() => {
                setLoading(false);
            });
    };

    return (_jsxs("div", { className: "auth-page", children: [
        _jsxs("div", { className: "auth-card", children: [
            _jsx("img", { className: "auth-brand-logo", src: "/assets/brand/silent-key-logo-web.png", alt: "Silent Key", width: "360", height: "240" }),
            _jsx("div", { className: "auth-tagline", children: "Private SK-ID based temporary messaging" }),
            _jsx("button", {
                className: "auth-submit",
                type: "button",
                onClick: login,
                disabled: loading,
                children: loading ? "Connecting to Google…" : "Continue with Google",
            }),
            _jsx("p", { className: "landing-note", children: "New users create a nickname and receive an SK-ID after Google sign-in. Existing users return directly to their chats." }),
            _jsxs("div", { className: "landing-links", children: [
                _jsx("a", { href: "/", children: "Public website" }),
                _jsx("a", { href: "/privacy.html", children: "Privacy" }),
                _jsx("a", { href: "/help.html", children: "Help" }),
            ] }),
        ] }),
        toast && _jsx(Toast, {
            type: toast.type,
            message: toast.message,
            onClose: () => setToast(null),
        }),
    ] }));
}
