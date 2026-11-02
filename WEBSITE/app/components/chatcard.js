import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import Avatar from "./avatar.js?v=14.9.788";
import UnreadBadge from "./unreadbadge.js?v=14.9.788";
import { toMillis } from "../utils/time.js?v=14.9.788";

export function formatCleanPreviewText(raw) {
    if (!raw || typeof raw !== "string") return "";
    let text = raw.trim();
    if (text.startsWith("📞CALL1:")) {
        try {
            const c = JSON.parse(text.slice("📞CALL1:".length));
            const isVid = c.callMedium === "video";
            return `${isVid ? "📹 Video Call" : "📞 Voice Call"} (${c.callerName || "User"}) • ${c.durationFormatted || "00m 00s"}`;
        } catch {
            return "📞 Voice Call Log";
        }
    }
    if (text.startsWith("🔥BURN1:")) {
        return "🔥 1-Time self-destructing message";
    }
    if (text.startsWith("📍LOC1:")) {
        try {
            const loc = JSON.parse(text.slice("📍LOC1:".length));
            return `📍 Location: ${loc.label || (loc.lat && loc.lng ? `${loc.lat}, ${loc.lng}` : "Shared Map")}`;
        } catch {
            return "📍 Shared location";
        }
    }
    if (text.startsWith("📊POLL1:")) {
        try {
            const poll = JSON.parse(text.slice("📊POLL1:".length));
            return `📊 Poll: ${poll.q || "Tap to vote"}`;
        } catch {
            return "📊 Encrypted poll";
        }
    }
    if (text.startsWith("📊VOTE1:")) {
        return "📊 Voted in poll";
    }
    if (text.startsWith("⚙️GCFG1:")) {
        return "🛡️ Group rules updated";
    }
    if (text.startsWith("🎤VOICE1:") || text.startsWith("[SK_MEDIA:audio:")) {
        return "🎤 Voice message";
    }
    if (text.startsWith("[SK_MEDIA:image:")) return "📷 Photo";
    if (text.startsWith("[SK_MEDIA:video:")) return "🎬 Video";
    if (text.startsWith("[SK_MEDIA:sticker:")) return "🎭 Sticker";
    return text;
}

function formatWhatsAppListTime(ms) {
    if (!ms || ms <= 0) return "";
    const d = new Date(ms);
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate();
    if (sameDay) {
        return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ChatCard({ chat, isFavourite, onToggleFavourite, onClick, onDelete }) {
    const hasUnread = chat.unreadCount > 0;
    const blockedBy = Array.isArray(chat.blockedBy) ? chat.blockedBy : [];
    const blocked = blockedBy.length > 0;
    const previewStr = blocked ? "Blocked chat" : (formatCleanPreviewText(chat.lastMessage) || "No messages yet");
    const lastMs = toMillis(chat.lastMessageAt);

    return _jsxs("div", {
        className: `chat-card wa-chat-row ${hasUnread ? "unread" : ""} ${blocked ? "blocked" : ""}`,
        onClick: onClick,
        children: [
            _jsxs("div", {
                className: "chat-card-left",
                children: [
                    _jsx(Avatar, {
                        photoURL: chat.photoURL,
                        nickname: chat.type === "group" ? "👥" : chat.nickname,
                        size: 48,
                        online: chat.type === "group" ? false : chat.online
                    }),
                    _jsxs("div", {
                        className: "chat-card-info",
                        children: [
                            _jsxs("div", {
                                className: "wa-chat-row-top",
                                children: [
                                    _jsxs("div", {
                                        className: "chat-card-name",
                                        children: [
                                            chat.type === "group" ? `👥 ${chat.nickname}` : chat.nickname,
                                            _jsx("span", { className: "wa-skid-inline", children: chat.skid })
                                        ]
                                    }),
                                    lastMs > 0 && _jsx("div", {
                                        className: `chat-card-time ${hasUnread ? "unread-time" : ""}`,
                                        children: formatWhatsAppListTime(lastMs)
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                className: "wa-chat-row-bottom",
                                children: [
                                    _jsxs("div", {
                                        className: "chat-card-preview",
                                        children: [
                                            chat.lastMessage && !hasUnread && _jsx("span", { className: "wa-read-ticks", children: "✓✓ " }),
                                            previewStr
                                        ]
                                    }),
                                    _jsxs("div", {
                                        className: "wa-chat-row-actions",
                                        children: [
                                            _jsx(UnreadBadge, { count: chat.unreadCount }),
                                            onToggleFavourite && _jsx("button", {
                                                type: "button",
                                                className: `wa-row-icon-btn ${isFavourite ? "fav-active" : ""}`,
                                                onClick: (e) => { e.stopPropagation(); onToggleFavourite(chat.conversationId); },
                                                title: isFavourite ? "Remove from Favourites" : "Add to Favourites",
                                                children: isFavourite ? "★" : "☆"
                                            }),
                                            onDelete && _jsx("button", {
                                                type: "button",
                                                className: "wa-row-icon-btn danger-hover",
                                                onClick: (e) => { e.stopPropagation(); onDelete(); },
                                                title: "Clear chat history",
                                                children: "🗑"
                                            })
                                        ]
                                    })
                                ]
                            })
                        ]
                    })
                ]
            })
        ]
    });
}
