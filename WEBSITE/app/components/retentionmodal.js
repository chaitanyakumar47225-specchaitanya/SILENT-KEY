import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { RETENTION_OPTIONS, formatRetentionLabel, DEFAULT_RETENTION_MS } from "../utils/retention.js?v=11.2.5.1";

export default function RetentionModal({ currentRetentionMs, onSave, onClose }) {
  const [selectedMs, setSelectedMs] = useState(currentRetentionMs || DEFAULT_RETENTION_MS);
  const [customValue, setCustomValue] = useState("");
  const [customUnit, setCustomUnit] = useState("seconds");
  const [isCustom, setIsCustom] = useState(() => !RETENTION_OPTIONS.some(opt => opt.value === currentRetentionMs));

  const handleSave = () => {
    let finalMs = selectedMs;
    if (isCustom) {
      const num = parseInt(customValue, 10);
      if (num && num > 0) {
        if (customUnit === "seconds") finalMs = num * 1000;
        else if (customUnit === "minutes") finalMs = num * 60 * 1000;
        else if (customUnit === "hours") finalMs = num * 60 * 60 * 1000;
        else if (customUnit === "days") finalMs = num * 24 * 60 * 60 * 1000;
      }
    }
    if (onSave) onSave(finalMs);
    if (onClose) onClose();
  };

  return _jsx("div", {
    className: "modal-overlay",
    onClick: onClose,
    children: _jsxs("div", {
      className: "modal-card",
      onClick: (e) => e.stopPropagation(),
      style: { maxWidth: "480px" },
      children: [
        _jsxs("div", {
          className: "modal-header",
          children: [
            _jsx("h3", { children: "⏱️ Disappearing Messages Timer" }),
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
              style: { fontSize: "0.85rem", color: "#94a3b8", margin: 0, lineHeight: 1.5 },
              children: "Messages will disappear after being read/seen by the recipient. The retention timer strictly begins at seenAt/readAt, NOT at send time."
            }),
            _jsxs("div", {
              style: { display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" },
              children: [
                ...RETENTION_OPTIONS.map((opt) => (
                  _jsxs("label", {
                    key: opt.value,
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      background: (!isCustom && selectedMs === opt.value) ? "rgba(37,99,235,0.15)" : "#14171d",
                      border: `1px solid ${(!isCustom && selectedMs === opt.value) ? "#059669" : "rgba(255,255,255,0.08)"}`,
                      cursor: "pointer"
                    },
                    children: [
                      _jsx("span", { style: { fontWeight: 500, color: "#f8fafc", fontSize: "0.9rem" }, children: opt.label }),
                      _jsx("input", {
                        type: "radio",
                        name: "retention_timer",
                        checked: !isCustom && selectedMs === opt.value,
                        onChange: () => {
                          setSelectedMs(opt.value);
                          setIsCustom(false);
                        }
                      })
                    ]
                  })
                )),
                _jsxs("label", {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    background: isCustom ? "rgba(37,99,235,0.15)" : "#14171d",
                    border: `1px solid ${isCustom ? "#059669" : "rgba(255,255,255,0.08)"}`,
                    cursor: "pointer"
                  },
                  children: [
                    _jsxs("div", {
                      style: { display: "flex", alignItems: "center", justifyContent: "space-between" },
                      children: [
                        _jsx("span", { style: { fontWeight: 500, color: "#f8fafc", fontSize: "0.9rem" }, children: "Custom duration" }),
                        _jsx("input", {
                          type: "radio",
                          name: "retention_timer",
                          checked: isCustom,
                          onChange: () => setIsCustom(true)
                        })
                      ]
                    }),
                    isCustom && _jsxs("div", {
                      style: { display: "flex", gap: "8px", marginTop: "4px" },
                      children: [
                        _jsx("input", {
                          type: "number",
                          min: "1",
                          placeholder: "e.g. 10",
                          value: customValue,
                          onChange: (e) => setCustomValue(e.target.value),
                          style: {
                            flex: 1,
                            padding: "8px 10px",
                            background: "#0b0e14",
                            border: "1px solid var(--border)",
                            borderRadius: "6px",
                            color: "var(--text)"
                          }
                        }),
                        _jsxs("select", {
                          value: customUnit,
                          onChange: (e) => setCustomUnit(e.target.value),
                          style: {
                            padding: "8px 10px",
                            background: "#0b0e14",
                            border: "1px solid var(--border)",
                            borderRadius: "6px",
                            color: "var(--text)"
                          },
                          children: [
                            _jsx("option", { value: "seconds", children: "Seconds" }),
                            _jsx("option", { value: "minutes", children: "Minutes" }),
                            _jsx("option", { value: "hours", children: "Hours" }),
                            _jsx("option", { value: "days", children: "Days" })
                          ]
                        })
                      ]
                    })
                  ]
                })
              ]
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
              children: "Apply Timer"
            })
          ]
        })
      ]
    })
  });
}
