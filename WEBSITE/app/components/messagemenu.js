import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢"];
const EDGE_GAP = 8;
const ANCHOR_GAP = 8;
export default function MessageMenu({ isMine, canEdit, canUnsend, isPinned, anchorRect, onShowMore, onReply, onPin, onForward, onCopy, onEdit, onUnsend, onDeleteForMe, onReact, onReport, onClose, }) {
    const menuRef = useRef(null);
    const [position, setPosition] = useState({ top: EDGE_GAP, left: EDGE_GAP, visible: false });
    useLayoutEffect(() => {
        const menu = menuRef.current;
        if (!menu || !anchorRect)
            return undefined;
        const placeMenu = () => {
            const bounds = menu.getBoundingClientRect();
            const viewportWidth = window.innerWidth;
            const viewportHeight = window.innerHeight;
            const spaceAbove = anchorRect.top - ANCHOR_GAP - EDGE_GAP;
            const spaceBelow = viewportHeight - anchorRect.bottom - ANCHOR_GAP - EDGE_GAP;
            let top;
            if (spaceAbove >= bounds.height || spaceAbove >= spaceBelow) {
                top = anchorRect.top - bounds.height - ANCHOR_GAP;
            }
            else {
                top = anchorRect.bottom + ANCHOR_GAP;
            }
            top = Math.max(EDGE_GAP, Math.min(top, viewportHeight - bounds.height - EDGE_GAP));
            let left = isMine ? anchorRect.right - bounds.width : anchorRect.left;
            left = Math.max(EDGE_GAP, Math.min(left, viewportWidth - bounds.width - EDGE_GAP));
            setPosition({ top, left, visible: true });
        };
        placeMenu();
        window.addEventListener("resize", placeMenu);
        return () => window.removeEventListener("resize", placeMenu);
    }, [anchorRect, isMine, canEdit, canUnsend]);
    const fire = (fn) => {
        fn?.();
        onClose();
    };
    if (typeof document === "undefined" || !anchorRect)
        return null;
    return createPortal(_jsxs(_Fragment, { children: [_jsx("div", { className: "msg-menu-scrim", onClick: onClose, "aria-hidden": "true" }), _jsxs("div", { ref: menuRef, className: "msg-ctx-menu msg-ctx-menu-fixed", style: {
                    top: position.top,
                    left: position.left,
                    visibility: position.visible ? "visible" : "hidden",
                }, role: "menu", "aria-label": "Message actions", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "msg-reaction-row", "aria-label": "Message reactions", children: QUICK_REACTIONS.map((emoji) => (_jsx("button", { className: "msg-reaction-btn", onClick: () => fire(() => onReact?.(emoji)), title: `React ${emoji}`, "aria-label": `React ${emoji}`, children: emoji }, emoji))) }), onShowMore && (_jsx("button", { className: "msg-ctx-item", onClick: () => fire(onShowMore), role: "menuitem", style: { color: "var(--primary)", fontWeight: 700 }, children: "\u2139\uFE0F Show More (Sent / Seen Info)" })), _jsx("button", { className: "msg-ctx-item", onClick: () => fire(onReply), role: "menuitem", children: "\u21A9\uFE0F Reply" }), onPin && (_jsx("button", { className: "msg-ctx-item", onClick: () => fire(onPin), role: "menuitem", children: isPinned ? "\uD83D\uDCCC Unpin Message" : "\uD83D\uDCCC Pin Message" })), onForward && (_jsx("button", { className: "msg-ctx-item", onClick: () => fire(onForward), role: "menuitem", children: "\u21AA\uFE0F Forward" })), onCopy && (_jsx("button", { className: "msg-ctx-item", onClick: () => fire(onCopy), role: "menuitem", children: "\uD83D\uDCCB Copy Text" })), isMine && canEdit && (_jsx("button", { className: "msg-ctx-item", onClick: () => fire(onEdit), role: "menuitem", children: "\u270F\uFE0F Edit" })), canUnsend && (_jsx("button", { className: "msg-ctx-item ctx-danger", onClick: () => fire(onUnsend), role: "menuitem", children: isMine ? "\u21A9\uFE0F Unsend" : "\uD83D\uDEE1\uFE0F Remove Message (Admin)" })), _jsx("button", { className: "msg-ctx-item", onClick: () => fire(onDeleteForMe), role: "menuitem", children: "\uD83D\uDE48 Delete for me" }), !isMine && (_jsx("button", { className: "msg-ctx-item ctx-danger", onClick: () => fire(onReport), role: "menuitem", children: "\uD83D\uDEA9 Report" }))] })] }), document.body);
}
