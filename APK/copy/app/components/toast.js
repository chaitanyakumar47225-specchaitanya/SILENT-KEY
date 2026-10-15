import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect } from "react";
/**
 * Toast
 * Props:
 *   message  – string
 *   type     – "info" | "success" | "error" | "warning"
 *   onClose  – () => void   (called after 3 s or on click)
 */
export default function Toast({ message, type = "info", onClose }) {
    useEffect(() => {
        const timer = setTimeout(onClose, 3000);
        return () => clearTimeout(timer);
    }, [onClose]);
    return (_jsx("div", { className: `toast ${type}`, onClick: onClose, role: "alert", children: message }));
}
