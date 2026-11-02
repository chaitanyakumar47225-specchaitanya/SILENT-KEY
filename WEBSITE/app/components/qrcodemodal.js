import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { generateQrSvg } from "../utils/qrcode.js?v=14.9.788";

export default function QrCodeModal({ skid, nickname, onClose }) {
  const [copied, setCopied] = useState(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://silent-key.in';
  const shareUrl = `${origin}/chat/${encodeURIComponent(skid || '')}`;
  const qrSvg = generateQrSvg(shareUrl, { size: 210, darkColor: '#f8fafc', lightColor: '#14171d' });

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(skid || '');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
            _jsx("h3", { children: "Share Your SK-ID" }),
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
          style: { display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "16px 0" },
          children: [
            _jsx("div", {
              dangerouslySetInnerHTML: { __html: qrSvg },
              style: { padding: "8px", background: "#14171d", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.1)" }
            }),
            _jsxs("div", {
              style: { textAlign: "center" },
              children: [
                _jsx("div", { style: { fontWeight: 600, fontSize: "1.1rem", color: "#f8fafc" }, children: nickname || "Anonymous User" }),
                _jsx("div", { style: { fontFamily: "monospace", color: "#34d399", marginTop: "6px", fontSize: "1rem", letterSpacing: "0.05em" }, children: skid || "" })
              ]
            }),
            _jsx("p", {
              style: { fontSize: "0.82rem", color: "#94a3b8", textAlign: "center", margin: 0, maxWidth: "280px" },
              children: "Others can scan this QR code or enter your SK-ID to initiate an end-to-end encrypted chat with you."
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
              children: "Close"
            }),
            _jsx("button", {
              type: "button",
              className: "primary",
              onClick: handleCopy,
              children: copied ? "Copied SK-ID!" : "Copy SK-ID"
            })
          ]
        })
      ]
    })
  });
}
