import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { signOut } from "firebase/auth";
import { auth, db } from "../firebase.js?v=14.9.788";
import withTimeout from "../utils/withtimeout.js?v=14.9.788";
import { formatDateTime } from "../utils/time.js?v=14.9.788";
const MIN_APPEAL_LENGTH = 20;
const MAX_APPEAL_LENGTH = 1000;
function AppealSection({ actionId }) {
    const [appeal, setAppeal] = useState(undefined);
    const [message, setMessage] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    useEffect(() => {
        let cancelled = false;
        async function loadAppeal() {
            if (!actionId || !auth.currentUser) {
                setAppeal(null);
                return;
            }
            try {
                const snap = await withTimeout(getDoc(doc(db, "appeals", actionId)), 10000, "appeal status check");
                if (!cancelled)
                    setAppeal(snap.exists() ? snap.data() : null);
            }
            catch (err) {
                console.error("Appeal status check failed:", err);
                if (!cancelled) {
                    setAppeal(null);
                    setError("Could not check appeal status. Refresh and try again.");
                }
            }
        }
        loadAppeal();
        return () => { cancelled = true; };
    }, [actionId]);
    const submitAppeal = async () => {
        const clean = message.trim();
        setError("");
        if (!actionId) {
            setError("This older moderation action cannot be appealed from the app.");
            return;
        }
        if (clean.length < MIN_APPEAL_LENGTH) {
            setError(`Please explain the issue in at least ${MIN_APPEAL_LENGTH} characters.`);
            return;
        }
        if (clean.length > MAX_APPEAL_LENGTH) {
            setError(`Appeal must be ${MAX_APPEAL_LENGTH} characters or fewer.`);
            return;
        }
        if (!auth.currentUser) {
            setError("Your login session expired. Refresh and sign in again.");
            return;
        }
        setSaving(true);
        try {
            const payload = {
                actionId,
                userId: auth.currentUser.uid,
                message: clean,
                status: "pending",
                createdAt: serverTimestamp(),
                reviewedAt: null,
                reviewedBy: null,
                adminResponse: "",
            };
            // The appeal document ID equals the moderation action ID. Firestore rules
            // allow creation only, so a second submission for the same action is denied.
            await withTimeout(setDoc(doc(db, "appeals", actionId), payload), 15000, "appeal submission");
            setAppeal(payload);
            setMessage("");
        }
        catch (err) {
            console.error("Appeal submission failed:", err);
            setError(err?.code === "permission-denied"
                ? "An appeal has already been used for this moderation action."
                : "Could not submit the appeal. Refresh and try again.");
        }
        finally {
            setSaving(false);
        }
    };
    if (appeal === undefined) {
        return _jsx("div", { className: "appeal-status", children: "Checking appeal status\u2026" });
    }
    if (appeal) {
        const status = appeal.status || "pending";
        return (_jsxs("div", { className: `appeal-status appeal-${status}`, children: [_jsxs("strong", { children: ["Appeal: ", status.replaceAll("_", " ")] }), appeal.adminResponse && _jsx("p", { children: appeal.adminResponse }), status === "pending" && _jsx("p", { children: "Your one appeal is waiting for admin review." }), status === "approved" && (_jsx("button", { onClick: () => window.location.reload(), children: "Refresh Account Access" })), status === "pending" && (_jsx("button", { className: "ghost", onClick: () => window.location.reload(), children: "Refresh Appeal Status" }))] }));
    }
    return (_jsxs("div", { className: "appeal-box", children: [_jsx("div", { className: "appeal-title", children: "Think this action is wrong?" }), _jsx("p", { className: "appeal-help", children: "You may submit one appeal for this action. Explain clearly why the decision should be reviewed." }), _jsx("textarea", { value: message, onChange: (e) => setMessage(e.target.value), maxLength: MAX_APPEAL_LENGTH, placeholder: "Explain why you believe this moderation action is incorrect\u2026", disabled: saving }), _jsxs("div", { className: "appeal-counter", children: [message.length, "/", MAX_APPEAL_LENGTH] }), error && _jsx("div", { className: "auth-error", children: error }), _jsx("button", { onClick: submitAppeal, disabled: saving || message.trim().length < MIN_APPEAL_LENGTH, children: saving ? "Submitting…" : "Submit One-Time Appeal" })] }));
}
export default function ModerationScreen({ type, until = null, moderation = {} }) {
    const [remaining, setRemaining] = useState("");
    const suspended = type === "suspension";
    useEffect(() => {
        if (!suspended || !until)
            return undefined;
        const update = () => {
            const diff = until - Date.now();
            if (diff <= 0) {
                window.location.reload();
                return;
            }
            const days = Math.floor(diff / 86400000);
            const hours = Math.floor((diff % 86400000) / 3600000);
            const minutes = Math.floor((diff % 3600000) / 60000);
            setRemaining(days > 0 ? `${days}d ${hours}h ${minutes}m remaining` : `${hours}h ${minutes}m remaining`);
        };
        update();
        const timer = setInterval(update, 30000);
        return () => clearInterval(timer);
    }, [suspended, until]);
    return (_jsx("div", { className: "blocked-screen", children: _jsxs("div", { className: "blocked-card moderation-card", children: [_jsx("div", { className: `blocked-icon-badge ${suspended ? "" : "danger"}`, children: _jsx("svg", { width: "24", height: "24", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round", children: suspended ? [_jsx("rect", { x: "6", y: "4", width: "4", height: "16", rx: "1" }, "r1"), _jsx("rect", { x: "14", y: "4", width: "4", height: "16", rx: "1" }, "r2")] : [_jsx("circle", { cx: "12", cy: "12", r: "10" }, "c1"), _jsx("line", { x1: "4.93", y1: "4.93", x2: "19.07", y2: "19.07" }, "l1")] }) }), _jsx("h2", { className: `blocked-title ${suspended ? "suspended" : ""}`, children: suspended ? "Account Suspended" : "Account Blocked" }), _jsxs("div", { className: "moderation-details", children: [_jsxs("div", { children: [_jsx("span", { children: "Reason" }), _jsx("strong", { children: moderation.reason || "Community-guideline violation" })] }), moderation.note && _jsxs("div", { children: [_jsx("span", { children: "Details" }), _jsx("strong", { children: moderation.note })] }), suspended && until && _jsxs("div", { children: [_jsx("span", { children: "Ends" }), _jsx("strong", { children: new Date(until).toLocaleString() })] }), moderation.createdAt && _jsxs("div", { children: [_jsx("span", { children: "Applied" }), _jsx("strong", { children: formatDateTime(moderation.createdAt) })] })] }), remaining && _jsxs("div", { className: "blocked-timer", children: ["\u23F1 ", remaining] }), _jsx(AppealSection, { actionId: moderation.actionId || "" }), _jsx("button", { className: "ghost moderation-signout", onClick: () => signOut(auth), children: "Sign Out" })] }) }));
}
