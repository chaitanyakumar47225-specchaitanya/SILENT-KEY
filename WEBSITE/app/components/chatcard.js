import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Avatar from "./avatar.js";
import UnreadBadge from "./unreadbadge.js";
import { toMillis } from "../utils/time.js";
import { getCustomNickname } from "../utils/customnicknames.js";
/**
 * ChatCard
 * Props:
 *   chat      – { conversationId, photoURL, nickname, skid, online,
 *                 lastMessage, lastMessageAt, unreadCount }
 *   onClick   – () => void   (open the conversation)
 *   onDelete  – () => void   (clear my history but keep the chat — optional)
 */
export default function ChatCard({ chat, onClick, onDelete }) {
    const hasUnread = chat.unreadCount > 0;
    const blockedBy = Array.isArray(chat.blockedBy) ? chat.blockedBy : [];
    const blocked = blockedBy.length > 0;
    const customAlias = chat.type !== "group" ? (getCustomNickname(chat.skid) || getCustomNickname(chat.otherUid)) : "";
    const displayName = customAlias || chat.nickname;
    const handleDelete = (e) => {
        e.stopPropagation(); // don't open the chat when tapping delete
        onDelete?.();
    };
    return (_jsxs("div", { className: `chat-card ${hasUnread ? "unread" : ""} ${blocked ? "blocked" : ""}`, onClick: onClick, children: [_jsxs("div", { className: "chat-card-left", children: [_jsx(Avatar, { photoURL: chat.photoURL, nickname: chat.type === "group" ? "👥" : chat.nickname, size: 52, online: chat.type === "group" ? false : chat.online }), _jsxs("div", { className: "chat-card-info", children: [_jsx("div", { className: "chat-card-name", children: chat.type === "group" ? `👥 ${chat.nickname}` : displayName }), _jsx("div", { className: "chat-card-skid", children: chat.skid }), _jsx("div", { className: "chat-card-preview", children: blocked ? "Blocked chat" : (chat.lastMessage || "No messages yet") })] })] }), _jsxs("div", { className: "chat-card-right", children: [_jsx(UnreadBadge, { count: chat.unreadCount }), toMillis(chat.lastMessageAt) > 0 && (_jsx("div", { className: "chat-card-time", children: new Date(toMillis(chat.lastMessageAt)).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                        }) })), onDelete && (_jsx("button", { className: "chat-delete-btn", onClick: handleDelete, title: "Clear chat history for you", "aria-label": `Clear ${chat.nickname || "chat"} history`, children: "\uD83E\uDDF9 Clear" }))] })] }));
}
