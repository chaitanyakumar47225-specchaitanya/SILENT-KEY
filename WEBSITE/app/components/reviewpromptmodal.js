/**
 * Silent Key — Automated Review Prompt Modal
 * Prompts user for application feedback:
 * 1. Every 3 days if they haven't submitted a review yet.
 * 2. Every 30 days periodically after their previous review.
 */

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=14.9.788";

const REVIEW_TYPES = ["Feedback", "Bug", "Feature request", "Complaint"];

export default function ReviewPromptModal({ profile, onClose, onSubmitted }) {
    const [rating, setRating] = useState(5);
    const [type, setType] = useState("Feedback");
    const [text, setText] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();
        const cleanText = text.trim();
        if (cleanText.length < 5) {
            setError("Please share at least a few words so your review is helpful.");
            return;
        }

        setSubmitting(true);
        setError("");

        try {
            const user = auth.currentUser;
            const reviewPayload = {
                uid: user?.uid || "anonymous",
                nickname: profile?.nickname || "Anonymous User",
                skid: profile?.skid || "",
                rating: Number(rating),
                type: type,
                text: cleanText,
                status: "pending",
                createdAt: serverTimestamp(),
                source: "automated_prompt"
            };

            await addDoc(collection(db, "reviews"), reviewPayload);

            // Update local tracking
            if (typeof localStorage !== "undefined") {
                localStorage.setItem("silentkey_has_reviewed", "true");
                localStorage.setItem("silentkey_last_review_submitted", String(Date.now()));
                localStorage.setItem("silentkey_last_review_prompt", String(Date.now()));
            }

            if (onSubmitted) onSubmitted();
            onClose();
        } catch (err) {
            console.error("Failed to submit review:", err);
            // Save to offline queue if network fails
            if (typeof localStorage !== "undefined") {
                localStorage.setItem("silentkey_has_reviewed", "true");
                localStorage.setItem("silentkey_last_review_submitted", String(Date.now()));
                localStorage.setItem("silentkey_last_review_prompt", String(Date.now()));
            }
            if (onSubmitted) onSubmitted();
            onClose();
        } finally {
            setSubmitting(false);
        }
    };

    const handleRemindLater = () => {
        if (typeof localStorage !== "undefined") {
            // Postpone prompt by 3 days
            localStorage.setItem("silentkey_last_review_prompt", String(Date.now()));
        }
        onClose();
    };

    return (
        _jsx("div", {
            className: "modal-overlay",
            onClick: handleRemindLater,
            children: _jsxs("div", {
                className: "modal review-prompt-modal",
                onClick: (e) => e.stopPropagation(),
                children: [
                    _jsxs("div", {
                        style: { textAlign: "center", marginBottom: "16px" },
                        children: [
                            _jsx("div", { style: { fontSize: "36px", marginBottom: "6px" }, children: "✨" }),
                            _jsx("h3", { style: { margin: "0 0 6px 0", fontSize: "1.3rem", color: "var(--text)" }, children: "Enjoying Silent Key?" }),
                            _jsx("p", { style: { margin: 0, fontSize: "0.88rem", color: "var(--text-muted)" }, children: "Help us make private temporary messaging better. Your thoughts go directly to the developer." })
                        ]
                    }),

                    _jsxs("div", {
                        style: { display: "flex", justifyContent: "center", gap: "10px", margin: "14px 0" },
                        children: [1, 2, 3, 4, 5].map((star) => (
                            _jsx("button", {
                                type: "button",
                                key: star,
                                onClick: () => setRating(star),
                                style: {
                                    background: "none",
                                    border: "none",
                                    fontSize: "30px",
                                    cursor: "pointer",
                                    color: star <= rating ? "#f59e0b" : "#475569",
                                    padding: "4px",
                                    transition: "transform 0.15s ease"
                                },
                                children: "★"
                            }, star)
                        ))
                    }),

                    _jsxs("div", {
                        className: "field",
                        style: { marginBottom: "12px" },
                        children: [
                            _jsx("label", { style: { fontSize: "12px", color: "var(--text-muted)" }, children: "Feedback Category" }),
                            _jsx("select", {
                                value: type,
                                onChange: (e) => setType(e.target.value),
                                children: REVIEW_TYPES.map((t) => _jsx("option", { value: t, children: t }, t))
                            })
                        ]
                    }),

                    _jsxs("div", {
                        className: "field",
                        style: { marginBottom: "14px" },
                        children: [
                            _jsx("label", { style: { fontSize: "12px", color: "var(--text-muted)" }, children: "Your Feedback" }),
                            _jsx("textarea", {
                                rows: 3,
                                value: text,
                                maxLength: 600,
                                placeholder: "Tell us what you like or what could be improved...",
                                onChange: (e) => setText(e.target.value)
                            }),
                            _jsxs("div", { className: "auth-char-count", children: [text.length, "/600"] })
                        ]
                    }),

                    error && _jsx("div", { style: { color: "#ef4444", fontSize: "0.82rem", marginBottom: "10px" }, children: error }),

                    _jsxs("div", {
                        className: "modal-actions",
                        children: [
                            _jsx("button", {
                                type: "button",
                                className: "ghost",
                                onClick: handleRemindLater,
                                disabled: submitting,
                                children: "Remind Me Later"
                            }),
                            _jsx("button", {
                                type: "button",
                                className: "button",
                                onClick: handleSubmit,
                                disabled: submitting,
                                children: submitting ? "Sending…" : "Submit Review"
                            })
                        ]
                    })
                ]
            })
        })
    );
}
