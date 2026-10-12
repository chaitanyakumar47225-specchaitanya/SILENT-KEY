import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * ConfirmModal
 * Props:
 *   title       – string
 *   body        – string | node
 *   confirmText – string (default "Confirm")
 *   cancelText  – string (default "Cancel")
 *   danger      – boolean (red confirm button)
 *   onConfirm   – () => void
 *   onCancel    – () => void
 */
export default function ConfirmModal({ title, body, confirmText = "Confirm", cancelText = "Cancel", danger = false, onConfirm, onCancel, }) {
    return (_jsx("div", { className: "modal-overlay", onClick: onCancel, children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: title }), _jsx("div", { className: "modal-body", children: body }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", onClick: onCancel, children: cancelText }), _jsx("button", { className: danger ? "danger" : "", onClick: onConfirm, children: confirmText })] })] }) }));
}
