import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=8.5.4";
import Toast from "../components/toast.js?v=8.5.4";
import withTimeout from "../utils/withtimeout.js?v=8.5.4";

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

function isApkBrowserHandoff() {
    if (typeof window === "undefined") return false;
    try {
        const params = new URLSearchParams(window.location.search || "");
        return params.get("apk_auth") === "1" || sessionStorage.getItem("silentkey_apk_auth") === "1";
    } catch {
        return false;
    }
}

function buildApkReturnDeepLinks(idToken, accessToken) {
    const q = `idToken=${encodeURIComponent(idToken || "")}&accessToken=${encodeURIComponent(accessToken || "")}`;
    return {
        intentUrl: `intent://auth?${q}#Intent;scheme=silentkey;package=in.silentkey.app;end`,
        schemeUrl: `silentkey://auth?${q}`
    };
}

export default function Login() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [toast, setToast] = useState(null);
    const [pendingConnect, setPendingConnect] = useState("");
    const [apkReturnLinks, setApkReturnLinks] = useState(null);
    const apkMode = isApkBrowserHandoff();

    const handoffCredentialToApk = (result) => {
        try {
            const cred = GoogleAuthProvider.credentialFromResult(result);
            const idToken = cred?.idToken || "";
            const accessToken = cred?.accessToken || "";
            if (idToken || accessToken) {
                sessionStorage.removeItem("silentkey_apk_auth");
                const links = buildApkReturnDeepLinks(idToken, accessToken);
                setApkReturnLinks(links);
                setLoading(false);
                window.location.href = links.intentUrl;
                setTimeout(() => {
                    window.location.href = links.schemeUrl;
                }, 450);
                return true;
            }
        } catch (e) {
            console.error("APK handoff extraction failed:", e);
        }
        return false;
    };

    const routeAuthenticatedUser = async (firebaseUser) => {
        if (!firebaseUser?.uid) return;
        setLoading(true);
        const searchSuffix = typeof window !== "undefined" ? (window.location.search || "") : "";
        try {
            const snap = await withTimeout(getDoc(doc(db, "users", firebaseUser.uid)), 6000, "login profile check");
            if (snap.exists() && snap.data()?.skid) {
                navigate(`/chat${searchSuffix}`, { replace: true });
                return;
            }
            navigate("/setup", { replace: true });
        } catch {
            navigate(`/chat${searchSuffix}`, { replace: true });
        }
    };

    useEffect(() => {
        try {
            const params = new URLSearchParams(window.location.search || "");
            if (params.get("apk_auth") === "1") {
                sessionStorage.setItem("silentkey_apk_auth", "1");
            }
        } catch {}

        try {
            import("https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js")
                .then((m) => m.getRedirectResult && m.getRedirectResult(auth))
                .then((res) => {
                    if (res?.user) {
                        if (isApkBrowserHandoff() && handoffCredentialToApk(res)) {
                            return;
                        }
                        routeAuthenticatedUser(res.user);
                    }
                })
                .catch(() => {});
        } catch {}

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
        } catch {}

        const unsub = onAuthStateChanged(auth, (u) => {
            // In apk_auth mode inside the external browser, wait for GoogleAuthProvider credential handoff
            if (isApkBrowserHandoff()) return;
            if (u?.uid) {
                routeAuthenticatedUser(u);
            }
        });
        return () => unsub();
    }, []);

    const login = () => {
        if (loading)
            return;

        // If user is inside the Android APK, open the phone's Default Browser where Google accounts are already logged in
        if (typeof window !== "undefined" && window.SilentKeyNative && typeof window.SilentKeyNative.signInWithDeviceGoogleAccount === "function") {
            setLoading(true);
            setToast({ type: "info", message: "Opening your default browser to select your Google account…" });
            window.SilentKeyNative.signInWithDeviceGoogleAccount();
            setTimeout(() => setLoading(false), 3500);
            return;
        }

        setLoading(true);
        setToast(null);

        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        const signInPromise = signInWithPopup(auth, provider);

        withTimeout(signInPromise, 60000, "Google sign-in")
            .then(async (result) => {
                if (result?.user) {
                    if (isApkBrowserHandoff() && handoffCredentialToApk(result)) {
                        return;
                    }
                    await routeAuthenticatedUser(result.user);
                }
            })
            .catch(async (error) => {
                const code = String(error?.code || "");
                if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
                    try {
                        setToast({ type: "info", message: "Redirecting to Google Sign-In in this tab…" });
                        const { signInWithRedirect } = await import("https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js");
                        await signInWithRedirect(auth, provider);
                        return;
                    } catch (redirErr) {
                        console.error("Redirect sign-in fallback failed:", redirErr);
                    }
                }
                if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
                    console.info("Google sign-in did not complete:", code);
                } else {
                    console.error("Google sign-in failed:", error);
                }

                setToast({
                    type: "error",
                    message: friendlySignInMessage(error),
                });
                setLoading(false);
            });
    };

    return (_jsxs("div", { className: "auth-page", children: [
        _jsxs("div", { className: "auth-card", children: [
            _jsx("img", { className: "auth-brand-logo", src: "/assets/brand/silent-key-logo-web.png", alt: "Silent Key", width: "360", height: "240" }),
            _jsx("div", { className: "auth-tagline", children: apkMode ? "Select your Google Account to return to the Silent Key Android App" : "Private SK-ID based temporary messaging" }),
            pendingConnect && _jsxs("div", { style: { background: "rgba(59, 130, 246, 0.14)", border: "1px solid rgba(96, 165, 250, 0.4)", borderRadius: "8px", padding: "10px 14px", marginBottom: "14px", fontSize: "0.86rem", color: "#93c5fd", textAlign: "center" }, children: ["🔗 Direct chat invite ready: ", _jsx("strong", { style: { color: "#fff" }, children: pendingConnect }), ". Sign in with Google to connect automatically."] }),
            apkReturnLinks ? (
                _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: "10px", marginTop: "8px" }, children: [
                    _jsx("a", {
                        href: apkReturnLinks.intentUrl,
                        className: "auth-submit",
                        style: { display: "block", textAlign: "center", textDecoration: "none", background: "#238636" },
                        children: "✓ Signed In! Return to Silent Key App →"
                    }),
                    _jsx("p", { className: "landing-note", children: "If your browser did not switch back automatically, tap the green button above to open the Silent Key app." })
                ] })
            ) : (
                _jsx("button", {
                    className: "auth-submit",
                    type: "button",
                    onClick: login,
                    disabled: loading,
                    children: loading ? "Opening Google Accounts…" : (apkMode ? "Select Google Account for App" : "Continue with Google"),
                })
            ),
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
