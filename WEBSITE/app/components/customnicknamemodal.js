/**
 * CustomNicknameModal — Private Client-Side Alias Editor
 * Allows users to set a custom display name for a contact.
 *
 * Privacy Guarantees:
 * - Stored 100% locally on this device in localStorage
 * - Never sent to Firebase Firestore or any network endpoint
 * - The other participant cannot see or detect this nickname
 *
 * Props:
 *   targetUser  – { uid, skid, nickname, photoURL }
 *   onClose     – () => void
 *   onUpdated   – (newAlias: string) => void
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { getCustomNickname, setCustomNickname, removeCustomNickname } from "../utils/customnicknames.js?v=14.9.788";

export default function CustomNicknameModal({ targetUser, onClose, onUpdated }) {
  const identifier = targetUser?.skid || targetUser?.uid;
  const originalNickname = targetUser?.nickname || "Anonymous";
  const [alias, setAlias] = useState(getCustomNickname(identifier));
  const [savedToast, setSavedToast] = useState(false);

  const handleSave = (e) => {
    e?.preventDefault();
    const clean = setCustomNickname(identifier, alias);
    setSavedToast(true);
    if (onUpdated) onUpdated(clean);
    setTimeout(() => {
      onClose();
    }, 400);
  };

  const handleReset = () => {
    removeCustomNickname(identifier);
    setAlias("");
    if (onUpdated) onUpdated("");
    onClose();
  };

  return _jsx("div", {
    className: "modal-overlay",
    onClick: onClose,
    children: _jsxs("div", {
      className: "modal-card",
      onClick: (e) => e.stopPropagation(),
      style: { maxWidth: "440px" },
      children: [
        _jsxs("div", {
          className: "modal-header",
          children: [
            _jsx("h3", { children: "✏️ Set Private Nickname" }),
            _jsx("button", {
              type: "button",
              className: "ghost sm icon-only",
              onClick: onClose,
              "aria-label": "Close",
              children: "✕"
            })
          ]
        }),
        _jsxs("form", {
          onSubmit: handleSave,
          children: [
            _jsxs("div", {
              className: "modal-body",
              style: { display: "flex", flexDirection: "column", gap: "14px" },
              children: [
                _jsx("p", {
                  style: { margin: 0, fontSize: "0.86rem", color: "var(--text-muted)", lineHeight: "1.5" },
                  children: "Give this contact a personal nickname. This nickname is 100% private to you and stored only on your device. The other user will never see it."
                }),
                _jsxs("div", {
                  style: { background: "var(--surface)", padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border)" },
                  children: [
                    _jsxs("div", { style: { fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }, children: ["Public Nickname: ", _jsx("strong", { style: { color: "var(--text)" }, children: originalNickname })] }),
                    _jsxs("div", { style: { fontSize: "0.78rem", fontFamily: "monospace", color: "var(--primary)", marginTop: "4px" }, children: ["Permanent SK-ID: ", identifier] })
                  ]
                }),
                _jsxs("div", {
                  className: "field",
                  children: [
                    _jsx("label", { htmlFor: "private-alias-input", style: { display: "block", fontSize: "0.85rem", fontWeight: 600, marginBottom: "6px" }, children: "Private Nickname" }),
                    _jsx("input", {
                      id: "private-alias-input",
                      type: "text",
                      className: "wallpaper-input",
                      value: alias,
                      onChange: (e) => setAlias(e.target.value),
                      maxLength: 32,
                      placeholder: `e.g. Best Friend, Work Colleague, or custom note`,
                      autoFocus: true
                    }),
                    _jsx("div", {
                      style: { fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" },
                      children: "Leave blank or click Reset to restore their original public nickname."
                    })
                  ]
                })
              ]
            }),
            _jsxs("div", {
              className: "modal-footer",
              children: [
                alias && _jsx("button", {
                  type: "button",
                  className: "ghost danger",
                  onClick: handleReset,
                  children: "Reset to Default"
                }),
                _jsx("button", {
                  type: "button",
                  className: "secondary",
                  onClick: onClose,
                  children: "Cancel"
                }),
                _jsx("button", {
                  type: "submit",
                  className: "primary",
                  children: savedToast ? "Saved!" : "Save Nickname"
                })
              ]
            })
          ]
        })
      ]
    })
  });
}
