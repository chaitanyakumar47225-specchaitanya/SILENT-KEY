import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useState } from "react";
const REASONS = [
    "Spam or scam",
    "Harassment or bullying",
    "Hate speech",
    "Sexual content",
    "Impersonation",
    "Something else",
];
/**
 * ReportModal
 * Props:
 *   targetName – string (nickname of person/message being reported)
 *   onSubmit   – (reason: string, note: string) => void
 *   onCancel   – () => void
 *   submitting – boolean
 */
export default function ReportModal({ targetName, onSubmit, onCancel, submitting }) {
    const [reason, setReason] = useState(null);
    const [note, setNote] = useState("");
    const handleSubmit = () => {
        if (!reason)
            return;
        onSubmit(reason, note.trim());
    };
    return (_jsx("div", { className: "modal-overlay", onClick: onCancel, children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "modal-title", children: ["Report ", targetName] }), _jsx("div", { className: "modal-body", children: "Help us understand what's wrong. Reports are sent to Silent Key admins for review." }), _jsx("div", { className: "report-reasons", children: REASONS.map((r) => (_jsx("button", { className: `report-reason-btn ${reason === r ? "selected" : ""}`, onClick: () => setReason(r), children: r }, r))) }), _jsxs("div", { className: "field", children: [_jsx("label", { htmlFor: "report-note", children: "Additional details (optional)" }), _jsx("textarea", { id: "report-note", placeholder: "Anything else we should know\u2026", value: note, onChange: (e) => setNote(e.target.value), maxLength: 500 })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", onClick: onCancel, children: "Cancel" }), _jsx("button", { className: "danger", onClick: handleSubmit, disabled: !reason || submitting, children: submitting ? "Submitting…" : "Submit Report" })] })] }) }));
}
