import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { POPULAR_REACTIONS, EMOJI_CATEGORIES } from "../utils/emojis.js";

const EDGE_GAP = 8;
const ANCHOR_GAP = 8;

export default function MessageMenu({ isMine, canEdit, canUnsend, anchorRect, onReply, onEdit, onUnsend, onDeleteForMe, onReact, onReport, onClose, }) {
    const menuRef = useRef(null);
    const [position, setPosition] = useState({ top: EDGE_GAP, left: EDGE_GAP, visible: false });
    const [showFullPicker, setShowFullPicker] = useState(false);
    const [activeTab, setActiveTab] = useState("smileys");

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
    }, [anchorRect, isMine, canEdit, canUnsend, showFullPicker]);

    const fire = (fn) => {
        fn?.();
        onClose();
    };

    if (typeof document === "undefined" || !anchorRect)
        return null;

    const currentTabEmojis = EMOJI_CATEGORIES.find(c => c.id === activeTab)?.emojis || EMOJI_CATEGORIES[0].emojis;

    return createPortal(_jsxs(_Fragment, { children: [
        _jsx("div", { className: "msg-menu-scrim", onClick: onClose, "aria-hidden": "true" }),
        _jsxs("div", {
            ref: menuRef,
            className: "msg-ctx-menu msg-ctx-menu-fixed",
            style: {
                top: position.top,
                left: position.left,
                visibility: position.visible ? "visible" : "hidden",
                maxWidth: showFullPicker ? "340px" : "300px"
            },
            role: "menu",
            "aria-label": "Message actions",
            onClick: (e) => e.stopPropagation(),
            children: [
                _jsxs("div", {
                    className: "msg-reaction-row-container",
                    children: [
                        _jsxs("div", {
                            className: "msg-reaction-row",
                            "aria-label": "Quick message reactions",
                            children: [
                                POPULAR_REACTIONS.slice(0, 10).map((emoji) => (
                                    _jsx("button", {
                                        type: "button",
                                        className: "msg-reaction-btn",
                                        onClick: () => fire(() => onReact?.(emoji)),
                                        title: `React ${emoji}`,
                                        "aria-label": `React ${emoji}`,
                                        children: emoji
                                    }, emoji)
                                )),
                                _jsx("button", {
                                    type: "button",
                                    className: `msg-reaction-btn msg-reaction-more ${showFullPicker ? 'active' : ''}`,
                                    onClick: () => setShowFullPicker(!showFullPicker),
                                    title: "More reactions…",
                                    "aria-label": "Choose any emoji to react",
                                    children: "➕"
                                })
                            ]
                        }),
                        showFullPicker && _jsxs("div", {
                            className: "msg-reaction-full-picker",
                            children: [
                                _jsx("div", {
                                    className: "msg-reaction-tabs",
                                    children: EMOJI_CATEGORIES.map(c => (
                                        _jsx("button", {
                                            type: "button",
                                            key: c.id,
                                            className: `msg-reaction-tab ${activeTab === c.id ? 'active' : ''}`,
                                            onClick: () => setActiveTab(c.id),
                                            title: c.name,
                                            children: c.icon
                                        })
                                    ))
                                }),
                                _jsx("div", {
                                    className: "msg-reaction-grid",
                                    children: currentTabEmojis.map((e, idx) => (
                                        _jsx("button", {
                                            type: "button",
                                            key: `${e}-${idx}`,
                                            className: "msg-reaction-item",
                                            onClick: () => fire(() => onReact?.(e)),
                                            children: e
                                        })
                                    ))
                                })
                            ]
                        })
                    ]
                }),
                _jsx("button", { className: "msg-ctx-item", onClick: () => fire(onReply), role: "menuitem", children: "↩️ Reply" }),
                isMine && canEdit && (_jsx("button", { className: "msg-ctx-item", onClick: () => fire(onEdit), role: "menuitem", children: "✏️ Edit" })),
                isMine && canUnsend && (_jsx("button", { className: "msg-ctx-item ctx-danger", onClick: () => fire(onUnsend), role: "menuitem", children: "↩️ Unsend" })),
                _jsx("button", { className: "msg-ctx-item", onClick: () => fire(onDeleteForMe), role: "menuitem", children: "🙈 Delete for me" }),
                !isMine && (_jsx("button", { className: "msg-ctx-item ctx-danger", onClick: () => fire(onReport), role: "menuitem", children: "🚩 Report" }))
            ]
        })
    ] }), document.body);
}
