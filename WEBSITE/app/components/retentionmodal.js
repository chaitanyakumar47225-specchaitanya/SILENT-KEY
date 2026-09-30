import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { RETENTION_OPTIONS, formatRetentionLabel } from "../utils/retention.js";

export default function RetentionModal({ currentRetentionMs, onSave, onClose }) {
  const [selectedMs, setSelectedMs] = useState(currentRetentionMs || (7 * 24 * 60 * 60 * 1000));

  const handleSave = () => {
    if (onSave) onSave(selectedMs);
    if (onClose) onClose();
  };

  return _jsx("div", {
    className: "modal-overlay",
    onClick: onClose,
    children: _jsxs("div", {
      className: "modal-card",
      onClick: (e) => e.stopPropagation(),
      children: [
        _jsxs("div", {
          className: "modal-header",
          children: [
            _jsx("h3", { children: "Message Disappearing Timer" }),
            _jsx("button", {
              type: "button",
              className: "ghost sm icon-only",
              onClick: onClose,
              "aria-label": "Close",
              children: "✕"
            })
          ]
        }),
        _jsxs("div", {
          className: "modal-body",
          style: { display: "flex", flexDirection: "column", gap: "12px", padding: "16px 0" },
          children: [
            _jsx("p", {
              style: { fontSize: "0.88rem", color: "#94a3b8", margin: 0 },
              children: "Choose how long new messages remain visible before being automatically purged:"
            }),
            _jsx("div", {
              style: { display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" },
              children: RETENTION_OPTIONS.map((opt) => (
                _jsxs("label", {
                  key: opt.value,
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "12px 14px",
                    borderRadius: "8px",
                    background: selectedMs === opt.value ? "rgba(37,99,235,0.15)" : "#14171d",
                    border: `1px solid ${selectedMs === opt.value ? "#2563eb" : "rgba(255,255,255,0.08)"}`,
                    cursor: "pointer"
                  },
                  children: [
                    _jsx("span", { style: { fontWeight: 500, color: "#f8fafc" }, children: opt.label }),
                    _jsx("input", {
                      type: "radio",
                      name: "retention_timer",
                      checked: selectedMs === opt.value,
                      onChange: () => setSelectedMs(opt.value)
                    })
                  ]
                })
              ))
            })
          ]
        }),
        _jsxs("div", {
          className: "modal-footer",
          children: [
            _jsx("button", {
              type: "button",
              className: "secondary",
              onClick: onClose,
              children: "Cancel"
            }),
            _jsx("button", {
              type: "button",
              className: "primary",
              onClick: handleSave,
              children: "Apply Setting"
            })
          ]
        })
      ]
    })
  });
}
