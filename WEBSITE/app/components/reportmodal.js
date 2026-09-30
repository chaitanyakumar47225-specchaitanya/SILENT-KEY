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
 *   targetName        – string (nickname of person/message being reported)
 *   reportedPlaintext – string (decrypted text evidence)
 *   onSubmit          – (reason: string, note: string) => void
 *   onCancel          – () => void
 *   submitting        – boolean
 */
export default function ReportModal({ targetName, reportedPlaintext, onSubmit, onCancel, submitting }) {
    const [reason, setReason] = useState(null);
    const [note, setNote] = useState("");

    const handleSubmit = () => {
        if (!reason)
            return;
        onSubmit(reason, note.trim());
    };

    return (_jsx("div", { className: "modal-overlay", onClick: onCancel, children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [
        _jsxs("div", { className: "modal-title", children: ["Report ", targetName] }),
        _jsx("div", { className: "modal-body", children: "Help us understand what's wrong. Because Silent Key uses client-side End-to-End Encryption (E2EE), submitting a report securely shares the decrypted evidence below with administrators for human review." }),
        reportedPlaintext && (_jsxs("div", { className: "field", children: [
            _jsx("label", { children: "Reported Content (Decrypted Evidence)" }),
            _jsx("div", {
                style: {
                    background: "rgba(239, 68, 68, 0.08)",
                    border: "1px solid rgba(239, 68, 68, 0.25)",
                    borderRadius: "6px",
                    padding: "8px 12px",
                    fontSize: "0.85rem",
                    color: "#fca5a5",
                    maxHeight: "90px",
                    overflowY: "auto",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word"
                },
                children: reportedPlaintext
            })
        ] })),
        _jsx("div", { className: "report-reasons", children: REASONS.map((r) => (
            _jsx("button", {
                type: "button",
                className: `report-reason-btn ${reason === r ? "selected" : ""}`,
                onClick: () => setReason(r),
                children: r
            }, r)
        )) }),
        _jsxs("div", { className: "field", children: [
            _jsx("label", { htmlFor: "report-note", children: "Additional details (optional)" }),
            _jsx("textarea", {
                id: "report-note",
                placeholder: "Anything else we should know…",
                value: note,
                onChange: (e) => setNote(e.target.value),
                maxLength: 500
            })
        ] }),
        _jsxs("div", { className: "modal-actions", children: [
            _jsx("button", { type: "button", className: "ghost", onClick: onCancel, children: "Cancel" }),
            _jsx("button", {
                type: "button",
                className: "danger",
                onClick: handleSubmit,
                disabled: !reason || submitting,
                children: submitting ? "Submitting…" : "Submit Report"
            })
        ] })
    ] }) }));
}
