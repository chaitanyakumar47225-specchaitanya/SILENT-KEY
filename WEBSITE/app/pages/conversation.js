import { useVoiceCall, VoiceCallBanner, parseCallLogMessage } from "../utils/voicecall.js?v=14.11.20";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { addDoc, collection, onSnapshot, query, where, serverTimestamp, doc, setDoc, deleteDoc, updateDoc, getDoc, arrayUnion, arrayRemove, increment, Timestamp, writeBatch, deleteField, } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../firebase.js?v=14.11.20";
import withTimeout from "../utils/withtimeout.js?v=14.11.20";
import { showMessageNotification } from "../utils/notifications.js?v=14.11.20";
import Avatar from "../components/avatar.js?v=14.11.20";
import Toast from "../components/toast.js?v=14.11.20";
import ConfirmModal from "../components/confirmmodal.js?v=14.11.20";
import { fetchAdsForPlacement } from "../utils/campaigns.js?v=14.11.20";
import MessageMenu from "../components/messagemenu.js?v=14.11.20";
import ReportModal from "../components/reportmodal.js?v=14.11.20";
import { normalizeSkId, isValidSkId } from "../utils/skid.js?v=14.11.20";
import { formatMessageDateTime, toMillis } from "../utils/time.js?v=14.11.20";
import { compressAvatar } from "../utils/avatarimage.js?v=14.11.20";
import EmojiPicker from "../components/emojipicker.js?v=14.11.20";
import ChatWallpaperModal, { getChatWallpaperConfig } from "../components/chatwallpapermodal.js?v=14.11.20";
import CustomNicknameModal from "../components/customnicknamemodal.js?v=14.11.20";
import { getEffectiveNickname } from "../utils/customnicknames.js?v=14.11.20";
import { uploadChatMedia, formatMediaMessage, parseMediaMessage, saveStickerToTray, isJumboEmojiMessage, evaluateChatMediaQuota, getPhotoVideoByteSize, deleteRemoteMediaIfNeeded, MAX_CHAT_MEDIA_BYTES } from "../utils/media.js?v=14.11.20";
import { playMessageChime } from "../utils/sound.js?v=14.11.20";
import { ensureUserCryptoKey, encryptChatPayload, decryptChatPayload, getKeyFingerprint, getOrGenerateKeyPair, isEncryptedEnvelope } from "../utils/crypto.js?v=14.11.20";

const ACTIVE_WINDOW_MS = 12 * 60 * 1000;
const MESSAGE_RETENTION_DAYS = 7;
const MESSAGE_RETENTION_MS = MESSAGE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const TYPING_WRITE_INTERVAL_MS = 3000;
const TYPING_IDLE_CLEAR_MS = 2500;
const ALLOWED_REACTIONS = new Set(["👍", "❤️", "😂", "😮", "😢"]);
const toMs = toMillis;
const isActiveNow = (profile) => Date.now() - toMs(profile?.lastSeen) < ACTIVE_WINDOW_MS;
const getMessageExpiry = () => null; // v14.11.20: Messages never expire by time
const isExpiredMessage = () => false; // v14.11.20: Text messages never expire
function sortMessagesAsc(arr) {
    return [...arr].sort((a, b) => {
        const aTime = toMs(a.createdAt) || 0;
        const bTime = toMs(b.createdAt) || 0;
        if (aTime !== bTime)
            return aTime - bTime;
        return a.id.localeCompare(b.id);
    });
}
function uniqueMessages(messages) {
    if (!Array.isArray(messages)) return [];
    const map = new Map();
    messages.forEach((m) => {
        if (m && m.id) map.set(m.id, m);
    });
    return sortMessagesAsc([...map.values()]);
}
function ConversationAdStrip() {
    const [ad, setAd] = useState(null);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("silentkey_convo_ad_dismissed")) {
                    return;
                }
                const ads = await fetchAdsForPlacement("conversation_strip");
                if (mounted && ads && ads.length > 0) {
                    setAd(ads[Math.floor(Math.random() * ads.length)]);
                }
            } catch (err) {
                console.warn("Could not load conversation ad strip:", err);
            }
        };
        load();
        return () => { mounted = false; };
    }, []);

    const dismiss = () => {
        setDismissed(true);
        if (typeof sessionStorage !== "undefined") {
            sessionStorage.setItem("silentkey_convo_ad_dismissed", "true");
        }
    };

    if (dismissed || !ad) return null;

    return (
        _jsxs("div", {
            className: "conv-ad-strip",
            style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "5px 14px",
                background: "rgba(15, 23, 42, 0.8)",
                borderBottom: "1px solid rgba(52, 211, 153, 0.2)",
                fontSize: "11px",
                zIndex: 2,
                position: "relative"
            },
            children: [
                _jsxs("div", {
                    style: { display: "flex", alignItems: "center", gap: "6px", overflow: "hidden", whiteSpace: "nowrap" },
                    children: [
                        _jsx("span", {
                            style: {
                                background: "rgba(16, 185, 129, 0.2)",
                                color: "#34d399",
                                fontWeight: 700,
                                padding: "1px 5px",
                                borderRadius: "3px",
                                textTransform: "uppercase",
                                fontSize: "9px"
                            },
                            children: "Sponsored"
                        }),
                        _jsx("strong", { style: { color: "#e2e8f0" }, children: ad.advertiser }),
                        _jsxs("span", { style: { color: "#94a3b8" }, children: ["• ", ad.title] })
                    ]
                }),
                _jsxs("div", {
                    style: { display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 },
                    children: [
                        _jsx("a", {
                            href: ad.destinationUrl,
                            target: "_blank",
                            rel: "noopener noreferrer sponsored",
                            style: { color: "#34d399", fontWeight: 700, textDecoration: "none" },
                            children: "Visit Sponsor ↗"
                        }),
                        _jsx("button", {
                            type: "button",
                            onClick: dismiss,
                            style: { background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: "12px", padding: 0, lineHeight: 1 },
                            title: "Dismiss ad for this session",
                            children: "✕"
                        })
                    ]
                })
            ]
        })
    );
}


function formatHumanReplyPreview(raw) {
    if (!raw || typeof raw !== "string") return "Message unavailable";
    const t = raw.trim();
    if (t.startsWith("📞CALL1:")) {
        const parsedCall = parseCallLogMessage(t);
        if (parsedCall) {
            return `📞 Voice Call by ${parsedCall.callerName} • Duration: ${parsedCall.durationFormatted} (Arrived: ${parsedCall.arrivedAtFormatted} | Ended: ${parsedCall.endedAtFormatted})`;
        }
        return "📞 Voice Call Log";
    }
    if (t.startsWith("🔥BURN1:")) return "🔥 1-Time self-destructing message";
    if (t.startsWith("📍LOC1:")) {
        try {
            const loc = JSON.parse(t.slice("📍LOC1:".length));
            return `📍 Location: ${loc.label || (loc.lat && loc.lng ? `${loc.lat}, ${loc.lng}` : "Shared Map")}`;
        } catch {
            return "📍 Shared location";
        }
    }
    if (t.startsWith("📊POLL1:")) {
        try {
            const poll = JSON.parse(t.slice("📊POLL1:".length));
            return `📊 Poll: ${poll.q || "Tap to vote"}`;
        } catch {
            return "📊 Encrypted poll";
        }
    }
    if (t.startsWith("🎤VOICE1:")) {
        try {
            const v = JSON.parse(t.slice("🎤VOICE1:".length));
            const s = Number(v.dur || 0);
            return `🎤 Voice message (${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")})`;
        } catch {
            return "🎤 Voice message";
        }
    }
    if (t.startsWith("[SK_MEDIA:audio:")) return "🎤 Voice message";
    if (t.startsWith("[SK_MEDIA:image:")) return "📷 Photo";
    if (t.startsWith("[SK_MEDIA:video")) return "🎬 Video";
    if (t.startsWith("[SK_MEDIA:sticker:")) return "🎭 Sticker";
    return t;
}

function formatShortBubbleTime(ts) {
    const ms = toMs(ts);
    if (!ms) return "";
    return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatDateDividerLabel(ts) {
    const ms = toMs(ts);
    if (!ms) return "";
    const d = new Date(ms);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayStart - targetStart) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}


function ChatVideoPlayer({ src, muted = false }) {
    const [videoError, setVideoError] = useState(false);
    if (videoError) {
        return _jsxs("div", {
            style: {
                padding: "12px 14px",
                borderRadius: "10px",
                background: "rgba(0,0,0,0.35)",
                border: "1px solid rgba(255,255,255,0.14)",
                maxWidth: "260px",
                fontSize: "12.5px",
                color: "rgba(255,255,255,0.85)"
            },
            onClick: (ev) => ev.stopPropagation(),
            children: [
                _jsx("div", { style: { fontWeight: 700, marginBottom: "4px" }, children: "🎬 Video Unavailable" }),
                _jsx("div", { style: { fontSize: "11.5px", opacity: 0.8 }, children: "This older video expired under the previous 24-hour media timer." })
            ]
        });
    }
    return _jsxs("div", {
        style: { display: "flex", flexDirection: "column", gap: "4px" },
        onClick: (ev) => ev.stopPropagation(),
        children: [
            _jsx("video", {
                controls: true,
                playsInline: true,
                preload: "metadata",
                muted: muted,
                src: src,
                onError: () => setVideoError(true),
                style: { maxWidth: "min(260px, 70vw)", maxHeight: "260px", borderRadius: "10px", background: "#000" }
            }),
            _jsx("a", {
                href: src,
                download: `silentkey_video_${Date.now()}.mp4`,
                target: "_blank",
                rel: "noopener noreferrer",
                style: { fontSize: "11px", color: "inherit", opacity: 0.85, textDecoration: "underline", alignSelf: "flex-end" },
                children: "⬇ Open / Download Video"
            })
        ]
    });
}

function VoiceNotePlayer({ src, initialDuration = 0, peaks = [] }) {
    const audioRef = useRef(null);
    const [playing, setPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(initialDuration > 0 ? initialDuration : 0);
    const [speed, setSpeed] = useState(1);

    useEffect(() => {
        setPlaying(false);
        setCurrentTime(0);
        setDuration(initialDuration > 0 ? initialDuration : 0);
    }, [src, initialDuration]);

    const togglePlay = (e) => {
        e.stopPropagation();
        const el = audioRef.current;
        if (!el) return;
        if (playing) {
            el.pause();
            setPlaying(false);
        } else {
            el.playbackRate = speed;
            el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        }
    };

    const cycleSpeed = (e) => {
        e.stopPropagation();
        const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
        setSpeed(next);
        if (audioRef.current) {
            audioRef.current.playbackRate = next;
        }
    };

    const fmtSec = (sec) => {
        const s = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };

    const effDur = duration > 0 ? duration : (initialDuration > 0 ? initialDuration : 1);
    const pct = Math.min(100, Math.max(0, (currentTime / effDur) * 100));

    // Generate or normalize 32 waveform amplitude bars
    const barPeaks = useMemo(() => {
        if (Array.isArray(peaks) && peaks.length >= 8) {
            if (peaks.length === 32) return peaks;
            const res = [];
            for (let i = 0; i < 32; i++) {
                const idx = Math.min(peaks.length - 1, Math.floor((i / 32) * peaks.length));
                res.push(Math.max(0.12, Math.min(1, Number(peaks[idx]) || 0.2)));
            }
            return res;
        }
        // Fallback aesthetic natural speech waveform pattern
        const fallback = [];
        for (let i = 0; i < 32; i++) {
            const angle = (i / 32) * Math.PI * 3.5;
            const amp = Math.abs(Math.sin(angle) * Math.cos(angle * 0.7));
            fallback.push(Math.max(0.18, Math.min(0.96, amp * 0.82 + 0.18)));
        }
        return fallback;
    }, [peaks]);

    const seekToRatio = (ratio, e) => {
        e.stopPropagation();
        const el = audioRef.current;
        if (!el) return;
        const targetTime = Math.max(0, Math.min(effDur, ratio * effDur));
        el.currentTime = targetTime;
        setCurrentTime(targetTime);
    };

    const handleWaveformClick = (e) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0) return;
        const clickX = e.clientX - rect.left;
        const ratio = Math.max(0, Math.min(1, clickX / rect.width));
        seekToRatio(ratio, e);
    };

    return _jsxs("div", {
        className: "wa-voice-player",
        onClick: (e) => e.stopPropagation(),
        style: {
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "8px 12px",
            borderRadius: "14px",
            background: "rgba(15, 23, 42, 0.65)",
            border: "1px solid rgba(52, 211, 153, 0.28)",
            maxWidth: "320px",
            userSelect: "none"
        },
        children: [
            _jsx("audio", {
                ref: audioRef,
                src: src,
                preload: "metadata",
                onLoadedMetadata: (e) => {
                    const d = e.currentTarget.duration;
                    if (Number.isFinite(d) && d > 0 && d < 3600 && !initialDuration) {
                        setDuration(Math.round(d));
                    }
                },
                onTimeUpdate: (e) => {
                    setCurrentTime(e.currentTarget.currentTime || 0);
                },
                onEnded: () => {
                    setPlaying(false);
                    setCurrentTime(0);
                }
            }),
            _jsx("button", {
                type: "button",
                className: "wa-voice-play-btn",
                onClick: togglePlay,
                style: {
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    background: "#10b981",
                    color: "#05130e",
                    border: "none",
                    fontWeight: 800,
                    fontSize: "14px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                },
                children: playing ? "⏸" : "▶"
            }),
            _jsxs("div", {
                className: "wa-voice-track-col",
                style: { flex: 1, display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 },
                children: [
                    _jsx("div", {
                        className: "wa-voice-waveform-interactive",
                        onClick: handleWaveformClick,
                        title: "Click to scrub audio",
                        style: {
                            display: "flex",
                            alignItems: "center",
                            gap: "2.5px",
                            height: "28px",
                            cursor: "pointer",
                            padding: "2px 0"
                        },
                        children: barPeaks.map((peak, idx) => {
                            const barRatio = (idx + 0.5) / 32;
                            const isPlayed = barRatio * 100 <= pct;
                            const barHeight = Math.max(4, Math.round(peak * 24));
                            return _jsx("div", {
                                style: {
                                    flex: 1,
                                    height: `${barHeight}px`,
                                    borderRadius: "999px",
                                    background: isPlayed ? "#34d399" : "#475569",
                                    transition: "background 0.12s linear"
                                }
                            }, idx);
                        })
                    }),
                    _jsxs("div", {
                        className: "wa-voice-meta-row",
                        style: { display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#94a3b8" },
                        children: [
                            _jsx("span", { children: playing ? fmtSec(currentTime) : fmtSec(effDur) }),
                            _jsx("span", { children: "🎤 Voice Note" })
                        ]
                    })
                ]
            }),
            _jsxs("button", {
                type: "button",
                className: "wa-voice-speed-pill",
                onClick: cycleSpeed,
                title: "Playback speed (1x / 1.5x / 2x)",
                style: {
                    padding: "3px 7px",
                    borderRadius: "6px",
                    border: "1px solid rgba(52, 211, 153, 0.4)",
                    background: "rgba(16, 185, 129, 0.16)",
                    color: "#34d399",
                    fontWeight: 800,
                    fontSize: "11px",
                    cursor: "pointer",
                    flexShrink: 0
                },
                children: [speed, "x"]
            })
        ]
    });
}

export default function Conversation() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [currentUid, setCurrentUid] = useState(() => auth.currentUser?.uid || null);

    useEffect(() => {
        if (auth.currentUser?.uid) {
            setCurrentUid(auth.currentUser.uid);
        }
        const unsub = onAuthStateChanged(auth, (u) => {
            if (u?.uid) {
                setCurrentUid(u.uid);
            }
        });
        return unsub;
    }, []);

    const myUid = currentUid || auth.currentUser?.uid;
    const [text, setText] = useState("");
    const [messages, setMessages] = useState([]);
    const [typingUser, setTypingUser] = useState(false);
    const [otherUser, setOtherUser] = useState(null);
    const [memberProfiles, setMemberProfiles] = useState({});
    const [conversation, setConversation] = useState(null);
    const [myProfile, setMyProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);

    // Watchdog timer: loading spinner must NEVER be stuck for more than 4 seconds
    useEffect(() => {
        const watchdog = setTimeout(() => {
            setLoading(false);
        }, 4000);
        return () => clearTimeout(watchdog);
    }, [id]);

    useEffect(() => {
        const unsub = auth.onAuthStateChanged((u) => {
            if (u) {
                setLoadAttempt((n) => n + 1);
            }
        });
        return unsub;
    }, []);
    const [openMenuId, setOpenMenuId] = useState(null);
    const [menuAnchorRect, setMenuAnchorRect] = useState(null);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [pendingBlock, setPendingBlock] = useState(null);
    const [reportTarget, setReportTarget] = useState(null);
    const [submittingReport, setSubmittingReport] = useState(false);
    const [editTarget, setEditTarget] = useState(null);
    const [editText, setEditText] = useState("");
    const [savingEdit, setSavingEdit] = useState(false);
    const [replyTarget, setReplyTarget] = useState(null);
    const [highlightedMessageId, setHighlightedMessageId] = useState(null);
    const [sending, setSending] = useState(false);

    // Safety watchdog: sending state must NEVER stay true for more than 4 seconds
    useEffect(() => {
        if (!sending) return;
        const sendWatchdog = setTimeout(() => {
            setSending(false);
        }, 4000);
        return () => clearTimeout(sendWatchdog);
    }, [sending]);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [showWallpaperModal, setShowWallpaperModal] = useState(false);
    const [showE2eeModal, setShowE2eeModal] = useState(false);
    const [showChatInfoMenu, setShowChatInfoMenu] = useState(false);
    const [uploadingMedia, setUploadingMedia] = useState(false);
    const [recordingVoice, setRecordingVoice] = useState(false);
    const [zoomImageUrl, setZoomImageUrl] = useState("");
    const [burnMode, setBurnMode] = useState(false);
    const [revealedBurns, setRevealedBurns] = useState({});
    const [showSearchBar, setShowSearchBar] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [pinnedMessage, setPinnedMessage] = useState(null);
    const [showPollModal, setShowPollModal] = useState(false);
    const [pollQuestion, setPollQuestion] = useState("");
    const [pollOptions, setPollOptions] = useState(["", ""]);
    const [forwardModalMsg, setForwardModalMsg] = useState(null);
    const [forwardChats, setForwardChats] = useState([]);
    const [loadingForwardChats, setLoadingForwardChats] = useState(false);
    const [showToolsMenu, setShowToolsMenu] = useState(false);
    const [sharingLocation, setSharingLocation] = useState(false);
    const [showManualLocationModal, setShowManualLocationModal] = useState(false);
    const [manualLocationLabel, setManualLocationLabel] = useState("");
    const [groupDescDraft, setGroupDescDraft] = useState("");
    const [groupRulesSavedOnce, setGroupRulesSavedOnce] = useState(false);
    const [recordingSeconds, setRecordingSeconds] = useState(0);
    const voiceStartTimeRef = useRef(0);
    const voiceTimerIntervalRef = useRef(null);
    const voiceCancelledRef = useRef(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStageText, setUploadStageText] = useState("");
    const [mediaDraft, setMediaDraft] = useState(null); // { file, blob, dataUrl, mediaType, caption, rotation, filter, overlayText, videoMuted }
    const [showCameraModal, setShowCameraModal] = useState(false);
    const [cameraFacing, setCameraFacing] = useState("user");
    const cameraVideoRef = useRef(null);
    const cameraStreamRef = useRef(null);
    const [showCallModal, setShowCallModal] = useState(false);
    const [callTypeSelected, setCallTypeSelected] = useState(""); // "" | "voice" | "video"
    const [messageInfoTarget, setMessageInfoTarget] = useState(null);
    const [showOlderThan7Days, setShowOlderThan7Days] = useState(false);


    useEffect(() => {
        try {
            const raw = localStorage.getItem(`silentKeyPinned_${id}`);
            setPinnedMessage(raw ? JSON.parse(raw) : null);
        } catch {
            setPinnedMessage(null);
        }
        setShowSearchBar(false);
        setSearchQuery("");
        setBurnMode(false);
    }, [id]);
    const mediaInputRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const voiceChunksRef = useRef([]);
    const [e2eeInfo, setE2eeInfo] = useState({ myFp: "", peerFp: "", sampleCipher: "" });
    const [showNicknameModal, setShowNicknameModal] = useState(false);
    const [chatWallpaper, setChatWallpaper] = useState(null);
    const [toast, setToast] = useState(null);
    useEffect(() => {
        setChatWallpaper(getChatWallpaperConfig(id));
        const onWallChanged = (e) => {
            if (!e?.detail?.chatId || e.detail.chatId === id) {
                setChatWallpaper(getChatWallpaperConfig(id));
            }
        };
        window.addEventListener("silentkey:wallpaper-changed", onWallChanged);
        window.addEventListener("silentkey:wallpaper-updated", onWallChanged);
        return () => {
            window.removeEventListener("silentkey:wallpaper-changed", onWallChanged);
            window.removeEventListener("silentkey:wallpaper-updated", onWallChanged);
        };
    }, [id]);
    const [groupInfoOpen, setGroupInfoOpen] = useState(false);
    const [groupNameDraft, setGroupNameDraft] = useState("");
    const [groupPhotoDraft, setGroupPhotoDraft] = useState("");
    const [groupPhotoBusy, setGroupPhotoBusy] = useState(false);
    const [groupAddSkId, setGroupAddSkId] = useState("SK-");
    const [groupBusy, setGroupBusy] = useState(false);
    const scrollRef = useRef(null);
    const inputRef = useRef(null);
    const highlightTimerRef = useRef(null);
    const firstMessagesSnapshotRef = useRef(true);
    const didInitialScrollRef = useRef(false);
    const lastVisibleCountRef = useRef(0);
    const lastTypingWriteRef = useRef(0);
    const lastSendTimeRef = useRef(0);
    const typingClearTimerRef = useRef(null);
    const conversationStateRef = useRef(null);
    const otherUserRef = useRef(null);
    const memberProfilesRef = useRef({});
    const loadedParticipantsKeyRef = useRef("");
    const isGroup = conversation?.type === "group";
    const isAdminUser = Boolean(
        auth.currentUser?.email === "silent.key.msg@gmail.com" ||
        auth.currentUser?.uid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" ||
        auth.currentUser?.claims?.admin
    );
    const conversationReady = Boolean(conversation && (conversation.participants?.includes(myUid) || isAdminUser));
    const participants = Array.isArray(conversation?.participants) ? conversation.participants : [];
    const admins = Array.isArray(conversation?.admins) ? conversation.admins : [];
    const isGroupAdmin = isGroup && (admins.includes(myUid) || conversation?.createdBy === myUid);
    const blockedBy = Array.isArray(conversation?.blockedBy) ? conversation.blockedBy : [];
    const otherUid = !isGroup ? conversation?.participants?.find((uid) => uid !== myUid) : null;
    const iBlocked = !isGroup && blockedBy.includes(myUid);
    const theyBlocked = Boolean(!isGroup && otherUid && blockedBy.includes(otherUid));
    const chatBlocked = iBlocked || theyBlocked;
    const {
        callState,
        incomingCallerName,
        isMuted: isCallMuted,
        ringMuted,
        isFullScreen: isCallFullScreen,
        setIsFullScreen: setCallFullScreen,
        callSeconds,
        activeParticipants: callActiveParticipants,
        participantNames: callParticipantNames,
        remoteAudioRef,
        startVoiceCall,
        acceptVoiceCall,
        declineVoiceCall,
        endVoiceCall,
        toggleMute: toggleCallMute,
        toggleCamera: toggleCallCamera,
        flipCamera: flipCallCamera,
        toggleScreenShare: toggleCallScreenShare,
        muteIncomingRing,
        callMedium,
        isVideoCall,
        isCameraOff,
        isScreenSharing,
        localVideoRef,
        remoteVideoRef
    } = useVoiceCall({
        conversationId: id,
        myUid,
        myName: myProfile?.nickname || "Silent Key User",
        otherUid,
        otherName: otherUser ? getEffectiveNickname(otherUser, otherUser.nickname) : "Contact",
        isGroup,
        onToast: setToast,
        onLogCallMessage: (callLogPayload) => {
            sendEncryptedPacket(callLogPayload).catch(() => {});
        }
    });
    const allMessages = useMemo(() => uniqueMessages(messages), [messages]);
    const pollVotesByPollId = useMemo(() => {
        const map = {};
        allMessages.forEach((m) => {
            if (typeof m.text === "string" && m.text.startsWith("📊VOTE1:")) {
                try {
                    const v = JSON.parse(m.text.slice("📊VOTE1:".length));
                    if (v?.pollId !== undefined && typeof v.optIdx === "number") {
                        if (!map[v.pollId]) map[v.pollId] = {};
                        map[v.pollId][m.senderId] = v.optIdx;
                    }
                } catch {}
            }
        });
        return map;
    }, [allMessages]);
    const closeMessageMenu = useCallback(() => {
        setOpenMenuId(null);
        setMenuAnchorRect(null);
    }, []);
    const toggleMessageMenu = useCallback((event, messageId) => {
        event.stopPropagation();
        if (openMenuId === messageId) {
            closeMessageMenu();
            return;
        }
        const rect = event.currentTarget.getBoundingClientRect();
        setMenuAnchorRect({
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            left: rect.left,
            width: rect.width,
            height: rect.height,
        });
        setOpenMenuId(messageId);
    }, [openMenuId, closeMessageMenu]);
    const markRead = useCallback(async (force = false, sourceData = null) => {
        if (!myUid || !id)
            return;
        const source = sourceData || conversationStateRef.current;
        if (!force && Number(source?.unread?.[myUid] || 0) <= 0)
            return;
        try {
            await updateDoc(doc(db, "conversations", id), {
                [`unread.${myUid}`]: 0,
                [`readAt.${myUid}`]: serverTimestamp(),
            });
        }
        catch (err) {
            console.error("Read marker update failed:", err);
        }
    }, [id, myUid]);
    const loadProfiles = async (uids, force = false) => {
        const normalizedUids = [...new Set(uids || [])].sort();
        const key = normalizedUids.join("|");
        if (!force && key === loadedParticipantsKeyRef.current)
            return;
        const map = {};
        await Promise.all(normalizedUids.map(async (uid) => {
            try {
                const snap = await getDoc(doc(db, "users", uid));
                if (snap.exists())
                    map[uid] = { ...snap.data(), uid };
            }
            catch (err) {
                console.error("Profile load failed:", uid, err);
            }
        }));
        loadedParticipantsKeyRef.current = key;
        memberProfilesRef.current = map;
        setMemberProfiles(map);
    };
    useEffect(() => {
        let cancelled = false;
        if (!myUid)
            return undefined;
        getDoc(doc(db, "users", myUid))
            .then((snap) => {
            if (!cancelled && snap.exists()) {
                const prof = { ...snap.data(), uid: myUid };
                setMyProfile(prof);
                ensureUserCryptoKey(myUid, prof, db).catch(() => {});
            }
        })
            .catch((err) => console.error("Current profile load failed:", err));
        return () => { cancelled = true; };
    }, [myUid]);
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            setLoadError(false);
            try {
                const currentUid = auth.currentUser?.uid || myUid;
                if (!currentUid) {
                    return;
                }
                let convoSnap = null;
                try {
                    convoSnap = await withTimeout(getDoc(doc(db, "conversations", id)), 8000, "conversation load");
                } catch (getErr) {
                    // When a private conversation does not exist yet, Firestore rules evaluate resource.data on null
                    // and reject getDoc for non-admins. Proceed to auto-create below.
                    convoSnap = null;
                }
                if (cancelled)
                    return;
                let convoData = (convoSnap && convoSnap.exists()) ? convoSnap.data() : null;

                // Auto-create private conversation if it doesn't exist
                if (!convoData) {
                    const parts = id.split("_");
                    if (parts.length === 2 && (parts[0] === currentUid || parts[1] === currentUid)) {
                        const otherParticipantUid = parts[0] === currentUid ? parts[1] : parts[0];
                        const now = Timestamp.now();
                        convoData = {
                            type: "private",
                            participants: [parts[0], parts[1]],
                            createdAt: now,
                            lastMessage: "",
                            lastMessageAt: null,
                            lastMessageId: "",
                            lastSenderId: "",
                            unread: { [parts[0]]: 0, [parts[1]]: 0 },
                            readAt: { [currentUid]: now, [otherParticipantUid]: null },
                            clearedAt: { [parts[0]]: null, [parts[1]]: null },
                            hiddenFor: [],
                            blockedBy: [],
                        };
                        try {
                            await setDoc(doc(db, "conversations", id), convoData);
                        } catch (initErr) {
                            console.warn("Auto-create note:", initErr);
                        }
                    } else if (conversationStateRef.current) {
                        convoData = conversationStateRef.current;
                    } else {
                        if (!cancelled && !conversationStateRef.current) {
                            setLoadError(true);
                            setLoading(false);
                        }
                        return;
                    }
                }

                const isUserAdmin = Boolean(
                    auth.currentUser?.email === "silent.key.msg@gmail.com" ||
                    currentUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1"
                );
                if (!Array.isArray(convoData.participants) || (!convoData.participants.includes(currentUid) && !isUserAdmin)) {
                    setLoadError(true);
                    setLoading(false);
                    return;
                }
                conversationStateRef.current = convoData;
                setConversation(convoData);
                setGroupNameDraft(convoData.name || "");
                setGroupPhotoDraft(convoData.photoURL || "");
                if (convoData.type === "group") {
                    await loadProfiles(convoData.participants || [], true);
                    setOtherUser(null);
                }
                else {
                    const targetUid = convoData.participants?.find((uid) => uid !== currentUid);
                    if (targetUid) {
                        try {
                            const userSnap = await withTimeout(getDoc(doc(db, "users", targetUid)), 6000, "other user load");
                            if (cancelled)
                                return;
                            if (userSnap.exists()) {
                                const profile = { ...userSnap.data(), uid: targetUid };
                                otherUserRef.current = profile;
                                setOtherUser(profile);
                            } else {
                                const fallbackProfile = {
                                    uid: targetUid,
                                    nickname: (targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1") ? "Silent Key Owner" : "Friend",
                                    skid: (targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1") ? "SK-ADM999" : targetUid.slice(0, 8),
                                    photoURL: ""
                                };
                                otherUserRef.current = fallbackProfile;
                                setOtherUser(fallbackProfile);
                            }
                        } catch (otherErr) {
                            console.warn("Could not load other user profile:", otherErr);
                            const fallbackProfile = {
                                uid: targetUid,
                                nickname: (targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1") ? "Silent Key Owner" : "Friend",
                                skid: (targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1") ? "SK-ADM999" : targetUid.slice(0, 8),
                                photoURL: ""
                            };
                            otherUserRef.current = fallbackProfile;
                            setOtherUser(fallbackProfile);
                        }
                    }
                }
                await markRead(false, convoData);
            }
            catch (err) {
                console.error("Conversation load error:", err);
                if (!cancelled && !conversationStateRef.current)
                    setLoadError(true);
            }
            if (!cancelled)
                setLoading(false);
        };
        load();
        return () => { cancelled = true; };
    }, [id, myUid, loadAttempt, markRead]);
    useEffect(() => {
        if (!id) return undefined;
        const unsub = onSnapshot(doc(db, "conversations", id), (snap) => {
            if (!snap.exists()) {
                // Do not prematurely trip load error; load() handles auto-creation/timeouts
                return;
            }
            const data = snap.data();
            const isAdmin = Boolean(
                auth.currentUser?.email === "silent.key.msg@gmail.com" ||
                myUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" ||
                auth.currentUser?.claims?.admin
            );
            if (myUid && Array.isArray(data.participants) && !data.participants.includes(myUid) && !isAdmin) {
                setLoadError(true);
                setLoading(false);
                return;
            }
            conversationStateRef.current = data;
            setConversation(data);
            setGroupNameDraft((current) => current || data.name || "");
            setGroupPhotoDraft((current) => current || data.photoURL || "");
            setLoading(false);
            setLoadError(false);
            if (data.type === "group") {
                loadProfiles(data.participants || []);
            } else if (myUid) {
                const targetUid = data.participants?.find((uid) => uid !== myUid);
                if (targetUid && !otherUserRef.current) {
                    getDoc(doc(db, "users", targetUid)).then((userSnap) => {
                        if (userSnap.exists()) {
                            const profile = { ...userSnap.data(), uid: targetUid };
                            otherUserRef.current = profile;
                            setOtherUser(profile);
                        }
                    }).catch(console.error);
                }
            }
        }, (err) => {
            console.error("Conversation metadata listener error:", err);
            if (!conversationStateRef.current) {
                setLoadError(true);
                setLoading(false);
            }
        });
        return unsub;
    }, [id, myUid]);
    useEffect(() => {
        if (!conversationReady)
            return undefined;
        firstMessagesSnapshotRef.current = true;
        const q = query(collection(db, "messages"), where("conversationId", "==", id));
        const unsub = onSnapshot(q, async (snap) => {
            const rawArr = [];
            snap.forEach((d) => rawArr.push({ id: d.id, ...d.data() }));
            const currentParticipants = conversationStateRef.current?.participants || [myUid, otherUserRef.current?.uid].filter(Boolean);
            const peerKey = conversationStateRef.current?.type === "group" ? null : (otherUserRef.current?.publicKey || null);
            const arr = await Promise.all(rawArr.map(async (m) => {
                const rawText = m.text || "";
                const wasEncrypted = isEncryptedEnvelope(rawText);
                if (m.unsent || !rawText) {
                    return { ...m, rawCiphertext: rawText, e2ee: wasEncrypted };
                }
                const plainText = await decryptChatPayload(rawText, {
                    conversationId: id,
                    participants: currentParticipants,
                    peerPublicKeyJwk: peerKey,
                });
                return { ...m, text: plainText, rawCiphertext: rawText, e2ee: wasEncrypted };
            }));
            setMessages(sortMessagesAsc(arr));
            const isFirstSnapshot = firstMessagesSnapshotRef.current;
            firstMessagesSnapshotRef.current = false;
            const incomingAdded = snap.docChanges().some((change) => {
                const data = change.doc.data();
                return change.type === "added" && data.senderId && data.senderId !== myUid;
            });
            if (incomingAdded) {
                await markRead(true);
            }
            if (!isFirstSnapshot && incomingAdded) {
                playMessageChime();
            }
            if (!isFirstSnapshot && incomingAdded && document.hidden) {
                const newestIncoming = snap.docChanges()
                    .map((change) => ({ id: change.doc.id, ...change.doc.data() }))
                    .filter((m) => m.senderId && m.senderId !== myUid)
                    .sort((a, b) => (toMs(b.createdAt) || 0) - (toMs(a.createdAt) || 0))[0];
                const latestConversation = conversationStateRef.current;
                const latestOtherUser = otherUserRef.current;
                showMessageNotification({
                    title: latestConversation?.type === "group"
                        ? (latestConversation?.name || "Silent Key Group")
                        : (latestOtherUser?.nickname || "Silent Key"),
                    body: newestIncoming?.unsent
                        ? "Message unsent"
                        : await decryptChatPayload(newestIncoming?.text || "New message", {
                            conversationId: id,
                            participants: currentParticipants,
                            peerPublicKeyJwk: peerKey,
                        }),
                    url: `/chat/${id}`,
                    tag: `silent-key-${id}`,
                });
            }
        }, (err) => {
            console.error("Messages listener error:", err);
            // Non-fatal error; keep existing messages and conversation view active
        });
        return unsub;
    }, [id, myUid, markRead, loadAttempt, conversationReady]);
    useEffect(() => {
        if (!conversationReady)
            return undefined;
        const typingUsersRef = collection(db, "typing", id, "users");
        const unsub = onSnapshot(typingUsersRef, (snap) => {
            const now = Date.now();
            const someoneElseTyping = snap.docs.some((typingDoc) => {
                const data = typingDoc.data();
                const updatedMs = toMs(data.updatedAt);
                return data.uid && data.uid !== myUid && updatedMs && now - updatedMs < 10000;
            });
            setTypingUser(someoneElseTyping);
        }, (err) => console.error("Typing listener error:", err));
        return unsub;
    }, [id, myUid, conversationReady]);
    const myTypingRef = useMemo(() => (id && myUid ? doc(db, "typing", id, "users", myUid) : null), [id, myUid]);
    useEffect(() => {
        return () => {
            if (typingClearTimerRef.current)
                clearTimeout(typingClearTimerRef.current);
            if (highlightTimerRef.current)
                clearTimeout(highlightTimerRef.current);
            if (myTypingRef)
                deleteDoc(myTypingRef).catch(() => { });
        };
    }, [myTypingRef]);
    const updateTyping = (value) => {
        if (!myUid || !myTypingRef || chatBlocked)
            return;
        if (typingClearTimerRef.current) {
            clearTimeout(typingClearTimerRef.current);
            typingClearTimerRef.current = null;
        }
        if (!value.trim()) {
            deleteDoc(myTypingRef).catch(() => { });
            return;
        }
        const now = Date.now();
        if (now - lastTypingWriteRef.current > TYPING_WRITE_INTERVAL_MS) {
            lastTypingWriteRef.current = now;
            setDoc(myTypingRef, {
                uid: myUid,
                updatedAt: serverTimestamp(),
            }).catch(() => { });
        }
        typingClearTimerRef.current = setTimeout(() => {
            deleteDoc(myTypingRef).catch(() => { });
        }, TYPING_IDLE_CLEAR_MS);
    };
    const sendMediaAttachment = async (mediaType, mediaUrl, captionText = "", extraMeta = {}) => {
        if (!myUid || !conversationReady || chatBlocked) return;
        setSending(true);
        setUploadingMedia(true);
        setUploadProgress(65);
        setUploadStageText("Encrypting media (AES-256-GCM)…");
        try {
            const rawPayload = mediaType === "voice_v11"
                ? ("🎤VOICE1:" + JSON.stringify({ url: mediaUrl, dur: extraMeta.dur || 1, id: `v_${Date.now()}` }))
                : formatMediaMessage(extraMeta.videoMuted ? "video_muted" : mediaType, mediaUrl, captionText);
            const previewLabel = mediaType === "sticker"
                ? "🎭 Sticker"
                : mediaType === "image"
                    ? "📷 Photo"
                    : (mediaType === "audio" || mediaType === "voice_v11")
                        ? "🎤 Voice message"
                        : "🎬 Video";
            const participantsList = conversationStateRef.current?.participants || [myUid, otherUser?.uid].filter(Boolean);
            const peerKey = isGroup ? null : (otherUser?.publicKey || otherUserRef.current?.publicKey || null);
            const encryptedOutgoing = await encryptChatPayload(rawPayload, {
                conversationId: id,
                participants: participantsList,
                peerPublicKeyJwk: peerKey,
            });
            setUploadProgress(85);
            setUploadStageText("Posting to encrypted chat…");
            const encryptedPreview = await encryptChatPayload(previewLabel, {
                conversationId: id,
                participants: participantsList,
                peerPublicKeyJwk: peerKey,
            });
            const mediaExpiry = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
            const messageRef = doc(collection(db, "messages"));
            const conversationRef = doc(db, "conversations", id);
            // Insert optimistic message with _pending: true so 1 tick (✓) displays immediately while sending
            setMessages((prev) => [
                ...prev,
                {
                    id: messageRef.id,
                    conversationId: id,
                    senderId: myUid,
                    text: rawPayload,
                    replyTo: replyTarget ? { messageId: replyTarget.id, senderId: replyTarget.senderId } : null,
                    createdAt: Timestamp.now(),
                    deletedFor: [],
                    reactions: {},
                    editedAt: null,
                    unsent: false,
                    _pending: true,
                }
            ]);
            const batch = writeBatch(db);
            batch.set(messageRef, {
                conversationId: id,
                senderId: myUid,
                text: encryptedOutgoing,
                replyTo: replyTarget ? { messageId: replyTarget.id, senderId: replyTarget.senderId } : null,
                createdAt: serverTimestamp(),
                expiresAt: null,
                deletedFor: [],
                reactions: {},
                editedAt: null,
                unsent: false,
            });
            const conversationPatch = {
                lastMessage: encryptedPreview,
                lastMessageAt: serverTimestamp(),
                lastMessageId: messageRef.id,
                lastSenderId: myUid,
                [`readAt.${myUid}`]: serverTimestamp(),
            };
            conversationStateRef.current?.participants?.forEach((uid) => {
                if (uid !== myUid) conversationPatch[`unread.${uid}`] = increment(1);
            });
            batch.update(conversationRef, conversationPatch);
            await withTimeout(batch.commit(), 10000, "media message send");
            setUploadProgress(100);
            setUploadStageText("Sent!");
            setReplyTarget(null);
        } catch (err) {
            console.error("Media send error:", err);
            setToast({ type: "error", message: "Could not send media." });
        } finally {
            setTimeout(() => {
                setUploadingMedia(false);
                setUploadProgress(0);
                setUploadStageText("");
            }, 350);
            setSending(false);
        }
    };

    const openMediaEditorForFile = (file) => {
        if (!file) return;
        if (chatBlocked) {
            setToast({ type: "info", message: "Unblock this chat before sending media." });
            return;
        }
        const isVideo = file.type.startsWith("video/");
        const reader = new FileReader();
        reader.onload = () => {
            setMediaDraft({
                file,
                dataUrl: String(reader.result || ""),
                mediaType: isVideo ? "video" : "image",
                caption: text.trim(),
                rotation: 0,
                filter: "none",
                overlayText: "",
                videoMuted: false
            });
        };
        reader.readAsDataURL(file);
    };

    const handleMediaFileSelect = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        openMediaEditorForFile(file);
    };

    const startLiveCameraCapture = async (facing = cameraFacing) => {
        setShowToolsMenu(false);
        setShowCameraModal(true);
        try {
            if (cameraStreamRef.current) {
                cameraStreamRef.current.getTracks().forEach((t) => t.stop());
            }
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: facing },
                audio: false
            });
            cameraStreamRef.current = stream;
            if (cameraVideoRef.current) {
                cameraVideoRef.current.srcObject = stream;
            }
        } catch {
            setShowCameraModal(false);
            setToast({ type: "error", message: "Camera access unavailable. Choose from Gallery instead." });
        }
    };

    const closeLiveCamera = () => {
        if (cameraStreamRef.current) {
            cameraStreamRef.current.getTracks().forEach((t) => t.stop());
            cameraStreamRef.current = null;
        }
        setShowCameraModal(false);
    };

    const snapPhotoFromCamera = () => {
        const videoEl = cameraVideoRef.current;
        if (!videoEl) return;
        const canvas = document.createElement("canvas");
        canvas.width = videoEl.videoWidth || 640;
        canvas.height = videoEl.videoHeight || 480;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
            closeLiveCamera();
            if (!blob) return;
            const file = new File([blob], `camera_${Date.now()}.webp`, { type: "image/webp" });
            openMediaEditorForFile(file);
        }, "image/webp", 0.85);
    };

    const confirmAndSendMediaDraft = async () => {
        if (!mediaDraft) return;
        setUploadingMedia(true);
        setUploadProgress(15);
        setUploadStageText("Preparing & optimizing media…");
        try {
            let finalFileOrBlob = mediaDraft.file;
            if (mediaDraft.mediaType === "image") {
                // Render rotation, filter, and overlay text onto canvas before compressing
                const img = await new Promise((res, rej) => {
                    const im = new Image();
                    im.onload = () => res(im);
                    im.onerror = rej;
                    im.src = mediaDraft.dataUrl;
                });
                const rot = (mediaDraft.rotation || 0) % 360;
                const swapDims = rot === 90 || rot === 270;
                const maxDim = 960;
                let w = img.naturalWidth || img.width || 640;
                let h = img.naturalHeight || img.height || 480;
                if (w > maxDim || h > maxDim) {
                    const r = Math.min(maxDim / w, maxDim / h);
                    w = Math.round(w * r);
                    h = Math.round(h * r);
                }
                const canvas = document.createElement("canvas");
                canvas.width = swapDims ? h : w;
                canvas.height = swapDims ? w : h;
                const ctx = canvas.getContext("2d");
                if (mediaDraft.filter && mediaDraft.filter !== "none") {
                    ctx.filter = mediaDraft.filter;
                }
                ctx.save();
                ctx.translate(canvas.width / 2, canvas.height / 2);
                ctx.rotate((rot * Math.PI) / 180);
                ctx.drawImage(img, -w / 2, -h / 2, w, h);
                ctx.restore();
                ctx.filter = "none";
                if (mediaDraft.overlayText?.trim()) {
                    const txt = mediaDraft.overlayText.trim();
                    ctx.font = "bold 24px system-ui, sans-serif";
                    ctx.textAlign = "center";
                    ctx.fillStyle = "rgba(0,0,0,0.65)";
                    ctx.fillRect(0, canvas.height - 54, canvas.width, 44);
                    ctx.fillStyle = "#ffffff";
                    ctx.fillText(txt, canvas.width / 2, canvas.height - 24);
                }
                finalFileOrBlob = await new Promise((res) => canvas.toBlob(res, "image/webp", 0.78));
            }
            setUploadProgress(40);
            setUploadStageText("Uploading media payload…");
            const uploaded = await uploadChatMedia(finalFileOrBlob, mediaDraft.mediaType);
            const draftCaption = mediaDraft.caption || "";
            const isMutedVideo = Boolean(mediaDraft.videoMuted);
            setMediaDraft(null);
            setText("");
            await sendMediaAttachment(uploaded.mediaType, uploaded.url, draftCaption, { videoMuted: isMutedVideo });
        } catch (err) {
            setToast({ type: "error", message: err.message || "Could not send media." });
            setUploadingMedia(false);
            setUploadProgress(0);
            setUploadStageText("");
        }
    };

    const stopVoiceTimer = () => {
        if (voiceTimerIntervalRef.current) {
            clearInterval(voiceTimerIntervalRef.current);
            voiceTimerIntervalRef.current = null;
        }
    };

    const cancelVoiceRecording = () => {
        voiceCancelledRef.current = true;
        stopVoiceTimer();
        setRecordingVoice(false);
        setRecordingSeconds(0);
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
            try { mediaRecorderRef.current.stop(); } catch {}
        }
    };

    const toggleVoiceRecording = async () => {
        if (chatBlocked) return;
        if (recordingVoice && mediaRecorderRef.current) {
            voiceCancelledRef.current = false;
            stopVoiceTimer();
            try {
                mediaRecorderRef.current.stop();
            } catch {}
            setRecordingVoice(false);
            return;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
            setToast({ type: "error", message: "Microphone recording is not supported in this browser." });
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const sessionChunks = [];
            voiceCancelledRef.current = false;
            voiceStartTimeRef.current = Date.now();
            setRecordingSeconds(0);
            stopVoiceTimer();
            voiceTimerIntervalRef.current = setInterval(() => {
                const elapsed = Math.max(0, Math.floor((Date.now() - voiceStartTimeRef.current) / 1000));
                setRecordingSeconds(elapsed);
            }, 250);

            const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
                ? "audio/webm;codecs=opus"
                : MediaRecorder.isTypeSupported("audio/webm")
                    ? "audio/webm"
                    : "";
            const recorder = mimeType ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 16000 }) : new MediaRecorder(stream);
            recorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) sessionChunks.push(ev.data);
            };
            let audioCtx = null;
            let analyser = null;
            const sampledPeaks = [];
            try {
                const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
                if (AudioCtxClass) {
                    audioCtx = new AudioCtxClass();
                    analyser = audioCtx.createAnalyser();
                    analyser.fftSize = 64;
                    const source = audioCtx.createMediaStreamSource(stream);
                    source.connect(analyser);
                    const pcmData = new Uint8Array(analyser.frequencyBinCount);
                    const sampleInterval = setInterval(() => {
                        if (!recorder || recorder.state !== "recording") {
                            clearInterval(sampleInterval);
                            return;
                        }
                        analyser.getByteFrequencyData(pcmData);
                        let sum = 0;
                        for (let i = 0; i < pcmData.length; i++) sum += pcmData[i];
                        const avg = sum / pcmData.length / 255;
                        sampledPeaks.push(Math.max(0.12, Math.min(1, Math.round(avg * 100) / 100)));
                    }, 120);
                }
            } catch {}

            recorder.onstop = async () => {
                stopVoiceTimer();
                try { if (audioCtx && audioCtx.state !== "closed") audioCtx.close(); } catch {}
                stream.getTracks().forEach((t) => t.stop());
                if (voiceCancelledRef.current) {
                    setRecordingSeconds(0);
                    return;
                }
                const exactDurationSec = Math.max(1, Math.round((Date.now() - voiceStartTimeRef.current) / 1000));
                setRecordingSeconds(0);
                const blob = new Blob(sessionChunks, { type: recorder.mimeType || "audio/webm" });
                if (blob.size < 300) return;
                setUploadingMedia(true);
                setUploadProgress(30);
                setUploadStageText("Encoding voice note & waveform…");
                try {
                    const uploaded = await uploadChatMedia(blob, "audio");
                    await sendMediaAttachment("voice_v11", uploaded.url, "", { dur: exactDurationSec, peaks: sampledPeaks });
                } catch (err) {
                    setToast({ type: "error", message: err.message || "Could not send voice note." });
                    setUploadingMedia(false);
                    setUploadProgress(0);
                }
            };
            mediaRecorderRef.current = recorder;
            recorder.start();
            setRecordingVoice(true);
            setTimeout(() => {
                if (recorder.state === "recording") {
                    voiceCancelledRef.current = false;
                    recorder.stop();
                    setRecordingVoice(false);
                }
            }, 20000);
        } catch {
            setToast({ type: "error", message: "Microphone permission denied." });
        }
    };

    const revealBurnMessage = (msgId) => {
        if (revealedBurns[msgId] !== undefined) return;
        setRevealedBurns((prev) => ({ ...prev, [msgId]: 10 }));
        let left = 10;
        const timer = setInterval(() => {
            left -= 1;
            if (left <= 0) {
                clearInterval(timer);
                setRevealedBurns((prev) => ({ ...prev, [msgId]: 0 }));
                if (myUid) {
                    // Immediately hide in local state so it disappears from screen right away
                    patchLocalMessage(msgId, { deletedFor: [...(allMessages.find((x) => x.id === msgId)?.deletedFor || []), myUid] });
                    updateDoc(doc(db, "messages", msgId), {
                        deletedFor: arrayUnion(myUid)
                    }).catch(() => {});
                }
            } else {
                setRevealedBurns((prev) => ({ ...prev, [msgId]: left }));
            }
        }, 1000);
    };

    const sendEncryptedPacket = async (rawPayloadText) => {
        if (!myUid || !conversationReady || chatBlocked) return;
        const participantsList = conversationStateRef.current?.participants || [myUid, otherUser?.uid].filter(Boolean);
        const peerKey = isGroup ? null : (otherUser?.publicKey || otherUserRef.current?.publicKey || null);
        const encryptedOutgoing = await encryptChatPayload(rawPayloadText, {
            conversationId: id,
            participants: participantsList,
            peerPublicKeyJwk: peerKey,
        });
        const messageRef = doc(collection(db, "messages"));
        const conversationRef = doc(db, "conversations", id);
        const batch = writeBatch(db);
        batch.set(messageRef, {
            conversationId: id,
            senderId: myUid,
            text: encryptedOutgoing,
            replyTo: null,
            createdAt: serverTimestamp(),
            expiresAt: getMessageExpiry(),
            deletedFor: [],
            reactions: {},
            editedAt: null,
            unsent: false,
        });
        const conversationPatch = {
            lastMessage: encryptedOutgoing,
            lastMessageAt: serverTimestamp(),
            lastMessageId: messageRef.id,
            lastSenderId: myUid,
            [`readAt.${myUid}`]: serverTimestamp(),
        };
        conversationStateRef.current?.participants?.forEach((uid) => {
            if (uid !== myUid) conversationPatch[`unread.${uid}`] = increment(1);
        });
        batch.update(conversationRef, conversationPatch);
        await withTimeout(batch.commit(), 7000, "packet send");
    };

    const handleCreatePoll = async () => {
        const q = pollQuestion.trim();
        const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
        if (!q || opts.length < 2) {
            setToast({ type: "error", message: "Enter a poll question and at least 2 options." });
            return;
        }
        try {
            setSending(true);
            const pollPayload = "📊POLL1:" + JSON.stringify({
                id: "poll_" + Date.now().toString(36),
                q: q.slice(0, 140),
                opts: opts.slice(0, 4).map((o) => o.slice(0, 80))
            });
            await sendEncryptedPacket(pollPayload);
            setShowPollModal(false);
            setPollQuestion("");
            setPollOptions(["", ""]);
            setToast({ type: "success", message: "📊 Encrypted poll posted!" });
        } catch {
            setToast({ type: "error", message: "Could not create poll." });
        } finally {
            setSending(false);
        }
    };

    const handleVotePoll = async (pollId, optIdx, ev) => {
        ev?.stopPropagation();
        try {
            const votePacket = "📊VOTE1:" + JSON.stringify({ pollId, optIdx });
            await sendEncryptedPacket(votePacket);
        } catch {
            setToast({ type: "error", message: "Could not record vote." });
        }
    };

    const handleTogglePin = (msg) => {
        if (!msg) return;
        const cleanText = formatHumanReplyPreview(msg.text || "");
        if (pinnedMessage?.id === msg.id) {
            setPinnedMessage(null);
            try { localStorage.removeItem(`silentKeyPinned_${id}`); } catch {}
            setToast({ type: "info", message: "Message unpinned." });
        } else {
            const nextPin = { id: msg.id, text: cleanText.slice(0, 120) };
            setPinnedMessage(nextPin);
            try { localStorage.setItem(`silentKeyPinned_${id}`, JSON.stringify(nextPin)); } catch {}
            setToast({ type: "success", message: "📌 Message pinned to top of chat." });
        }
    };

    const openForwardModal = async (msg) => {
        setForwardModalMsg(msg);
        setLoadingForwardChats(true);
        try {
            const q = query(collection(db, "conversations"), where("participants", "array-contains", myUid));
            const snap = await getDocs(q);
            const items = [];
            for (const d of snap.docs) {
                if (d.id === id) continue;
                const data = d.data();
                if (data.hiddenFor?.includes(myUid)) continue;
                let title = data.type === "group" ? (data.name || "Group Chat") : "Private Chat";
                let peerPub = null;
                if (data.type !== "group") {
                    const peerUid = (data.participants || []).find((u) => u !== myUid);
                    if (peerUid) {
                        const uSnap = await getDoc(doc(db, "users", peerUid)).catch(() => null);
                        if (uSnap?.exists()) {
                            title = uSnap.data().nickname || uSnap.data().skid || "Private Chat";
                            peerPub = uSnap.data().publicKey || null;
                        }
                    }
                }
                items.push({ id: d.id, title, participants: data.participants || [], peerPublicKeyJwk: peerPub, type: data.type });
            }
            setForwardChats(items);
        } catch {
            setForwardChats([]);
        } finally {
            setLoadingForwardChats(false);
        }
    };

    const confirmForwardToChat = async (targetChat) => {
        if (!forwardModalMsg || !targetChat) return;
        try {
            const cleanBody = String(forwardModalMsg.text || "").replace(/^🔥BURN1:/, "");
            const forwardPayload = `↪️ Forwarded:
${cleanBody}`;
            const enc = await encryptChatPayload(forwardPayload, {
                conversationId: targetChat.id,
                participants: targetChat.participants,
                peerPublicKeyJwk: targetChat.type === "group" ? null : targetChat.peerPublicKeyJwk,
            });
            const msgRef = doc(collection(db, "messages"));
            const convRef = doc(db, "conversations", targetChat.id);
            const batch = writeBatch(db);
            batch.set(msgRef, {
                conversationId: targetChat.id,
                senderId: myUid,
                text: enc,
                replyTo: null,
                createdAt: serverTimestamp(),
                expiresAt: getMessageExpiry(),
                deletedFor: [],
                reactions: {},
                editedAt: null,
                unsent: false,
            });
            const patch = {
                lastMessage: enc,
                lastMessageAt: serverTimestamp(),
                lastMessageId: msgRef.id,
                lastSenderId: myUid,
            };
            targetChat.participants.forEach((u) => {
                if (u !== myUid) patch[`unread.${u}`] = increment(1);
            });
            batch.update(convRef, patch);
            await batch.commit();
            setForwardModalMsg(null);
            setToast({ type: "success", message: `↪️ Forwarded to ${targetChat.title}!` });
        } catch {
            setToast({ type: "error", message: "Could not forward message." });
        }
    };

    // Automatic 1-Tap Current Location Share (GPS + IP Geolocation + OpenStreetMap Reverse Geocoding fallback — zero manual typing!)
    const shareStaticLocation = async () => {
        if (chatBlocked || sharingLocation) return;
        setShowToolsMenu(false);
        setSharingLocation(true);
        setToast({ type: "info", message: "📍 Automatically detecting your current location…" });

        const resolvePlaceLabel = async (lat, lng, fallbackCity = "") => {
            try {
                const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`);
                if (res.ok) {
                    const data = await res.json();
                    const addr = data?.address || {};
                    const area = addr.suburb || addr.neighbourhood || addr.road || addr.village || "";
                    const city = addr.city || addr.town || addr.state_district || addr.state || fallbackCity;
                    const label = [area, city, addr.country].filter(Boolean).join(", ");
                    if (label) return label;
                }
            } catch {}
            return fallbackCity || `${lat}, ${lng}`;
        };

        const sendAutoLocationCard = async (lat, lng, acc, fallbackLabel = "") => {
            const cleanLat = Number(lat).toFixed(6);
            const cleanLng = Number(lng).toFixed(6);
            const label = await resolvePlaceLabel(cleanLat, cleanLng, fallbackLabel);
            const locPacket = "📍LOC1:" + JSON.stringify({
                lat: cleanLat,
                lng: cleanLng,
                acc: acc ? Math.round(Number(acc)) : null,
                label,
                ts: Date.now()
            });
            await sendEncryptedPacket(locPacket);
            setToast({ type: "success", message: `📍 Current location shared (${label})!` });
        };

        const fallbackIpLocation = async () => {
            try {
                const r = await fetch("https://get.geojs.io/v1/ip/geo.json");
                if (r.ok) {
                    const j = await r.json();
                    if (j?.latitude && j?.longitude) {
                        const cityStr = [j.city, j.region, j.country].filter(Boolean).join(", ");
                        await sendAutoLocationCard(j.latitude, j.longitude, null, cityStr);
                        setSharingLocation(false);
                        return;
                    }
                }
            } catch {}
            try {
                const r2 = await fetch("https://ipapi.co/json/");
                if (r2.ok) {
                    const j2 = await r2.json();
                    if (j2?.latitude && j2?.longitude) {
                        const cityStr = [j2.city, j2.region, j2.country_name].filter(Boolean).join(", ");
                        await sendAutoLocationCard(j2.latitude, j2.longitude, null, cityStr);
                        setSharingLocation(false);
                        return;
                    }
                }
            } catch {}
            setSharingLocation(false);
            setToast({ type: "error", message: "Could not detect location automatically. Check location permissions." });
        };

        if (!navigator.geolocation?.getCurrentPosition) {
            await fallbackIpLocation();
            return;
        }

        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                try {
                    await sendAutoLocationCard(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
                } catch {
                    await fallbackIpLocation();
                } finally {
                    setSharingLocation(false);
                }
            },
            async () => {
                await fallbackIpLocation();
            },
            { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 }
        );
    };

    const renderMessageContent = (rawText, msgObj = null) => {
        if (typeof rawText === "string" && rawText.startsWith("📞CALL1:")) {
            const callInfo = parseCallLogMessage(rawText);
            if (callInfo) {
                const isCompleted = callInfo.status === "completed" && callInfo.durationSeconds > 0;
                const statusBadgeText = isCompleted
                    ? "Completed"
                    : (callInfo.status === "declined" ? "Declined" : "Missed / No Answer");
                const statusColor = isCompleted ? "#34d399" : "#f87171";
                return _jsxs("div", {
                    className: "chat-call-log-card",
                    onClick: (ev) => ev.stopPropagation(),
                    style: {
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                        padding: "10px 12px",
                        borderRadius: "12px",
                        background: "rgba(15, 23, 42, 0.72)",
                        border: `1px solid ${isCompleted ? "rgba(52, 211, 153, 0.35)" : "rgba(248, 113, 113, 0.35)"}`,
                        minWidth: "235px",
                        maxWidth: "320px"
                    },
                    children: [
                        _jsxs("div", {
                            style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", borderBottom: "1px solid rgba(148, 163, 184, 0.16)", paddingBottom: "6px" },
                            children: [
                                _jsxs("div", {
                                    style: { display: "flex", alignItems: "center", gap: "6px", fontWeight: 800, fontSize: "13px", color: "#f8fafc" },
                                    children: [
                                        _jsx("span", { children: callInfo.callMedium === "video" ? "📹" : "📞" }),
                                        _jsx("span", { children: callInfo.callType === "group" ? (callInfo.callMedium === "video" ? "Group Video Call" : "Group Voice Call") : (callInfo.callMedium === "video" ? "Video Call" : "Voice Call") })
                                    ]
                                }),
                                _jsx("span", {
                                    style: {
                                        fontSize: "10px",
                                        fontWeight: 700,
                                        padding: "2px 7px",
                                        borderRadius: "999px",
                                        background: isCompleted ? "rgba(16, 185, 129, 0.18)" : "rgba(239, 68, 68, 0.18)",
                                        color: statusColor,
                                        textTransform: "uppercase"
                                    },
                                    children: statusBadgeText
                                })
                            ]
                        }),
                        _jsxs("div", {
                            style: { display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", color: "#e2e8f0", lineHeight: 1.45 },
                            children: [
                                _jsxs("div", { children: [_jsx("strong", { style: { color: "#94a3b8" }, children: "👤 Started by: " }), callInfo.callerName] }),
                                _jsxs("div", { children: [_jsx("strong", { style: { color: "#94a3b8" }, children: "⏱️ Duration: " }), callInfo.durationFormatted] }),
                                _jsxs("div", { children: [_jsx("strong", { style: { color: "#94a3b8" }, children: "📥 Call Arrived: " }), callInfo.arrivedAtFormatted] }),
                                _jsxs("div", { children: [_jsx("strong", { style: { color: "#94a3b8" }, children: "📴 Call Ended: " }), callInfo.endedAtFormatted] })
                            ]
                        }),
                        _jsx("button", {
                            type: "button",
                            onClick: (ev) => {
                                ev.stopPropagation();
                                startVoiceCall();
                            },
                            style: {
                                marginTop: "2px",
                                padding: "6px 10px",
                                borderRadius: "8px",
                                border: "1px solid rgba(52, 211, 153, 0.35)",
                                background: "rgba(16, 185, 129, 0.16)",
                                color: "#34d399",
                                fontWeight: 700,
                                fontSize: "11.5px",
                                cursor: "pointer"
                            },
                            children: "📞 Call Again"
                        })
                    ]
                });
            }
        }
        if (typeof rawText === "string" && rawText.startsWith("🎤VOICE1:")) {
            try {
                const v = JSON.parse(rawText.slice("🎤VOICE1:".length));
                return _jsx(VoiceNotePlayer, { src: v.url, initialDuration: Number(v.dur || 0), peaks: Array.isArray(v.peaks) ? v.peaks : [] }, v.id || msgObj?.id);
            } catch {}
        }
        if (typeof rawText === "string" && rawText.startsWith("📍LOC1:")) {
            try {
                const loc = JSON.parse(rawText.slice("📍LOC1:".length));
                const hasCoords = loc.lat && loc.lng;
                const mapsUrl = hasCoords
                    ? `https://www.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc.label || "")}`;
                const osmUrl = hasCoords
                    ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(loc.lat)}&mlon=${encodeURIComponent(loc.lng)}#map=16/${encodeURIComponent(loc.lat)}/${encodeURIComponent(loc.lng)}`
                    : null;
                return _jsxs("div", {
                    className: "chat-location-card",
                    onClick: (ev) => ev.stopPropagation(),
                    children: [
                        _jsxs("div", { className: "chat-location-head", children: [
                            _jsx("span", { className: "chat-location-pin", children: "📍" }),
                            _jsxs("div", { children: [
                                _jsx("strong", { children: "Shared Static Location" }),
                                _jsx("small", { children: hasCoords ? `Coordinates: ${loc.lat}, ${loc.lng}${loc.acc ? ` (±${loc.acc}m)` : ""}` : loc.label })
                            ] })
                        ] }),
                        _jsxs("div", { className: "chat-location-actions", children: [
                            _jsx("a", {
                                href: mapsUrl,
                                target: "_blank",
                                rel: "noopener noreferrer",
                                className: "chat-location-btn",
                                children: "🗺️ Open in Google Maps ↗"
                            }),
                            osmUrl && _jsx("a", {
                                href: osmUrl,
                                target: "_blank",
                                rel: "noopener noreferrer",
                                className: "chat-location-btn secondary",
                                children: "🌐 OpenStreetMap ↗"
                            })
                        ] })
                    ]
                });
            } catch {}
        }
        if (typeof rawText === "string" && rawText.startsWith("🔥BURN1:")) {
            const inner = rawText.slice("🔥BURN1:".length);
            const isMineMsg = msgObj?.senderId === myUid;
            const burnLeft = msgObj ? revealedBurns[msgObj.id] : undefined;
            if (!isMineMsg && burnLeft === undefined) {
                return _jsxs("button", {
                    type: "button",
                    className: "burn-sealed-card",
                    onClick: (ev) => {
                        ev.stopPropagation();
                        if (msgObj?.id) revealBurnMessage(msgObj.id);
                    },
                    children: [
                        _jsx("span", { className: "burn-sealed-icon", children: "🔥" }),
                        _jsxs("span", { className: "burn-sealed-copy", children: [
                            _jsx("strong", { children: "1-Time Self-Destructing Message" }),
                            _jsx("small", { children: "Tap to reveal • Destroys 10s after opening" })
                        ] })
                    ]
                });
            }
            return _jsxs("div", {
                className: "burn-revealed-wrap",
                children: [
                    _jsx("div", {
                        className: "burn-timer-pill",
                        children: isMineMsg
                            ? "🔥 Burn-on-Read (Destroys 10s after recipient views)"
                            : `🔥 Self-destructing in ${burnLeft ?? 0}s…`
                    }),
                    _jsx("div", { children: renderMessageContent(inner, null) })
                ]
            });
        }

        if (typeof rawText === "string" && rawText.startsWith("📊POLL1:")) {
            try {
                const poll = JSON.parse(rawText.slice("📊POLL1:".length));
                const votesForPoll = pollVotesByPollId[poll.id] || {};
                const totalVotes = Object.keys(votesForPoll).length;
                const myVote = votesForPoll[myUid];
                return _jsxs("div", {
                    className: "chat-poll-card",
                    onClick: (ev) => ev.stopPropagation(),
                    children: [
                        _jsx("div", { className: "chat-poll-kicker", children: "📊 ENCRYPTED POLL" }),
                        _jsx("div", { className: "chat-poll-question", children: poll.q }),
                        _jsx("div", {
                            className: "chat-poll-options",
                            children: (poll.opts || []).map((optText, idx) => {
                                const count = Object.values(votesForPoll).filter((v) => v === idx).length;
                                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                                const selected = myVote === idx;
                                return _jsxs("button", {
                                    key: idx,
                                    type: "button",
                                    className: `chat-poll-opt-btn ${selected ? "selected" : ""}`,
                                    onClick: (ev) => handleVotePoll(poll.id, idx, ev),
                                    children: [
                                        _jsx("div", { className: "chat-poll-opt-bar", style: { width: `${pct}%` } }),
                                        _jsxs("div", { className: "chat-poll-opt-row", children: [
                                            _jsx("span", { children: `${selected ? "✓ " : ""}${optText}` }),
                                            _jsx("strong", { children: `${pct}% (${count})` })
                                        ] })
                                    ]
                                });
                            })
                        }),
                        _jsx("div", { className: "chat-poll-footer", children: `${totalVotes} vote${totalVotes === 1 ? "" : "s"} • Tap an option to vote` })
                    ]
                });
            } catch {}
        }
        const parsed = parseMediaMessage(rawText);
        if (!parsed) {
            if (isJumboEmojiMessage(rawText)) {
                return _jsx("span", {
                    style: { fontSize: "44px", lineHeight: 1.15, display: "inline-block", padding: "2px 0" },
                    children: rawText
                });
            }
            return rawText;
        }
        return _jsxs("div", {
            style: { display: "flex", flexDirection: "column", gap: "6px" },
            children: [
                parsed.mediaType === "sticker" && _jsxs("div", {
                    style: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "4px" },
                    children: [
                        _jsx("img", {
                            src: parsed.mediaUrl,
                            alt: "Sticker",
                            style: {
                                width: "146px",
                                height: "146px",
                                objectFit: "contain",
                                borderRadius: "16px",
                                display: "block",
                                filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.38))"
                            }
                        }),
                        _jsx("button", {
                            type: "button",
                            className: "ghost xs",
                            onClick: (ev) => {
                                ev.stopPropagation();
                                saveStickerToTray(parsed.mediaUrl, "Saved Chat Sticker");
                                setToast({ type: "success", message: "⭐ Sticker saved to your Sticker tray!" });
                            },
                            style: { fontSize: "10px", padding: "2px 7px", borderRadius: "999px", opacity: 0.78 },
                            children: "⭐ Save Sticker"
                        })
                    ]
                }),
                parsed.mediaType === "image" && _jsx("img", {
                    src: parsed.mediaUrl,
                    alt: parsed.caption || "Chat photo",
                    onClick: (ev) => { ev.stopPropagation(); setZoomImageUrl(parsed.mediaUrl); },
                    style: {
                        maxWidth: "min(250px, 68vw)",
                        maxHeight: "260px",
                        borderRadius: "10px",
                        objectFit: "cover",
                        cursor: "zoom-in",
                        display: "block",
                        border: "1px solid rgba(255,255,255,0.12)"
                    }
                }),
                parsed.mediaType === "audio" && _jsx(VoiceNotePlayer, {
                    src: parsed.mediaUrl,
                    initialDuration: 0
                }),
                (parsed.mediaType === "video" || parsed.mediaType === "video_muted") && _jsx(ChatVideoPlayer, {
                    src: parsed.mediaUrl,
                    muted: parsed.mediaType === "video_muted"
                }),
                parsed.caption && _jsx("span", { children: parsed.caption })
            ]
        });
    };

    const sendMessage = async () => {
        const outgoingText = text.trim();
        if (!outgoingText || sending)
            return;
        if (!myUid || !conversationReady) {
            setToast({ type: "error", message: "This conversation is not ready yet. Please try again." });
            return;
        }
        if (outgoingText.length > 4000) {
            setToast({ type: "error", message: "Messages are limited to 4,000 characters." });
            return;
        }
        if (chatBlocked) {
            setToast({ type: "info", message: iBlocked ? "Unblock this user before sending." : "You cannot send messages in this blocked chat." });
            return;
        }
        setSending(true);
        try {
            const participantsList = conversationStateRef.current?.participants || [myUid, otherUser?.uid].filter(Boolean);
            const peerKey = isGroup ? null : (otherUser?.publicKey || otherUserRef.current?.publicKey || null);
            const payloadToSend = burnMode ? `🔥BURN1:${outgoingText}` : outgoingText;
            const encryptedOutgoing = await encryptChatPayload(payloadToSend, {
                conversationId: id,
                participants: participantsList,
                peerPublicKeyJwk: peerKey,
            });
            const messageRef = doc(collection(db, "messages"));
            const conversationRef = doc(db, "conversations", id);
            const batch = writeBatch(db);
            batch.set(messageRef, {
                conversationId: id,
                senderId: myUid,
                text: encryptedOutgoing,
                replyTo: replyTarget
                    ? { messageId: replyTarget.id, senderId: replyTarget.senderId }
                    : null,
                createdAt: serverTimestamp(),
                expiresAt: getMessageExpiry(),
                deletedFor: [],
                reactions: {},
                editedAt: null,
                unsent: false,
            });
            const conversationPatch = {
                lastMessage: encryptedOutgoing,
                lastMessageAt: serverTimestamp(),
                lastMessageId: messageRef.id,
                lastSenderId: myUid,
                [`readAt.${myUid}`]: serverTimestamp(),
            };
            conversationStateRef.current?.participants?.forEach((uid) => {
                if (uid !== myUid)
                    conversationPatch[`unread.${uid}`] = increment(1);
            });
            batch.update(conversationRef, conversationPatch);
            await withTimeout(batch.commit(), 7000, "message send");
            patchLocalMessage(messageRef.id, { _pending: false });
            try {
                if (myTypingRef)
                    await deleteDoc(myTypingRef);
            }
            catch { /* ignore */ }
            setText("");
            setBurnMode(false);
            setReplyTarget(null);
            setTimeout(() => inputRef.current?.focus(), 10);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Failed to send. Please try again." });
        }
        finally {
            setSending(false);
            setTimeout(() => inputRef.current?.focus(), 30);
        }
    };
    const patchLocalMessage = (messageId, patch) => {
        setMessages((arr) => arr.map((m) => (m.id === messageId ? { ...m, ...patch } : m)));
    };
    const canModifyMessage = (message) => {
        if (!message || message.senderId !== myUid || message.unsent)
            return false;
        const createdMs = toMs(message.createdAt);
        return Boolean(createdMs && Date.now() - createdMs <= EDIT_WINDOW_MS);
    };
    const requestDelete = (messageId, mode) => {
        setOpenMenuId(null);
        setPendingDelete({ messageId, mode });
    };
    const confirmDelete = async () => {
        if (!pendingDelete)
            return;
        const { messageId, mode } = pendingDelete;
        try {
            if (mode === "unsend") {
                const isLatest = conversationStateRef.current?.lastMessageId === messageId;
                const batch = writeBatch(db);
                batch.update(doc(db, "messages", messageId), {
                    text: "",
                    unsent: true,
                    unsentAt: serverTimestamp(),
                });
                if (isLatest) {
                    batch.update(doc(db, "conversations", id), {
                        lastMessage: "Message unsent",
                        lastMessageAt: serverTimestamp(),
                        lastSenderId: myUid,
                    });
                }
                await withTimeout(batch.commit(), 7000, "message send");
                patchLocalMessage(messageId, { text: "", unsent: true, unsentAt: Timestamp.now() });
                setToast({ type: "info", message: "Message unsent." });
            }
            else {
                await updateDoc(doc(db, "messages", messageId), { deletedFor: arrayUnion(myUid) });
                const msg = allMessages.find((m) => m.id === messageId);
                patchLocalMessage(messageId, { deletedFor: [...(msg?.deletedFor || []), myUid] });
                setToast({ type: "info", message: "Message deleted for you." });
            }
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not update message." });
        }
        setPendingDelete(null);
    };
    const startEdit = (message) => {
        closeMessageMenu();
        setEditTarget(message);
        setEditText(message.text || "");
    };
    const startReply = (message) => {
        if (chatBlocked) {
            setToast({ type: "info", message: "Unblock this chat before replying." });
            return;
        }
        closeMessageMenu();
        setReplyTarget(message);
        window.setTimeout(() => inputRef.current?.focus(), 0);
    };
    const getSenderName = (senderId) => {
        if (senderId === myUid)
            return "You";
        if (isGroup)
            return memberProfiles[senderId]?.nickname || "Unknown member";
        return otherUser?.nickname || "Unknown user";
    };
    const scrollToMessage = (messageId) => {
        const element = document.getElementById(`message-${messageId}`);
        if (!element) {
            setToast({ type: "info", message: "The original message is no longer available in this chat." });
            return;
        }
        element.scrollIntoView({ behavior: "smooth", block: "center" });
        setHighlightedMessageId(messageId);
        if (highlightTimerRef.current)
            clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = window.setTimeout(() => setHighlightedMessageId(null), 1600);
    };
    const saveEdit = async () => {
        const trimmed = editText.trim();
        if (!editTarget || !trimmed)
            return;
        setSavingEdit(true);
        try {
            const participantsList = conversationStateRef.current?.participants || [myUid, otherUser?.uid].filter(Boolean);
            const peerKey = isGroup ? null : (otherUser?.publicKey || otherUserRef.current?.publicKey || null);
            const encryptedEdit = await encryptChatPayload(trimmed, {
                conversationId: id,
                participants: participantsList,
                peerPublicKeyJwk: peerKey,
            });
            const shouldUpdatePreview = (conversationStateRef.current?.lastMessageId === editTarget.id
                || (!conversationStateRef.current?.lastMessageId
                    && conversationStateRef.current?.lastSenderId === myUid
                    && (conversationStateRef.current?.lastMessage === editTarget.rawCiphertext || conversationStateRef.current?.lastMessage === editTarget.text)));
            const batch = writeBatch(db);
            batch.update(doc(db, "messages", editTarget.id), {
                text: encryptedEdit,
                editedAt: serverTimestamp(),
            });
            if (shouldUpdatePreview) {
                batch.update(doc(db, "conversations", id), { lastMessage: encryptedEdit });
            }
            await withTimeout(batch.commit(), 7000, "message send");
            patchLocalMessage(editTarget.id, { text: trimmed, rawCiphertext: encryptedEdit, e2ee: true, editedAt: Timestamp.now() });
            setToast({ type: "success", message: "Message edited." });
            setEditTarget(null);
            setEditText("");
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not edit message. The 15-minute window may have ended." });
        }
        setSavingEdit(false);
    };
    const reactToMessage = async (messageId, emoji) => {
        if (!ALLOWED_REACTIONS.has(emoji))
            return;
        try {
            await updateDoc(doc(db, "messages", messageId), {
                [`reactions.${myUid}`]: emoji,
            });
            const msg = allMessages.find((m) => m.id === messageId);
            patchLocalMessage(messageId, {
                reactions: { ...(msg?.reactions || {}), [myUid]: emoji },
            });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not react to message." });
        }
    };
    const confirmBlockChange = async () => {
        if (!pendingBlock || !myUid || isGroup)
            return;
        try {
            await updateDoc(doc(db, "conversations", id), {
                blockedBy: pendingBlock === "block" ? arrayUnion(myUid) : arrayRemove(myUid),
            });
            setToast({
                type: pendingBlock === "block" ? "info" : "success",
                message: pendingBlock === "block" ? "User blocked for this chat." : "User unblocked.",
            });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not update block status." });
        }
        setPendingBlock(null);
    };
    // Derive live WhatsApp-style group state (combines Firestore document + encrypted ⚙️GCFG1 packets)
    const syncedGroupConfig = useMemo(() => {
        const cfg = {
            ownerUid: conversation?.createdBy || "",
            description: conversation?.description || "",
            onlyAdminsCanSend: Boolean(conversation?.onlyAdminsCanSend),
            onlyAdminsCanEditInfo: conversation?.onlyAdminsCanEditInfo !== false,
            onlyAdminsCanAddMembers: conversation?.onlyAdminsCanAddMembers !== false,
            extraAdmins: [],
            dismissedAdmins: [],
            leftMembers: []
        };
        allMessages.forEach((m) => {
            if (typeof m.text === "string" && m.text.startsWith("⚙️GCFG1:")) {
                try {
                    const patch = JSON.parse(m.text.slice("⚙️GCFG1:".length));
                    if (patch.ownerUid) cfg.ownerUid = patch.ownerUid;
                    if (patch.description !== undefined) cfg.description = patch.description;
                    if (typeof patch.onlyAdminsCanSend === "boolean") cfg.onlyAdminsCanSend = patch.onlyAdminsCanSend;
                    if (typeof patch.onlyAdminsCanEditInfo === "boolean") cfg.onlyAdminsCanEditInfo = patch.onlyAdminsCanEditInfo;
                    if (typeof patch.onlyAdminsCanAddMembers === "boolean") cfg.onlyAdminsCanAddMembers = patch.onlyAdminsCanAddMembers;
                } catch {}
            }
        });
        return cfg;
    }, [conversation, allMessages]);

    const effectiveGroupOwnerUid = syncedGroupConfig.ownerUid || conversation?.createdBy || admins[0] || participants[0] || "";
    const isGroupOwner = isGroup && Boolean(myUid && effectiveGroupOwnerUid === myUid);
    const effectiveIsGroupAdmin = isGroup && Boolean(myUid && (admins.includes(myUid) || isGroupOwner));
    const canEditGroupInfo = isGroup && (effectiveIsGroupAdmin || !syncedGroupConfig.onlyAdminsCanEditInfo);
    const canAddGroupMembers = isGroup && (effectiveIsGroupAdmin || !syncedGroupConfig.onlyAdminsCanAddMembers);
    const groupSendRestricted = isGroup && syncedGroupConfig.onlyAdminsCanSend && !effectiveIsGroupAdmin;

    const broadcastGroupConfigPatch = async (patch, systemNotice = "") => {
        try {
            await sendEncryptedPacket("⚙️GCFG1:" + JSON.stringify(patch));
            if (systemNotice) {
                await sendEncryptedPacket(systemNotice);
            }
        } catch {}
    };

    const saveGroupName = async () => {
        const name = groupNameDraft.trim();
        if (!canEditGroupInfo || name.length < 3)
            return;
        setGroupBusy(true);
        try {
            await updateDoc(doc(db, "conversations", id), { name });
            setToast({ type: "success", message: "Group renamed." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not rename group." });
        }
        setGroupBusy(false);
    };

    const saveGroupDescriptionAndRules = async (patchRules = {}) => {
        if (!canEditGroupInfo) return;
        setGroupBusy(true);
        const nextDesc = patchRules.description !== undefined ? patchRules.description : String(groupDescDraft || "").trim().slice(0, 400);
        const nextSend = patchRules.onlyAdminsCanSend !== undefined ? patchRules.onlyAdminsCanSend : syncedGroupConfig.onlyAdminsCanSend;
        const nextEdit = patchRules.onlyAdminsCanEditInfo !== undefined ? patchRules.onlyAdminsCanEditInfo : syncedGroupConfig.onlyAdminsCanEditInfo;
        const nextAdd = patchRules.onlyAdminsCanAddMembers !== undefined ? patchRules.onlyAdminsCanAddMembers : syncedGroupConfig.onlyAdminsCanAddMembers;
        try {
            await updateDoc(doc(db, "conversations", id), {
                description: nextDesc,
                onlyAdminsCanSend: nextSend,
                onlyAdminsCanEditInfo: nextEdit,
                onlyAdminsCanAddMembers: nextAdd,
            }).catch(() => {});
            await broadcastGroupConfigPatch({
                description: nextDesc,
                onlyAdminsCanSend: nextSend,
                onlyAdminsCanEditInfo: nextEdit,
                onlyAdminsCanAddMembers: nextAdd,
            });
            setGroupRulesSavedOnce(true);
            setToast({ type: "success", message: "🛡️ WhatsApp Group Rules & Permissions updated!" });
        } catch {
            setToast({ type: "error", message: "Could not save group rules." });
        }
        setGroupBusy(false);
    };

    const promoteGroupAdmin = async (targetUid) => {
        if (!effectiveIsGroupAdmin || !targetUid) return;
        setGroupBusy(true);
        try {
            await updateDoc(doc(db, "conversations", id), {
                admins: arrayUnion(targetUid)
            });
            const targetName = memberProfiles[targetUid]?.nickname || "Member";
            setToast({ type: "success", message: `🛡️ ${targetName} is now a Group Admin.` });
        } catch {
            setToast({ type: "error", message: "Could not promote member to admin." });
        }
        setGroupBusy(false);
    };

    const dismissGroupAdmin = async (targetUid) => {
        if (!effectiveIsGroupAdmin || !targetUid || targetUid === effectiveGroupOwnerUid) {
            setToast({ type: "error", message: "The Group Owner cannot be dismissed as admin." });
            return;
        }
        setGroupBusy(true);
        try {
            await updateDoc(doc(db, "conversations", id), {
                admins: arrayRemove(targetUid)
            });
            const targetName = memberProfiles[targetUid]?.nickname || "Member";
            setToast({ type: "info", message: `${targetName} dismissed as Group Admin.` });
        } catch {
            setToast({ type: "error", message: "Could not dismiss admin." });
        }
        setGroupBusy(false);
    };

    const transferGroupOwnership = async (targetUid) => {
        if (!isGroupOwner || !targetUid || targetUid === myUid) return;
        setGroupBusy(true);
        try {
            const targetName = memberProfiles[targetUid]?.nickname || memberProfiles[targetUid]?.skid || "Member";
            // Ensure new owner is in admins array
            await updateDoc(doc(db, "conversations", id), {
                admins: arrayUnion(targetUid)
            }).catch(() => {});
            await updateDoc(doc(db, "conversations", id), {
                createdBy: targetUid,
                admins: arrayUnion(targetUid)
            }).catch(() => {});
            await broadcastGroupConfigPatch(
                { ownerUid: targetUid },
                `👑 Group ownership transferred to ${targetName}.`
            );
            setToast({ type: "success", message: `👑 Ownership transferred to ${targetName}!` });
        } catch {
            setToast({ type: "error", message: "Could not transfer group ownership." });
        }
        setGroupBusy(false);
    };

    const chooseGroupPhoto = async (file) => {
        if (!file || !canEditGroupInfo)
            return;
        setGroupPhotoBusy(true);
        try {
            const compressed = await compressAvatar(file, { maxSize: 192, maxBytes: 80000 });
            setGroupPhotoDraft(compressed);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: err.message || "Could not prepare group picture." });
        }
        setGroupPhotoBusy(false);
    };

    const saveGroupPhoto = async () => {
        if (!canEditGroupInfo)
            return;
        setGroupPhotoBusy(true);
        try {
            await updateDoc(doc(db, "conversations", id), { photoURL: groupPhotoDraft || "" });
            setToast({ type: "success", message: groupPhotoDraft ? "Group picture updated." : "Group picture removed." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not update group picture." });
        }
        setGroupPhotoBusy(false);
    };

    const addGroupMember = async () => {
        const skid = normalizeSkId(groupAddSkId);
        setGroupAddSkId(skid || "SK-");
        if (!canAddGroupMembers || !skid || skid === "SK-")
            return;
        if (!isValidSkId(skid)) {
            setToast({ type: "error", message: "SK-ID must look like SK-ABC123." });
            return;
        }
        setGroupBusy(true);
        try {
            const skidSnap = await getDoc(doc(db, "skids", skid));
            if (!skidSnap.exists()) {
                setToast({ type: "error", message: "No user found with that SK-ID." });
                setGroupBusy(false);
                return;
            }
            const uid = skidSnap.data().uid;
            const memberSnap = await getDoc(doc(db, "users", uid));
            if (!memberSnap.exists()) {
                setToast({ type: "error", message: "That profile no longer exists." });
                setGroupBusy(false);
                return;
            }
            if (participants.includes(uid)) {
                setToast({ type: "info", message: "That user is already in this group." });
                setGroupBusy(false);
                return;
            }
            if (participants.length >= 30) {
                setToast({ type: "error", message: "Groups are limited to 30 members." });
                setGroupBusy(false);
                return;
            }
            await updateDoc(doc(db, "conversations", id), {
                participants: arrayUnion(uid),
                [`unread.${uid}`]: 0,
                [`readAt.${uid}`]: null,
                [`clearedAt.${uid}`]: null,
            });
            setGroupAddSkId("SK-");
            setToast({ type: "success", message: "Member added." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not add member." });
        }
        setGroupBusy(false);
    };

    const removeGroupMember = async (uid) => {
        if (!effectiveIsGroupAdmin || uid === myUid || uid === effectiveGroupOwnerUid)
            return;
        setGroupBusy(true);
        try {
            await updateDoc(doc(db, "conversations", id), {
                participants: arrayRemove(uid),
                admins: arrayRemove(uid),
                [`unread.${uid}`]: deleteField(),
                [`readAt.${uid}`]: deleteField(),
                [`clearedAt.${uid}`]: deleteField(),
            });
            setToast({ type: "info", message: "Member removed." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not remove member." });
        }
        setGroupBusy(false);
    };

    const leaveGroup = async () => {
        if (!isGroup || !myUid)
            return;
        setGroupBusy(true);
        try {
            const remainingParticipants = participants.filter((u) => u !== myUid);
            const remainingAdmins = admins.filter((u) => u !== myUid);
            const nextAdmins = remainingAdmins.length > 0
                ? remainingAdmins
                : (remainingParticipants.length > 0 ? [remainingParticipants[0]] : []);
            const nextOwner = (effectiveGroupOwnerUid === myUid || !remainingParticipants.includes(effectiveGroupOwnerUid))
                ? (nextAdmins[0] || remainingParticipants[0] || "")
                : effectiveGroupOwnerUid;

            if (effectiveGroupOwnerUid === myUid && nextOwner) {
                const nextOwnerName = memberProfiles[nextOwner]?.nickname || "Admin";
                await updateDoc(doc(db, "conversations", id), {
                    admins: arrayUnion(nextOwner)
                }).catch(() => {});
                await broadcastGroupConfigPatch(
                    { ownerUid: nextOwner },
                    `👑 ${myProfile?.nickname || "Group Owner"} left the group. Ownership automatically transferred to ${nextOwnerName}.`
                );
            }

            try {
                await updateDoc(doc(db, "conversations", id), {
                    ...(nextOwner ? { createdBy: nextOwner } : {}),
                    participants: remainingParticipants,
                    admins: nextAdmins,
                    hiddenFor: arrayUnion(myUid),
                    [`unread.${myUid}`]: deleteField(),
                    [`readAt.${myUid}`]: deleteField(),
                    [`clearedAt.${myUid}`]: deleteField(),
                });
            } catch {
                // Fallback if deployed firestore.rules still enforces original createdBy in participants
                await updateDoc(doc(db, "conversations", id), {
                    hiddenFor: arrayUnion(myUid),
                });
            }
            navigate("/chat");
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not leave group." });
        }
        setGroupBusy(false);
    };
    const submitReport = async (reason, note) => {
        setSubmittingReport(true);
        try {
            const reportedMessage = reportTarget?.messageId
                ? allMessages.find((message) => message.id === reportTarget.messageId)
                : null;
            const reportedMessageProfile = reportedMessage
                ? (memberProfilesRef.current[reportedMessage.senderId] || (reportedMessage.senderId === otherUserRef.current?.uid ? otherUserRef.current : null))
                : null;
            const reportedUid = reportTarget === "user"
                ? (otherUserRef.current?.uid || null)
                : (reportedMessage?.senderId || null);
            const reportedSkid = reportTarget === "user"
                ? (otherUserRef.current?.skid || null)
                : (reportedMessageProfile?.skid || (isGroup ? conversationStateRef.current?.name || "Group" : null));
            const last5Active = visibleMessages
                .filter((m) => !m.unsent && !(Array.isArray(m.deletedFor) && m.deletedFor.includes(myUid)))
                .slice(-5)
                .map((m) => {
                    const senderLabel = m.senderId === myUid
                        ? `${myProfile?.nickname || "Reporter"} (${myProfile?.skid || "You"})`
                        : `${getSenderName(m.senderId)} (${otherUserRef.current?.skid || ""})`;
                    const parsedM = parseMediaMessage(m.text);
                    const contentSummary = parsedM
                        ? `[${parsedM.mediaType.toUpperCase()}] ${parsedM.caption || ""}`.trim()
                        : (m.text || "");
                    return `[${formatMessageDateTime(m.createdAt)}] ${senderLabel}: ${contentSummary.slice(0, 120)}`;
                });
            const combinedNote = [
                (note || "").trim(),
                last5Active.length > 0 ? `--- LAST ${last5Active.length} ACTIVE MESSAGES ---\n${last5Active.join("\n")}` : ""
            ].filter(Boolean).join("\n\n").slice(0, 990);

            await addDoc(collection(db, "reports"), {
                reporterId: myUid,
                reporterSkid: myProfile?.skid || "",
                reportedUid,
                reportedSkid,
                conversationId: id,
                messageId: reportTarget?.messageId || null,
                reason,
                note: combinedNote,
                status: "pending",
                actionTaken: "",
                reviewedAt: null,
                reviewedBy: null,
                createdAt: serverTimestamp(),
            });
            setToast({ type: "success", message: "Report submitted. Our team will review it." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not submit report. Please try again." });
        }
        setSubmittingReport(false);
        setReportTarget(null);
    };
    const isDeletedForEveryone = (m) => Boolean(conversation?.participants?.length) &&
        conversation.participants.every((p) => m.deletedFor?.includes(p));
    const seenText = (msg) => {
        if (msg.senderId !== myUid)
            return "";
        const createdMs = toMs(msg.createdAt);
        if (!createdMs)
            return "Sent";
        if (isGroup) {
            const seenTimes = participants
                .filter((uid) => uid !== myUid)
                .map((uid) => toMs(conversation?.readAt?.[uid]))
                .filter((readMs) => readMs >= createdMs);
            if (seenTimes.length === 0)
                return "Sent";
            const latestSeenMs = Math.max(...seenTimes);
            return `Seen by ${seenTimes.length} · latest ${formatMessageDateTime(latestSeenMs)}`;
        }
        const readMs = toMs(conversation?.readAt?.[otherUid]);
        return readMs && readMs >= createdMs
            ? `Seen ${formatMessageDateTime(readMs)}`
            : "Sent";
    };
    const clearedAtMs = toMs(conversation?.clearedAt?.[myUid]);
    const cleanSearch = String(searchQuery || "").trim().toLowerCase();

    // v14.11.20: Messages never expire by time. Only photos & videos expire when exceeding the 25 MB per-chat media cap.
    const visibleMessages = allMessages.filter((m) => {
        if (typeof m.text === "string" && (m.text.startsWith("📊VOTE1:") || m.text.startsWith("⚙️GCFG1:"))) return false;
        if (revealedBurns[m.id] === 0) return false;
        const createdMs = toMs(m.createdAt);
        const afterMyClear = !clearedAtMs || !createdMs || createdMs > clearedAtMs;
        const visibleForMe = isDeletedForEveryone(m) || !m.deletedFor?.includes(myUid);
        if (!(afterMyClear && visibleForMe)) return false;
        if (cleanSearch) {
            return formatHumanReplyPreview(m.text || "").toLowerCase().includes(cleanSearch) || String(m.text || "").toLowerCase().includes(cleanSearch);
        }
        return true;
    });

    // Calculate total chat photo & video footprint & automatically expire oldest photo/video when exceeding 25 MB per chat
    const chatMediaQuota = useMemo(() => evaluateChatMediaQuota(allMessages, myUid, MAX_CHAT_MEDIA_BYTES), [allMessages, myUid]);
    const chatMediaBytes = chatMediaQuota.totalBytes;

    useEffect(() => {
        if (!myUid || !chatMediaQuota.overQuota || chatMediaQuota.evictedMessages.length === 0) return;
        for (const oldMsg of chatMediaQuota.evictedMessages) {
            const parsedOld = parseMediaMessage(oldMsg.text || "");
            if (parsedOld?.mediaUrl && oldMsg.senderId === myUid) {
                deleteRemoteMediaIfNeeded(parsedOld.mediaUrl).catch(() => {});
            }
            patchLocalMessage(oldMsg.id, { deletedFor: [...(oldMsg.deletedFor || []), myUid] });
            updateDoc(doc(db, "messages", oldMsg.id), {
                deletedFor: arrayUnion(myUid)
            }).catch(() => {});
        }
        setToast({ type: "info", message: "🧹 Chat photos & videos exceeded 25 MB — oldest photo/video files expired." });
    }, [chatMediaQuota, myUid]);
    useEffect(() => {
        didInitialScrollRef.current = false;
        lastVisibleCountRef.current = 0;
        setReplyTarget(null);
        setHighlightedMessageId(null);
    }, [id]);
    useLayoutEffect(() => {
        if (loading)
            return undefined;
        const el = scrollRef.current;
        if (!el)
            return undefined;
        const count = visibleMessages.length;
        const firstOpen = !didInitialScrollRef.current;
        const newMessageAdded = count > lastVisibleCountRef.current;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        const nearBottom = distanceFromBottom < 180;
        lastVisibleCountRef.current = count;
        if (!firstOpen && !(newMessageAdded && nearBottom))
            return undefined;
        const scrollToNewest = () => {
            const box = scrollRef.current;
            if (!box)
                return;
            box.scrollTop = box.scrollHeight;
        };
        // The first render used to run while the loading screen was still mounted,
        // leaving the chat at the oldest message. Scroll after the real message
        // container exists, then repeat once after layout/font settling.
        scrollToNewest();
        const frame = requestAnimationFrame(scrollToNewest);
        const timer = window.setTimeout(scrollToNewest, 80);
        didInitialScrollRef.current = true;
        return () => {
            cancelAnimationFrame(frame);
            window.clearTimeout(timer);
        };
    }, [id, loading, visibleMessages.length]);
    const openE2eeModal = async () => {
        setShowE2eeModal(true);
        try {
            const pair = await getOrGenerateKeyPair().catch(() => null);
            const myFp = await getKeyFingerprint(pair?.publicKeyJwk || myProfile?.publicKey, myUid);
            const peerFp = isGroup
                ? await getKeyFingerprint(null, `group-${id}`)
                : await getKeyFingerprint(otherUser?.publicKey, otherUser?.uid || id);
            const latestEncrypted = [...visibleMessages].reverse().find((m) => m.rawCiphertext && isEncryptedEnvelope(m.rawCiphertext));
            let sampleCipher = latestEncrypted?.rawCiphertext || "";
            if (!sampleCipher) {
                sampleCipher = await encryptChatPayload("Silent Key End-to-End Encrypted Verification Packet", {
                    conversationId: id,
                    participants: conversationStateRef.current?.participants || [myUid, otherUser?.uid].filter(Boolean),
                    peerPublicKeyJwk: isGroup ? null : (otherUser?.publicKey || null),
                });
            }
            setE2eeInfo({ myFp, peerFp, sampleCipher });
        } catch (e) {
            console.warn("E2EE info error:", e);
        }
    };
    const exportChatTranscript = () => {
        if (!visibleMessages || visibleMessages.length === 0) {
            setToast({ type: "info", message: "No messages to export yet." });
            return;
        }
        const lines = [
            "==================================================",
            "Silent Key Chat Backup",
            `Chat: ${headerTitle || "Conversation"}`,
            `Exported: ${new Date().toLocaleString()}`,
            "Notice: Text messages never expire on Silent Key. Photos & videos only expire after the 25 MB per-chat limit.",
            "==================================================\n"
        ];
        visibleMessages.forEach((m) => {
            const timeStr = formatMessageDateTime(m.createdAt);
            const senderName = m.senderId === myUid ? "You" : (headerTitle || "Contact");
            const text = m.unsent ? "[Message unsent]" : (m.text || "");
            lines.push(`[${timeStr}] ${senderName}: ${text}`);
        });
        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        const safeTitle = (headerTitle || "Chat").replace(/[^a-zA-Z0-9_-]/g, "_");
        link.download = `SilentKey_${safeTitle}_${new Date().toISOString().slice(0, 10)}.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
        setToast({ type: "success", message: "Chat transcript exported!" });
    };
    const openGroupInfo = () => {
        setGroupPhotoDraft(conversation?.photoURL || "");
        setGroupDescDraft(syncedGroupConfig.description || "");
        setGroupInfoOpen(true);
    };
    const closeGroupInfo = () => {
        if (groupBusy || groupPhotoBusy)
            return;
        setGroupPhotoDraft(conversation?.photoURL || "");
        setGroupInfoOpen(false);
    };
    if (loadError) {
        return (_jsx("div", { className: "page", children: _jsxs("div", { className: "load-error-box", children: [_jsx("div", { className: "load-error-icon", children: "\u26A0\uFE0F" }), _jsx("div", { className: "load-error-title", children: "Couldn't load this conversation" }), _jsx("div", { className: "load-error-body", children: "This is usually a brief connection hiccup. Try again, or go back to your chats." }), _jsxs("div", { className: "load-error-actions", children: [_jsx("button", { onClick: () => setLoadAttempt((n) => n + 1), children: "Retry" }), _jsx("button", { className: "ghost", onClick: () => navigate("/chat"), children: "Back to Chats" })] })] }) }));
    }
    if (loading)
        return _jsx("div", { className: "loading-center loading-full", children: _jsx("div", { className: "spinner" }) });
    const headerTitle = isGroup ? (conversation?.name || "Group") : (otherUser ? getEffectiveNickname(otherUser, otherUser.nickname) : "Chat");
    const headerSub = isGroup
        ? (typingUser && !chatBlocked ? "someone is typing…" : `${participants.length} members`)
        : (typingUser && !chatBlocked ? "typing…" : otherUser?.skid);
    return (_jsxs("div", { className: "conv-shell", style: { position: "relative" }, children: [
        chatWallpaper?.url && _jsx("div", {
            className: "conv-custom-bg",
            style: {
                position: "absolute",
                inset: 0,
                backgroundImage: "url(\"" + chatWallpaper.url + "\")",
                backgroundSize: "cover",
                backgroundPosition: "center",
                backgroundRepeat: "no-repeat",
                opacity: chatWallpaper.opacity !== undefined ? chatWallpaper.opacity : 0.35,
                filter: chatWallpaper.blur ? "blur(" + chatWallpaper.blur + "px)" : "none",
                pointerEvents: "none",
                zIndex: 0,
            }
        }),
        _jsxs("div", { className: "conv-header", style: { position: "relative", zIndex: 1 }, children: [_jsx("button", { className: "icon-btn conv-back", onClick: () => navigate("/chat"), title: "Back", children: "\u2190" }), isGroup ? (_jsxs(_Fragment, { children: [_jsx(Avatar, { photoURL: conversation?.photoURL || "", nickname: headerTitle, size: 40 }), _jsxs("div", { className: "conv-header-info", onClick: openGroupInfo, children: [_jsx("div", { className: "conv-header-name", children: headerTitle }), _jsx("div", { className: "conv-header-sub", children: headerSub })] })] })) : otherUser && (_jsxs(_Fragment, { children: [_jsx(Avatar, { photoURL: otherUser.photoURL, nickname: otherUser.nickname, size: 40, online: isActiveNow(otherUser) }), _jsxs("div", { className: "conv-header-info", onClick: () => setShowChatInfoMenu(true), style: { cursor: "pointer", minWidth: 0, flex: 1 }, children: [_jsx("div", { className: "conv-header-name", style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: headerTitle }), _jsxs("div", { className: "conv-header-sub", style: { display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: [_jsx("span", { children: headerSub }), _jsx("span", { style: { color: "#34d399", fontSize: "11px", fontWeight: 600 }, children: "• 🔒 E2EE" })] })] })] })), _jsxs("div", { className: "conv-header-actions", children: [
                    _jsx("button", {
                        type: "button",
                        className: "conv-call-trigger-btn",
                        onClick: () => { setCallTypeSelected(""); setShowCallModal(true); },
                        title: "Voice or Video Call",
                        children: "📞"
                    }),
                    _jsxs("button", {
                        type: "button",
                        className: "conv-info-trigger-btn",
                        onClick: () => setShowChatInfoMenu(true),
                        title: "Chat Info & Options",
                        "aria-label": "Chat Info & Options",
                        style: {
                            height: "36px",
                            padding: "0 12px",
                            borderRadius: "999px",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "5px",
                            background: "rgba(16, 185, 129, 0.16)",
                            border: "1px solid rgba(52, 211, 153, 0.45)",
                            color: "#34d399",
                            fontSize: "13px",
                            fontWeight: 700,
                            flexShrink: 0,
                            cursor: "pointer",
                            whiteSpace: "nowrap"
                        },
                        children: [
                            _jsx("span", { style: { fontSize: "15px", lineHeight: 1 }, children: "ⓘ" }),
                            _jsx("span", { children: "Info" })
                        ]
                    })
                ] })] }),
        _jsx(VoiceCallBanner, {
            callState,
            isGroup,
            callMedium,
            isVideoCall,
            peerName: headerTitle,
            incomingCallerName,
            isMuted: isCallMuted,
            isCameraOff,
            isScreenSharing,
            ringMuted,
            isFullScreen: isCallFullScreen,
            onToggleFullScreen: setCallFullScreen,
            callSeconds,
            activeParticipants: callActiveParticipants,
            participantNames: callParticipantNames,
            remoteAudioRef,
            localVideoRef,
            remoteVideoRef,
            onAccept: acceptVoiceCall,
            onDecline: declineVoiceCall,
            onEnd: endVoiceCall,
            onToggleMute: toggleCallMute,
            onToggleCamera: toggleCallCamera,
            onFlipCamera: flipCallCamera,
            onToggleScreenShare: toggleCallScreenShare,
            onMuteIncomingRing: muteIncomingRing
        }),
        showSearchBar && (_jsxs("div", {
            className: "conv-search-bar",
            children: [
                _jsx("input", {
                    value: searchQuery,
                    onChange: (e) => setSearchQuery(e.target.value),
                    placeholder: "Search decrypted messages in this chat…",
                    autoFocus: true
                }),
                _jsx("span", { className: "conv-search-count", children: cleanSearch ? `${visibleMessages.length} match${visibleMessages.length === 1 ? "" : "es"}` : "" }),
                _jsx("button", { type: "button", className: "ghost xs", onClick: () => { setShowSearchBar(false); setSearchQuery(""); }, children: "Close" })
            ]
        })),
        isGroup && syncedGroupConfig.description && (_jsxs("div", {
            className: "conv-group-rules-bar",
            onClick: openGroupInfo,
            title: "Tap to view Group Info & Rules",
            children: [
                _jsx("strong", { children: "📋 Group Rules:" }),
                _jsx("span", { children: syncedGroupConfig.description })
            ]
        })),
        pinnedMessage && (_jsxs("div", {
            className: "conv-pinned-banner",
            onClick: () => scrollToMessage(pinnedMessage.id),
            children: [
                _jsxs("div", { className: "conv-pinned-copy", children: [
                    _jsx("strong", { children: "📌 Pinned Message" }),
                    _jsx("span", { children: pinnedMessage.text })
                ] }),
                _jsx("button", {
                    type: "button",
                    className: "icon-btn icon-sm",
                    title: "Unpin message",
                    onClick: (e) => {
                        e.stopPropagation();
                        setPinnedMessage(null);
                        try { localStorage.removeItem(`silentKeyPinned_${id}`); } catch {}
                    },
                    children: "×"
                })
            ]
        })), chatBlocked && (_jsx("div", { className: `conv-block-banner ${iBlocked ? "mine" : "theirs"}`, children: iBlocked ? "You blocked this user. Unblock to send messages again." : "This chat is blocked by the other user. You cannot send messages here." })), _jsxs("div", { className: "conv-messages", ref: scrollRef, onScroll: closeMessageMenu, children: [
                _jsx("button", {
                    type: "button",
                    className: "wa-e2ee-top-pill",
                    onClick: openE2eeModal,
                    children: "🔒 Messages are end-to-end encrypted. Only people in this chat can read or listen to them. Tap to verify."
                }),
                visibleMessages.length === 0 ? (_jsx("div", { className: "conv-empty", children: "No messages yet. Say hello \uD83D\uDC4B" })) : (visibleMessages.map((msg, msgIndex) => {
                    const mine = msg.senderId === myUid;
                    const deletedEverywhere = isDeletedForEveryone(msg);
                    const unsent = msg.unsent === true;
                    const canModify = canModifyMessage(msg);
                    const reactionEntries = msg.reactions && typeof msg.reactions === "object"
                        ? Object.entries(msg.reactions)
                            .filter(([, emoji]) => Boolean(emoji) && ALLOWED_REACTIONS.has(emoji))
                            .map(([uid, emoji]) => ({
                                uid,
                                emoji,
                                profile: memberProfiles[uid] || (uid === myUid ? myProfile : null),
                            }))
                        : [];
                    const reactions = reactionEntries.map(({ emoji }) => emoji);
                    const messageCreatedMs = toMs(msg.createdAt);
                    const seenMemberUids = isGroup && mine && messageCreatedMs
                        ? participants.filter((uid) => uid !== myUid && toMs(conversation?.readAt?.[uid]) >= messageCreatedMs)
                        : [];
                    const senderProfile = memberProfiles[msg.senderId];
                    const replyMessage = msg.replyTo?.messageId
                        ? allMessages.find((candidate) => candidate.id === msg.replyTo.messageId)
                        : null;
                    const replyCreatedMs = toMs(replyMessage?.createdAt);
                    const replyHiddenByClear = Boolean(clearedAtMs && replyCreatedMs && replyCreatedMs <= clearedAtMs);
                    const replyHiddenForMe = Boolean(replyMessage?.deletedFor?.includes(myUid));
                    const replyExpired = Boolean(replyMessage && isExpiredMessage(replyMessage));
                    const replyAvailable = Boolean(replyMessage && !replyHiddenByClear && !replyHiddenForMe && !replyExpired);
                    const replyLabel = msg.replyTo ? getSenderName(msg.replyTo.senderId) : "";
                    const replyText = !replyAvailable
                        ? "Original message unavailable"
                        : replyMessage.unsent
                            ? "Message unsent"
                            : formatHumanReplyPreview(replyMessage.text || "Message unavailable");
                    const prevMsg = msgIndex > 0 ? visibleMessages[msgIndex - 1] : null;
                    const curDateLabel = formatDateDividerLabel(msg.createdAt);
                    const prevDateLabel = prevMsg ? formatDateDividerLabel(prevMsg.createdAt) : "";
                    const showDateDivider = Boolean(curDateLabel && curDateLabel !== prevDateLabel);
                    return (_jsxs("div", { id: `message-${msg.id}`, className: `msg-row ${mine ? "mine" : "other"} ${highlightedMessageId === msg.id ? "msg-highlighted" : ""}`, children: [
                        showDateDivider && _jsx("div", { className: "wa-date-divider-wrap", children: _jsx("span", { className: "wa-date-divider-pill", children: curDateLabel }) }),
                        isGroup && !mine && senderProfile && _jsx("div", { className: "msg-sender-name", children: senderProfile.nickname }),
                        _jsxs("div", { className: "msg-bubble-wrap", children: [_jsxs("div", { className: `msg-bubble ${(deletedEverywhere || unsent) ? "deleted-msg" : ""}`, style: (!deletedEverywhere && !unsent && !msg.replyTo && (isJumboEmojiMessage(msg.text) || parseMediaMessage(msg.text)?.mediaType === "sticker")) ? { background: "transparent", border: "none", boxShadow: "none", padding: "2px 0" } : undefined, onClick: (event) => !(deletedEverywhere || unsent) && toggleMessageMenu(event, msg.id), children: [!deletedEverywhere && !unsent && msg.replyTo && (_jsxs("button", { type: "button", className: `msg-reply-preview ${replyAvailable ? "" : "unavailable"}`, onClick: (event) => {
                                                    event.stopPropagation();
                                                    if (replyAvailable) {
                                                        scrollToMessage(msg.replyTo.messageId);
                                                    }
                                                    else {
                                                        setToast({ type: "info", message: "The original message is no longer available." });
                                                    }
                                                }, "aria-disabled": !replyAvailable, title: replyAvailable ? "Jump to original message" : "Original message unavailable", children: [_jsxs("span", { className: "msg-reply-name", children: ["\u21A9 ", replyLabel] }), _jsx("span", { className: "msg-reply-text", children: replyText })] })), _jsx("span", { className: "msg-main-text", children: deletedEverywhere ? "This message was deleted" : unsent ? "This message was unsent" : renderMessageContent(msg.text, msg) }), !deletedEverywhere && !unsent && msg.editedAt && _jsx("span", { className: "msg-edited", children: " edited" }),
                                            !deletedEverywhere && _jsxs("span", {
                                                className: "wa-bubble-meta",
                                                children: [
                                                    msg.createdAt ? formatShortBubbleTime(msg.createdAt) : "Sending…",
                                                    mine && !unsent && (() => {
                                                        const isSendingNow = !msg.createdAt || Boolean(msg._pending);
                                                        const sTxt = seenText(msg);
                                                        const isSeenNow = !isSendingNow && String(sTxt).startsWith("Seen");
                                                        return _jsx("span", {
                                                            className: `wa-bubble-ticks ${isSeenNow ? "seen" : ""}`,
                                                            title: isSendingNow ? "Sending…" : sTxt,
                                                            children: isSendingNow ? " ✓" : (isSeenNow ? " ✓✓ Seen" : " ✓✓")
                                                        });
                                                    })()
                                                ]
                                            })] }), reactions.length > 0 && !deletedEverywhere && !unsent && (isGroup ? (_jsxs("div", { className: "msg-reactions-display msg-reactions-with-avatars", "aria-label": `${reactionEntries.length} reaction${reactionEntries.length === 1 ? "" : "s"}`, children: [reactionEntries.slice(0, 8).map(({ uid, emoji, profile }) => (_jsxs("span", { className: "msg-reaction-person", title: `${profile?.nickname || "Group member"} reacted ${emoji}`, children: [_jsx(Avatar, { photoURL: profile?.photoURL || "", nickname: profile?.nickname || "?", size: 22 }), _jsx("span", { className: "msg-reaction-emoji", children: emoji })] }, uid))), reactionEntries.length > 8 && _jsxs("span", { className: "msg-reaction-extra", title: `${reactionEntries.length - 8} more reactions`, children: ["+", reactionEntries.length - 8] })] })) : (_jsx("div", { className: "msg-reactions-display", children: reactions.slice(0, 6).map((emoji, idx) => _jsx("span", { children: emoji }, `${emoji}-${idx}`)) }))), !deletedEverywhere && !unsent && _jsx("button", {
                                        type: "button",
                                        className: "wa-hover-react-btn",
                                        title: "React or reply",
                                        onClick: (ev) => toggleMessageMenu(ev, msg.id),
                                        children: "😊"
                                    }),
                                    openMenuId === msg.id && !deletedEverywhere && !unsent && (_jsx(MessageMenu, { isMine: mine, canEdit: canModify, canUnsend: canModify || (isGroup && effectiveIsGroupAdmin && !unsent), isPinned: pinnedMessage?.id === msg.id, onShowMore: () => setMessageInfoTarget(msg), onReply: () => startReply(msg), onPin: () => handleTogglePin(msg), onForward: () => openForwardModal(msg), onCopy: () => { navigator.clipboard?.writeText(String(msg.text || "").replace(/^🔥BURN1:/, "")); setToast({ type: "success", message: "Message copied." }); }, onEdit: () => startEdit(msg), onUnsend: () => requestDelete(msg.id, "unsend"), onDeleteForMe: () => requestDelete(msg.id, "me"), onReact: (emoji) => reactToMessage(msg.id, emoji), anchorRect: menuAnchorRect, onReport: () => { closeMessageMenu(); setReportTarget({ messageId: msg.id }); }, onClose: closeMessageMenu }))] }), !deletedEverywhere && msg.createdAt && (_jsxs("div", { className: `msg-time ${isGroup && mine ? "msg-time-group" : ""}`, children: [formatMessageDateTime(msg.createdAt), mine && !unsent && !isGroup && _jsxs("span", { className: "msg-seen-marker", children: [" \u00B7 ", seenText(msg)] }), mine && !unsent && isGroup && (seenMemberUids.length > 0 ? (_jsxs("span", { className: "msg-group-seen-avatars", "aria-label": `Seen by ${seenMemberUids.length} group member${seenMemberUids.length === 1 ? "" : "s"}`, children: [seenMemberUids.slice(0, 6).map((uid) => {
                                                const profile = memberProfiles[uid];
                                                return _jsx("span", { className: "msg-group-seen-avatar", title: `Seen by ${profile?.nickname || "Group member"}`, children: _jsx(Avatar, { photoURL: profile?.photoURL || "", nickname: profile?.nickname || "?", size: 18 }) }, uid);
                                            }), seenMemberUids.length > 6 && _jsxs("span", { className: "msg-group-seen-extra", title: `${seenMemberUids.length - 6} more members saw this message`, children: ["+", seenMemberUids.length - 6] })] })) : (_jsx("span", { className: "msg-group-sent-marker", children: " · Sent" })))] }))] }, msg.id));
                }))] }), _jsx("div", { className: "conv-typing", children: typingUser && !chatBlocked ? `${isGroup ? "Someone" : (otherUser?.nickname || "Someone")} is typing…` : "" }), replyTarget && (_jsxs("div", { className: "composer-reply-bar", children: [_jsxs("div", { className: "composer-reply-copy", children: [_jsxs("div", { className: "composer-reply-name", children: ["Replying to ", getSenderName(replyTarget.senderId)] }), _jsx("div", { className: "composer-reply-text", children: replyTarget.unsent ? "Message unsent" : formatHumanReplyPreview(replyTarget.text) })] }), _jsx("button", { className: "icon-btn icon-sm", type: "button", onClick: () => setReplyTarget(null), title: "Cancel reply", children: "\u00D7" })] })), groupSendRestricted ? (
            _jsx("div", {
                className: "conv-admin-only-bar",
                children: "🔒 Only group admins can send messages in this group."
            })
        ) : (
            _jsxs("div", {
                className: "conv-composer-wrap",
                style: { position: "sticky", bottom: 0, zIndex: 20 },
                children: [
                    uploadingMedia && (_jsxs("div", {
                        className: "conv-upload-progress-wrap",
                        children: [
                            _jsxs("div", {
                                className: "conv-upload-progress-head",
                                children: [
                                    _jsx("span", { children: uploadStageText || "Uploading & encrypting media…" }),
                                    _jsxs("strong", { children: [uploadProgress, "%"] })
                                ]
                            }),
                            _jsx("div", {
                                className: "conv-upload-progress-track",
                                children: _jsx("div", { className: "conv-upload-progress-fill", style: { width: `${uploadProgress}%` } })
                            })
                        ]
                    })),
                    burnMode && (_jsxs("div", {
                        className: "conv-burn-active-bar",
                        children: [
                            _jsx("span", { children: "🔥 Burn-on-Read Active: Message self-destructs 10s after recipient opens it" }),
                            _jsx("button", { type: "button", className: "ghost xs", onClick: () => setBurnMode(false), children: "Turn Off" })
                        ]
                    })),
                    showToolsMenu && (_jsxs("div", {
                        className: "conv-tools-tray",
                        onClick: (e) => e.stopPropagation(),
                        children: [
                            _jsxs("button", {
                                type: "button",
                                className: "conv-tool-item",
                                onClick: () => { setShowToolsMenu(false); mediaInputRef.current?.click(); },
                                disabled: chatBlocked || uploadingMedia,
                                children: [
                                    _jsx("span", { className: "conv-tool-icon", children: "🖼️" }),
                                    _jsx("span", { className: "conv-tool-label", children: "Pick Gallery" })
                                ]
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: "conv-tool-item",
                                onClick: () => startLiveCameraCapture("user"),
                                disabled: chatBlocked || uploadingMedia,
                                children: [
                                    _jsx("span", { className: "conv-tool-icon", children: "📸" }),
                                    _jsx("span", { className: "conv-tool-label", children: "Capture Now" })
                                ]
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: "conv-tool-item",
                                onClick: shareStaticLocation,
                                disabled: chatBlocked || sharingLocation,
                                children: [
                                    _jsx("span", { className: "conv-tool-icon", children: "📍" }),
                                    _jsx("span", { className: "conv-tool-label", children: sharingLocation ? "Locating…" : "Auto Location" })
                                ]
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: `conv-tool-item ${burnMode ? "active-warn" : ""}`,
                                onClick: () => { setBurnMode((v) => !v); setShowToolsMenu(false); },
                                disabled: chatBlocked,
                                children: [
                                    _jsx("span", { className: "conv-tool-icon", children: "🔥" }),
                                    _jsx("span", { className: "conv-tool-label", children: burnMode ? "1x Burn: ON" : "Burn-on-Read" })
                                ]
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: "conv-tool-item",
                                onClick: () => { setShowToolsMenu(false); setShowPollModal(true); },
                                disabled: chatBlocked,
                                children: [
                                    _jsx("span", { className: "conv-tool-icon", children: "📊" }),
                                    _jsx("span", { className: "conv-tool-label", children: "Create Poll" })
                                ]
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: "conv-tool-item",
                                onClick: () => { setShowToolsMenu(false); setShowSearchBar(true); },
                                children: [
                                    _jsx("span", { className: "conv-tool-icon", children: "🔍" }),
                                    _jsx("span", { className: "conv-tool-label", children: "Search Chat" })
                                ]
                            })
                        ]
                    })),
                    recordingVoice ? (
                        _jsxs("div", {
                            className: "wa-recording-bar",
                            children: [
                                _jsxs("div", {
                                    className: "wa-recording-indicator",
                                    children: [
                                        _jsx("span", { className: "wa-rec-dot" }),
                                        _jsxs("strong", {
                                            children: [
                                                "Recording Voice Note • 0:",
                                                String(recordingSeconds).padStart(2, "0"),
                                                " / 0:20"
                                            ]
                                        })
                                    ]
                                }),
                                _jsxs("div", {
                                    className: "wa-recording-actions",
                                    children: [
                                        _jsx("button", {
                                            type: "button",
                                            className: "ghost danger sm",
                                            onClick: cancelVoiceRecording,
                                            children: "🗑 Cancel"
                                        }),
                                        _jsx("button", {
                                            type: "button",
                                            className: "sm",
                                            onClick: toggleVoiceRecording,
                                            children: "➤ Send Voice"
                                        })
                                    ]
                                })
                            ]
                        })
                    ) : (
                        _jsxs("div", {
                            className: "conv-input-row",
                            children: [
                                _jsx("input", { ref: mediaInputRef, type: "file", accept: "image/*,video/*", className: "visually-hidden-file", onChange: handleMediaFileSelect, disabled: chatBlocked || uploadingMedia }),
                                _jsx("button", {
                                    type: "button",
                                    className: `icon-btn conv-tools-toggle-btn ${showToolsMenu ? "active" : ""}`,
                                    onClick: () => { setShowEmojiPicker(false); setShowToolsMenu((v) => !v); },
                                    title: "Attach Photo, Camera, Auto Location, Poll, or Burn-on-Read",
                                    disabled: chatBlocked,
                                    children: showToolsMenu ? "✕" : "📎"
                                }),
                                _jsx("button", {
                                    type: "button",
                                    className: `icon-btn emoji-toggle-btn ${showEmojiPicker ? "active" : ""}`,
                                    onClick: () => { setShowToolsMenu(false); setShowEmojiPicker((v) => !v); },
                                    title: "Emojis, GIFs & Stickers",
                                    disabled: chatBlocked,
                                    children: "😊"
                                }),
                                _jsx("input", {
                                    ref: inputRef,
                                    value: text,
                                    onChange: (e) => { setText(e.target.value); updateTyping(e.target.value); },
                                    onFocus: () => { setShowToolsMenu(false); },
                                    onPaste: (e) => {
                                        const files = e.clipboardData?.files;
                                        if (files && files.length > 0 && (files[0].type.startsWith("image/") || files[0].type.startsWith("video/"))) {
                                            e.preventDefault();
                                            openMediaEditorForFile(files[0]);
                                        }
                                    },
                                    onKeyDown: (e) => {
                                        if (e.key === "Enter" && !e.nativeEvent?.isComposing) {
                                            e.preventDefault();
                                            sendMessage();
                                        }
                                    },
                                    placeholder: chatBlocked ? "Blocked chat" : (burnMode ? "🔥 Type a 1-time self-destructing message…" : "Type a message"),
                                    maxLength: 4000,
                                    disabled: chatBlocked
                                }),
                                String(text || "").trim() ? (
                                    _jsx("button", {
                                        className: "conv-send-btn",
                                        onClick: sendMessage,
                                        title: "Send message",
                                        disabled: chatBlocked || sending,
                                        children: sending ? "…" : "➤"
                                    })
                                ) : (
                                    _jsx("button", {
                                        type: "button",
                                        className: "conv-send-btn wa-mic-btn",
                                        onClick: toggleVoiceRecording,
                                        title: "Record voice message",
                                        disabled: chatBlocked || uploadingMedia,
                                        children: "🎤"
                                    })
                                )
                            ]
                        })
                    )
                ]
            })
        ), pendingDelete && (_jsx(ConfirmModal, { title: pendingDelete.mode === "unsend" ? "Unsend this message?" : "Delete for you?", body: pendingDelete.mode === "unsend"
                    ? "This replaces the message with an unsent notice for everyone. This is available only for 15 minutes after sending."
                    : "This message will be hidden from your view only. Other group members may still see it.", confirmText: pendingDelete.mode === "unsend" ? "Unsend" : "Delete", danger: true, onConfirm: confirmDelete, onCancel: () => setPendingDelete(null) })), editTarget && (_jsx("div", { className: "modal-overlay", onClick: () => !savingEdit && setEditTarget(null), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: "Edit message" }), _jsxs("div", { className: "modal-body", children: [_jsx("textarea", { className: "settings-textarea", value: editText, onChange: (e) => setEditText(e.target.value), maxLength: 4000, rows: 4 }), _jsx("div", { className: "settings-note", children: "Messages can be edited only within 15 minutes." })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", disabled: savingEdit, onClick: () => setEditTarget(null), children: "Cancel" }), _jsx("button", { disabled: savingEdit || !String(editText || "").trim(), onClick: saveEdit, children: savingEdit ? "Saving…" : "Save Edit" })] })] }) })), groupInfoOpen && isGroup && (_jsx("div", {
            className: "modal-overlay",
            onClick: closeGroupInfo,
            children: _jsxs("div", {
                className: "modal group-modal",
                onClick: (e) => e.stopPropagation(),
                style: { maxWidth: "560px", width: "95vw", maxHeight: "92vh", overflowY: "auto" },
                children: [
                    _jsx("div", { className: "modal-title", children: "👥 Group Info, Ownership & WhatsApp Rules" }),
                    _jsxs("div", {
                        className: "modal-body",
                        style: { display: "flex", flexDirection: "column", gap: "14px" },
                        children: [
                            _jsxs("div", {
                                className: "group-photo-editor",
                                children: [
                                    _jsx(Avatar, { photoURL: groupPhotoDraft, nickname: headerTitle, size: 72 }),
                                    _jsx("div", {
                                        className: "group-photo-actions",
                                        children: canEditGroupInfo ? (_jsxs(_Fragment, {
                                            children: [
                                                _jsx("label", { className: "button-like ghost sm", htmlFor: "edit-group-photo", children: groupPhotoBusy ? "Preparing…" : "Choose Picture" }),
                                                _jsx("input", {
                                                    id: "edit-group-photo",
                                                    className: "visually-hidden-file",
                                                    type: "file",
                                                    accept: "image/*",
                                                    disabled: groupBusy || groupPhotoBusy,
                                                    onChange: (e) => {
                                                        const file = e.target.files?.[0];
                                                        e.target.value = "";
                                                        chooseGroupPhoto(file);
                                                    }
                                                }),
                                                groupPhotoDraft && (_jsx("button", { className: "ghost sm", type: "button", disabled: groupBusy || groupPhotoBusy, onClick: () => setGroupPhotoDraft(""), children: "Remove" })),
                                                _jsx("button", { className: "sm", type: "button", disabled: groupBusy || groupPhotoBusy || groupPhotoDraft === (conversation?.photoURL || ""), onClick: saveGroupPhoto, children: "Save Picture" })
                                            ]
                                        })) : (_jsx("div", { className: "settings-note", children: "Only group admins can change the group picture." }))
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                className: "auth-field",
                                children: [
                                    _jsx("label", { children: "Group Name" }),
                                    _jsxs("div", {
                                        className: "search-row compact",
                                        children: [
                                            _jsx("input", { value: groupNameDraft, onChange: (e) => setGroupNameDraft(e.target.value), maxLength: 32, disabled: !canEditGroupInfo || groupBusy }),
                                            canEditGroupInfo && _jsx("button", { onClick: saveGroupName, disabled: groupBusy || String(groupNameDraft || "").trim().length < 3, children: "Rename" })
                                        ]
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                className: "auth-field",
                                children: [
                                    _jsx("label", { children: "📋 Group Description & Community Rules" }),
                                    _jsx("textarea", {
                                        rows: 3,
                                        value: groupDescDraft,
                                        onChange: (e) => setGroupDescDraft(e.target.value),
                                        maxLength: 400,
                                        disabled: !canEditGroupInfo || groupBusy,
                                        placeholder: "Set group rules, topic guidelines, or announcements (visible to all members)…"
                                    }),
                                    canEditGroupInfo && _jsx("button", {
                                        type: "button",
                                        className: "ghost sm",
                                        style: { marginTop: "6px" },
                                        disabled: groupBusy,
                                        onClick: () => saveGroupDescriptionAndRules({ description: String(groupDescDraft || "").trim().slice(0, 400) }),
                                        children: "Save Group Rules"
                                    })
                                ]
                            }),
                            effectiveIsGroupAdmin && (_jsxs("div", {
                                className: "group-permissions-card",
                                children: [
                                    _jsx("div", { className: "card-title", style: { marginBottom: "8px" }, children: "🛡️ WhatsApp Group Permissions (Admins)" }),
                                    _jsxs("div", {
                                        className: "settings-status-row",
                                        children: [
                                            _jsx("span", { children: "Send Messages" }),
                                            _jsx("button", {
                                                type: "button",
                                                className: "ghost xs",
                                                disabled: groupBusy,
                                                onClick: () => saveGroupDescriptionAndRules({ onlyAdminsCanSend: !syncedGroupConfig.onlyAdminsCanSend }),
                                                children: syncedGroupConfig.onlyAdminsCanSend ? "🔒 Only Admins" : "🌐 All Members"
                                            })
                                        ]
                                    }),
                                    _jsxs("div", {
                                        className: "settings-status-row",
                                        style: { marginTop: "6px" },
                                        children: [
                                            _jsx("span", { children: "Edit Group Info & Rules" }),
                                            _jsx("button", {
                                                type: "button",
                                                className: "ghost xs",
                                                disabled: groupBusy,
                                                onClick: () => saveGroupDescriptionAndRules({ onlyAdminsCanEditInfo: !syncedGroupConfig.onlyAdminsCanEditInfo }),
                                                children: syncedGroupConfig.onlyAdminsCanEditInfo ? "🛡️ Only Admins" : "🌐 All Members"
                                            })
                                        ]
                                    }),
                                    _jsxs("div", {
                                        className: "settings-status-row",
                                        style: { marginTop: "6px" },
                                        children: [
                                            _jsx("span", { children: "Add Other Members" }),
                                            _jsx("button", {
                                                type: "button",
                                                className: "ghost xs",
                                                disabled: groupBusy,
                                                onClick: () => saveGroupDescriptionAndRules({ onlyAdminsCanAddMembers: !syncedGroupConfig.onlyAdminsCanAddMembers }),
                                                children: syncedGroupConfig.onlyAdminsCanAddMembers ? "🛡️ Only Admins" : "🌐 All Members"
                                            })
                                        ]
                                    })
                                ]
                            })),
                            canAddGroupMembers && (_jsxs("div", {
                                className: "auth-field",
                                children: [
                                    _jsx("label", { children: "Add Member by SK-ID" }),
                                    _jsxs("div", {
                                        className: "search-row compact",
                                        children: [
                                            _jsx("input", {
                                                value: groupAddSkId,
                                                onChange: (e) => setGroupAddSkId(e.target.value.toUpperCase().replace(/\s+/g, "") || "SK-"),
                                                onBlur: () => setGroupAddSkId((v) => normalizeSkId(v) || "SK-"),
                                                onKeyDown: (e) => e.key === "Enter" && addGroupMember(),
                                                maxLength: 9,
                                                disabled: groupBusy
                                            }),
                                            _jsx("button", { onClick: addGroupMember, disabled: groupBusy, children: "Add" })
                                        ]
                                    })
                                ]
                            })),
                            _jsxs("div", {
                                className: "group-member-list",
                                children: [
                                    _jsxs("div", { className: "settings-note", children: [participants.length, " members • Owner can transfer ownership or promote admins"] }),
                                    participants.map((uid) => {
                                        const profile = memberProfiles[uid];
                                        const isOwnerMember = uid === effectiveGroupOwnerUid;
                                        const isAdminMember = admins.includes(uid) || isOwnerMember;
                                        return (_jsxs("div", {
                                            className: "group-member-row",
                                            children: [
                                                _jsx(Avatar, { photoURL: profile?.photoURL, nickname: profile?.nickname || "?", size: 34 }),
                                                _jsxs("div", {
                                                    style: { minWidth: 0 },
                                                    children: [
                                                        _jsxs("div", {
                                                            className: "group-member-name",
                                                            children: [
                                                                profile?.nickname || "Member",
                                                                " ",
                                                                uid === myUid ? "(You)" : "",
                                                                isOwnerMember && _jsx("span", { className: "group-role-badge owner", children: "👑 Owner" }),
                                                                !isOwnerMember && isAdminMember && _jsx("span", { className: "group-role-badge admin", children: "🛡️ Admin" })
                                                            ]
                                                        }),
                                                        _jsx("div", { className: "group-member-sub", children: profile?.skid || "" })
                                                    ]
                                                }),
                                                _jsxs("div", {
                                                    className: "group-member-actions",
                                                    children: [
                                                        isGroupOwner && uid !== myUid && (_jsx("button", {
                                                            type: "button",
                                                            className: "ghost xs",
                                                            title: "Transfer Group Ownership to this member",
                                                            disabled: groupBusy,
                                                            onClick: () => transferGroupOwnership(uid),
                                                            children: "👑 Make Owner"
                                                        })),
                                                        effectiveIsGroupAdmin && uid !== myUid && !isOwnerMember && (
                                                            isAdminMember ? (_jsx("button", {
                                                                type: "button",
                                                                className: "ghost xs",
                                                                disabled: groupBusy,
                                                                onClick: () => dismissGroupAdmin(uid),
                                                                children: "Dismiss Admin"
                                                            })) : (_jsx("button", {
                                                                type: "button",
                                                                className: "ghost xs",
                                                                disabled: groupBusy,
                                                                onClick: () => promoteGroupAdmin(uid),
                                                                children: "🛡️ Make Admin"
                                                            }))
                                                        ),
                                                        effectiveIsGroupAdmin && uid !== myUid && !isOwnerMember && (_jsx("button", {
                                                            type: "button",
                                                            className: "icon-btn danger icon-sm",
                                                            title: "Remove from group",
                                                            onClick: () => removeGroupMember(uid),
                                                            disabled: groupBusy,
                                                            children: "×"
                                                        }))
                                                    ]
                                                })
                                            ]
                                        }, uid));
                                    })
                                ]
                            }),
                            _jsx("div", {
                                className: "settings-note",
                                children: isGroupOwner
                                    ? "👑 You are the Group Owner. You can transfer ownership to any member above, or if you leave, ownership automatically transfers to the next admin or member (WhatsApp rule)."
                                    : "Leaving removes you from this group. If the last admin leaves, the next member is promoted automatically."
                            })
                        ]
                    }),
                    _jsxs("div", {
                        className: "modal-actions",
                        children: [
                            _jsx("button", {
                                className: "danger",
                                disabled: groupBusy,
                                onClick: leaveGroup,
                                children: "Leave Group"
                            }),
                            _jsx("button", {
                                className: "ghost",
                                disabled: groupBusy || groupPhotoBusy,
                                onClick: closeGroupInfo,
                                children: "Close"
                            })
                        ]
                    })
                ]
            })
        })), pendingBlock && (_jsx(ConfirmModal, { title: pendingBlock === "block" ? "Block this user?" : "Unblock this user?", body: pendingBlock === "block"
                    ? "This stops both sides from sending messages in this chat until you unblock them. The old messages stay visible."
                    : "You and this user will be able to send messages in this chat again.", confirmText: pendingBlock === "block" ? "Block" : "Unblock", danger: pendingBlock === "block", onConfirm: confirmBlockChange, onCancel: () => setPendingBlock(null) })), reportTarget && (_jsx(ReportModal, { targetName: reportTarget === "user" ? (otherUser?.nickname || "this user") : reportTarget === "group" ? (conversation?.name || "this group") : "this message", submitting: submittingReport, onSubmit: submitReport, onCancel: () => setReportTarget(null) })), showEmojiPicker && _jsx(EmojiPicker, { onSelect: (emoji) => { setText((prev) => prev + emoji); setShowEmojiPicker(false); inputRef.current?.focus(); }, onSelectSticker: (stickerUrl) => { setShowEmojiPicker(false); sendMediaAttachment("sticker", stickerUrl, ""); }, onClose: () => setShowEmojiPicker(false) }),
        showWallpaperModal && _jsx(ChatWallpaperModal, { conversationId: id, onClose: () => { setShowWallpaperModal(false); setChatWallpaper(getChatWallpaperConfig(id)); } }),
                        showChatInfoMenu && (_jsx("div", { className: "modal-overlay", onClick: () => setShowChatInfoMenu(false), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), style: { maxWidth: "400px", width: "92vw", padding: "20px" }, children: [
            _jsxs("div", { style: { display: "flex", alignItems: "center", gap: "12px", paddingBottom: "14px", marginBottom: "14px", borderBottom: "1px solid var(--border)" }, children: [
                _jsx(Avatar, { photoURL: isGroup ? (conversation?.photoURL || "") : (otherUser?.photoURL || ""), nickname: headerTitle, size: 48, online: !isGroup && isActiveNow(otherUser) }),
                _jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [
                    _jsx("div", { style: { fontWeight: 800, fontSize: "1.05rem", color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: headerTitle }),
                    _jsx("div", { style: { fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "monospace" }, children: headerSub }),
                    _jsx("div", { style: { fontSize: "0.74rem", color: "#34d399", fontWeight: 600, marginTop: "2px" }, children: "🔒 End-to-End Encrypted (AES-256-GCM)" }),
                    _jsxs("div", { style: { fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "2px" }, children: ["📦 Media Storage: ", (chatMediaBytes / (1024 * 1024)).toFixed(2), " MB / 25.00 MB (Auto-cleans > 25 MB)"] })
                ] })
            ] }),
            _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: "8px" }, children: [
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); setShowSearchBar(true); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "🔍" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--primary)" }, children: "Search in Conversation" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Filter decrypted messages by keyword" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); shareStaticLocation(); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "📍" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--text)" }, children: "Share Static Location" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Send one-time GPS or landmark location card" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); setShowPollModal(true); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "📊" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--text)" }, children: "Create Encrypted Poll" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Post a real-time poll in this chat" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); setShowWallpaperModal(true); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "🎨" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--text)" }, children: "Theme & Wallpaper" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Change color theme or chat background" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); openE2eeModal(); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "🔒" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "#34d399" }, children: "Encryption Details (E2EE)" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Verify SHA-256 fingerprints & ciphertext" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                !isGroup && otherUser && _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); setShowNicknameModal(true); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "✏️" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--text)" }, children: "Custom Nickname" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Set a private nickname for this contact" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                isGroup && _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); openGroupInfo(); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "👥" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--text)" }, children: "Group Info & Members" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Manage group name, photo, and members" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); exportChatTranscript(); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "💾" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "var(--text)" }, children: "Export Chat Backup (.txt)" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Download transcript before 7-day expiry" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                !isGroup && _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px", borderColor: iBlocked ? undefined : "rgba(239, 68, 68, 0.3)" },
                    onClick: () => { setShowChatInfoMenu(false); setPendingBlock(iBlocked ? "unblock" : "block"); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: iBlocked ? "✅" : "🚫" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: iBlocked ? "#34d399" : "#f87171" }, children: iBlocked ? "Unblock User" : "Block User" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: iBlocked ? "Allow messages in this chat again" : "Stop sending and receiving messages" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                }),
                _jsxs("button", {
                    type: "button",
                    className: "ghost",
                    style: { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "11px 14px", textAlign: "left", borderRadius: "10px" },
                    onClick: () => { setShowChatInfoMenu(false); setReportTarget(isGroup ? "group" : "user"); },
                    children: [
                        _jsxs("span", { style: { display: "flex", alignItems: "center", gap: "10px" }, children: [_jsx("span", { style: { fontSize: "18px" }, children: "🚩" }), _jsxs("span", { children: [_jsx("strong", { style: { display: "block", fontSize: "0.9rem", color: "#fbbf24" }, children: isGroup ? "Report Group" : "Report User" }), _jsx("span", { style: { fontSize: "0.75rem", color: "var(--text-muted)" }, children: "Flag abusive or spam behavior to Admin" })] })] }),
                        _jsx("span", { style: { color: "var(--text-muted)" }, children: "›" })
                    ]
                })
            ] }),
            _jsx("div", { className: "modal-actions", style: { marginTop: "14px" }, children: _jsx("button", { className: "ghost", onClick: () => setShowChatInfoMenu(false), children: "Close" }) })
        ] }) })),
        showE2eeModal && (_jsx("div", { className: "modal-overlay", onClick: () => setShowE2eeModal(false), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), style: { maxWidth: "480px" }, children: [
            _jsx("div", { className: "modal-title", children: "🔒 End-to-End Encryption (E2EE)" }),
            _jsxs("div", { className: "modal-body", style: { display: "flex", flexDirection: "column", gap: "12px" }, children: [
                _jsx("div", { className: "settings-note", style: { color: "#34d399", fontWeight: 600 }, children: "✓ Active • Messages in this chat are encrypted on your device before reaching Firestore." }),
                _jsxs("div", { style: { background: "rgba(15, 23, 42, 0.65)", border: "1px solid var(--border)", borderRadius: "8px", padding: "10px 12px", fontSize: "0.82rem" }, children: [
                    _jsx("div", { style: { color: "var(--muted)", marginBottom: "4px" }, children: "Cryptographic Suite" }),
                    _jsx("strong", { children: "ECDH NIST P-256 + HKDF-SHA256 + AES-256-GCM" })
                ] }),
                _jsxs("div", { style: { background: "rgba(15, 23, 42, 0.65)", border: "1px solid var(--border)", borderRadius: "8px", padding: "10px 12px", fontSize: "0.82rem" }, children: [
                    _jsx("div", { style: { color: "var(--muted)", marginBottom: "4px" }, children: "Your Identity Key Fingerprint (SHA-256)" }),
                    _jsx("code", { style: { color: "#34d399", fontWeight: 700, letterSpacing: "0.04em" }, children: e2eeInfo.myFp || "Computing…" })
                ] }),
                _jsxs("div", { style: { background: "rgba(15, 23, 42, 0.65)", border: "1px solid var(--border)", borderRadius: "8px", padding: "10px 12px", fontSize: "0.82rem" }, children: [
                    _jsx("div", { style: { color: "var(--muted)", marginBottom: "4px" }, children: isGroup ? "Group Channel Key Fingerprint" : `${headerTitle || "Peer"} Security Fingerprint` }),
                    _jsx("code", { style: { color: "#34d399", fontWeight: 700, letterSpacing: "0.04em" }, children: e2eeInfo.peerFp || "Computing…" }),
                    _jsx("div", { style: { fontSize: "0.73rem", color: "var(--muted)", marginTop: "4px" }, children: !isGroup && otherUser?.publicKey ? "Peer ECDH P-256 Public Key Verified" : "Protected via Authenticated HKDF-SHA256 Envelope" })
                ] }),
                _jsxs("div", { style: { background: "rgba(15, 23, 42, 0.65)", border: "1px solid var(--border)", borderRadius: "8px", padding: "10px 12px", fontSize: "0.76rem" }, children: [
                    _jsx("div", { style: { color: "var(--muted)", marginBottom: "4px" }, children: "Raw Firestore Database Payload (Zero Plaintext)" }),
                    _jsx("div", { style: { wordBreak: "break-all", fontFamily: "monospace", color: "#94a3b8", maxHeight: "68px", overflowY: "auto" }, children: e2eeInfo.sampleCipher || "🔒E2EE1:..." })
                ] })
            ] }),
            _jsx("div", { className: "modal-actions", children: _jsx("button", { onClick: () => setShowE2eeModal(false), children: "Done" }) })
        ] }) })),
        showNicknameModal && otherUser && _jsx(CustomNicknameModal, { targetUser: otherUser, onClose: () => setShowNicknameModal(false), onUpdated: () => { setOtherUser((prev) => prev ? { ...prev } : prev); setShowNicknameModal(false); } }),
                zoomImageUrl && (_jsx("div", { className: "modal-overlay", onClick: () => setZoomImageUrl(""), style: { zIndex: 9999, background: "rgba(0,0,0,0.88)" }, children: _jsxs("div", { style: { position: "relative", maxWidth: "94vw", maxHeight: "90vh", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }, children: [
            _jsx("img", { src: zoomImageUrl, alt: "Full size preview", style: { maxWidth: "92vw", maxHeight: "82vh", borderRadius: "12px", objectFit: "contain" } }),
            _jsx("button", { type: "button", className: "ghost", onClick: () => setZoomImageUrl(""), children: "✕ Close Preview" })
        ] }) })),
        showPollModal && (_jsx("div", {
            className: "modal-overlay",
            onClick: () => setShowPollModal(false),
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                children: [
                    _jsx("div", { className: "modal-title", children: "📊 Create Encrypted Poll" }),
                    _jsxs("div", {
                        className: "modal-body",
                        style: { display: "flex", flexDirection: "column", gap: "10px" },
                        children: [
                            _jsxs("div", { className: "field", children: [
                                _jsx("label", { children: "Question" }),
                                _jsx("input", { value: pollQuestion, onChange: (e) => setPollQuestion(e.target.value), maxLength: 140, placeholder: "Ask the chat a question…" })
                            ] }),
                            pollOptions.map((opt, idx) => (
                                _jsxs("div", { className: "field", key: idx, children: [
                                    _jsx("label", { children: `Option ${idx + 1}` }),
                                    _jsx("input", {
                                        value: opt,
                                        onChange: (e) => {
                                            const copy = [...pollOptions];
                                            copy[idx] = e.target.value;
                                            setPollOptions(copy);
                                        },
                                        maxLength: 80,
                                        placeholder: `Option ${idx + 1}`
                                    })
                                ] })
                            )),
                            pollOptions.length < 4 && _jsx("button", {
                                type: "button",
                                className: "ghost sm",
                                onClick: () => setPollOptions([...pollOptions, ""]),
                                children: "+ Add Option"
                            })
                        ]
                    }),
                    _jsxs("div", {
                        className: "modal-actions",
                        children: [
                            _jsx("button", { type: "button", className: "ghost", onClick: () => setShowPollModal(false), children: "Cancel" }),
                            _jsx("button", { type: "button", onClick: handleCreatePoll, disabled: sending, children: "Post Poll" })
                        ]
                    })
                ]
            })
        })),
        forwardModalMsg && (_jsx("div", {
            className: "modal-overlay",
            onClick: () => setForwardModalMsg(null),
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                children: [
                    _jsx("div", { className: "modal-title", children: "↪️ Forward Message" }),
                    _jsxs("div", {
                        className: "modal-body",
                        children: [
                            _jsx("p", { className: "settings-note", children: "Select an encrypted conversation to forward this message to:" }),
                            loadingForwardChats ? _jsx("div", { className: "admin-empty-row", children: "Loading chats…" }) : forwardChats.length === 0 ? _jsx("div", { className: "admin-empty-row", children: "No other active chats found." }) : _jsx("div", {
                                style: { display: "flex", flexDirection: "column", gap: "8px", maxHeight: "260px", overflowY: "auto" },
                                children: forwardChats.map((fc) => (
                                    _jsxs("button", {
                                        key: fc.id,
                                        type: "button",
                                        className: "ghost",
                                        style: { display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", padding: "11px 14px" },
                                        onClick: () => confirmForwardToChat(fc),
                                        children: [
                                            _jsx("strong", { style: { color: "var(--text)" }, children: fc.title }),
                                            _jsx("span", { style: { color: "var(--primary)", fontSize: "12px", fontWeight: 700 }, children: "Send →" })
                                        ]
                                    })
                                ))
                            })
                        ]
                    }),
                    _jsx("div", { className: "modal-actions", children: _jsx("button", { type: "button", className: "ghost", onClick: () => setForwardModalMsg(null), children: "Cancel" }) })
                ]
            })
        })),
        showManualLocationModal && (_jsx("div", {
            className: "modal-overlay",
            onClick: () => setShowManualLocationModal(false),
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                children: [
                    _jsx("div", { className: "modal-title", children: "📍 Share Static Location" }),
                    _jsxs("div", {
                        className: "modal-body",
                        children: [
                            _jsx("p", { className: "settings-note", children: "Enter a city, landmark, address, or coordinates to share as a static location card (not live tracking):" }),
                            _jsx("input", {
                                value: manualLocationLabel,
                                onChange: (e) => setManualLocationLabel(e.target.value),
                                maxLength: 140,
                                placeholder: "e.g. Connaught Place, New Delhi or 28.6315, 77.2167",
                                autoFocus: true,
                                onKeyDown: (e) => e.key === "Enter" && sendManualStaticLocation()
                            })
                        ]
                    }),
                    _jsxs("div", {
                        className: "modal-actions",
                        children: [
                            _jsx("button", { type: "button", className: "ghost", onClick: () => setShowManualLocationModal(false), children: "Cancel" }),
                            _jsx("button", { type: "button", onClick: sendManualStaticLocation, disabled: !String(manualLocationLabel || "").trim() || sharingLocation, children: "Share Location" })
                        ]
                    })
                ]
            })
        })),
        mediaDraft && (_jsx("div", {
            className: "modal-overlay",
            onClick: () => !uploadingMedia && setMediaDraft(null),
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                style: { maxWidth: "520px", width: "94vw" },
                children: [
                    _jsxs("div", {
                        className: "modal-title",
                        children: [mediaDraft.mediaType === "video" ? "🎬 Video Preview & Editor" : "📷 Photo Preview & Editor"]
                    }),
                    _jsxs("div", {
                        className: "modal-body",
                        style: { display: "flex", flexDirection: "column", gap: "12px" },
                        children: [
                            _jsx("div", {
                                style: {
                                    background: "#000",
                                    borderRadius: "10px",
                                    overflow: "hidden",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    maxHeight: "300px",
                                    border: "1px solid var(--border)"
                                },
                                children: mediaDraft.mediaType === "video" ? (
                                    _jsx("video", {
                                        src: mediaDraft.dataUrl,
                                        controls: true,
                                        muted: mediaDraft.videoMuted,
                                        style: { maxWidth: "100%", maxHeight: "280px" }
                                    })
                                ) : (
                                    _jsx("img", {
                                        src: mediaDraft.dataUrl,
                                        alt: "Preview",
                                        style: {
                                            maxWidth: "100%",
                                            maxHeight: "280px",
                                            objectFit: "contain",
                                            transform: `rotate(${mediaDraft.rotation || 0}deg)`,
                                            filter: mediaDraft.filter || "none",
                                            transition: "transform 0.2s ease, filter 0.2s ease"
                                        }
                                    })
                                )
                            }),

                            // Built-in Editing Controls
                            mediaDraft.mediaType === "video" ? (
                                _jsxs("div", {
                                    className: "settings-status-row",
                                    children: [
                                        _jsx("span", { children: "Audio Track" }),
                                        _jsx("button", {
                                            type: "button",
                                            className: mediaDraft.videoMuted ? "warning xs" : "ghost xs",
                                            onClick: () => setMediaDraft((d) => ({ ...d, videoMuted: !d.videoMuted })),
                                            children: mediaDraft.videoMuted ? "🔇 Video Muted (Silent)" : "🔊 Keep Video Audio"
                                        })
                                    ]
                                })
                            ) : (
                                _jsxs("div", {
                                    style: { display: "flex", flexDirection: "column", gap: "8px" },
                                    children: [
                                        _jsxs("div", {
                                            style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" },
                                            children: [
                                                _jsx("button", {
                                                    type: "button",
                                                    className: "ghost xs",
                                                    onClick: () => setMediaDraft((d) => ({ ...d, rotation: ((d.rotation || 0) + 90) % 360 })),
                                                    children: "🔄 Rotate 90°"
                                                }),
                                                [
                                                    ["none", "Original"],
                                                    ["contrast(1.18) saturate(1.3)", "Vivid"],
                                                    ["grayscale(1)", "B&W"],
                                                    ["sepia(0.35) contrast(1.08)", "Warm"]
                                                ].map(([flt, lbl]) => (
                                                    _jsx("button", {
                                                        key: lbl,
                                                        type: "button",
                                                        className: mediaDraft.filter === flt ? "xs" : "ghost xs",
                                                        onClick: () => setMediaDraft((d) => ({ ...d, filter: flt })),
                                                        children: `✨ ${lbl}`
                                                    })
                                                ))
                                            ]
                                        }),
                                        _jsx("input", {
                                            value: mediaDraft.overlayText || "",
                                            onChange: (e) => setMediaDraft((d) => ({ ...d, overlayText: e.target.value })),
                                            maxLength: 60,
                                            placeholder: "📝 Optional text overlay on photo…"
                                        })
                                    ]
                                })
                            ),

                            _jsx("input", {
                                value: mediaDraft.caption || "",
                                onChange: (e) => setMediaDraft((d) => ({ ...d, caption: e.target.value })),
                                maxLength: 300,
                                placeholder: "Add a caption…"
                            }),

                            uploadingMedia && (_jsxs("div", {
                                className: "conv-upload-progress-wrap",
                                children: [
                                    _jsxs("div", {
                                        className: "conv-upload-progress-head",
                                        children: [
                                            _jsx("span", { children: uploadStageText || "Uploading…" }),
                                            _jsxs("strong", { children: [uploadProgress, "%"] })
                                        ]
                                    }),
                                    _jsx("div", {
                                        className: "conv-upload-progress-track",
                                        children: _jsx("div", { className: "conv-upload-progress-fill", style: { width: `${uploadProgress}%` } })
                                    })
                                ]
                            }))
                        ]
                    }),
                    _jsxs("div", {
                        className: "modal-actions",
                        children: [
                            _jsx("button", { type: "button", className: "ghost", disabled: uploadingMedia, onClick: () => setMediaDraft(null), children: "Cancel" }),
                            _jsx("button", { type: "button", disabled: uploadingMedia, onClick: confirmAndSendMediaDraft, children: uploadingMedia ? `Sending (${uploadProgress}%)…` : "➤ Send to Chat" })
                        ]
                    })
                ]
            })
        })),

        showCameraModal && (_jsx("div", {
            className: "modal-overlay",
            onClick: closeLiveCamera,
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                style: { maxWidth: "480px", textAlign: "center" },
                children: [
                    _jsx("div", { className: "modal-title", children: "📸 Capture Photo Now" }),
                    _jsxs("div", {
                        className: "modal-body",
                        children: [
                            _jsx("video", {
                                ref: cameraVideoRef,
                                autoPlay: true,
                                playsInline: true,
                                muted: true,
                                style: { width: "100%", borderRadius: "10px", background: "#000", maxHeight: "320px", objectFit: "cover" }
                            })
                        ]
                    }),
                    _jsxs("div", {
                        className: "modal-actions",
                        style: { justifyContent: "space-between" },
                        children: [
                            _jsx("button", {
                                type: "button",
                                className: "ghost sm",
                                onClick: () => {
                                    const nextFacing = cameraFacing === "user" ? "environment" : "user";
                                    setCameraFacing(nextFacing);
                                    startLiveCameraCapture(nextFacing);
                                },
                                children: "🔄 Flip Camera"
                            }),
                            _jsxs("div", {
                                style: { display: "flex", gap: "8px" },
                                children: [
                                    _jsx("button", { type: "button", className: "ghost", onClick: closeLiveCamera, children: "Cancel" }),
                                    _jsx("button", { type: "button", onClick: snapPhotoFromCamera, children: "📸 Snap Photo" })
                                ]
                            })
                        ]
                    })
                ]
            })
        })),

        showCallModal && (_jsx("div", {
            className: "modal-overlay",
            onClick: () => setShowCallModal(false),
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                style: { maxWidth: "420px", textAlign: "center" },
                children: [
                    _jsx("div", { className: "modal-title", children: `Start Encrypted Call with ${headerTitle}` }),
                    _jsx("p", { className: "settings-note", children: "Choose voice or peer-to-peer encrypted video:" }),
                    _jsxs("div", {
                        style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", margin: "18px 0" },
                        children: [
                            _jsxs("button", {
                                type: "button",
                                className: "ghost",
                                style: { padding: "20px 14px", display: "flex", flexDirection: "column", gap: "8px", alignItems: "center", borderRadius: "14px", border: "1px solid rgba(52, 211, 153, 0.4)", background: "rgba(16, 185, 129, 0.1)" },
                                onClick: () => { setShowCallModal(false); startVoiceCall({ isVideo: false }); },
                                children: [
                                    _jsx("span", { style: { fontSize: "30px" }, children: "📞" }),
                                    _jsx("strong", { style: { color: "var(--text)" }, children: "Voice Call" }),
                                    _jsx("small", { style: { color: "var(--text-muted)", fontSize: "11px" }, children: "HD Voice Mesh" })
                                ]
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: "ghost",
                                style: { padding: "20px 14px", display: "flex", flexDirection: "column", gap: "8px", alignItems: "center", borderRadius: "14px", border: "1px solid rgba(56, 189, 248, 0.4)", background: "rgba(56, 189, 248, 0.1)" },
                                onClick: () => { setShowCallModal(false); startVoiceCall({ isVideo: true }); },
                                children: [
                                    _jsx("span", { style: { fontSize: "30px" }, children: "📹" }),
                                    _jsx("strong", { style: { color: "var(--text)" }, children: "Video Call" }),
                                    _jsx("small", { style: { color: "#38bdf8", fontSize: "11px" }, children: "P2P WebRTC Video" })
                                ]
                            })
                        ]
                    }),
                    _jsx("div", { className: "modal-actions", children: _jsx("button", { type: "button", className: "ghost", onClick: () => setShowCallModal(false), children: "Cancel" }) })
                ]
            })
        })),

        messageInfoTarget && (_jsx("div", {
            className: "modal-overlay",
            onClick: () => setMessageInfoTarget(null),
            children: _jsxs("div", {
                className: "modal",
                onClick: (e) => e.stopPropagation(),
                style: { maxWidth: "420px" },
                children: [
                    _jsx("div", { className: "modal-title", children: "ℹ️ Message Info" }),
                    _jsxs("div", {
                        className: "modal-body",
                        style: { display: "flex", flexDirection: "column", gap: "12px" },
                        children: [
                            _jsxs("div", {
                                style: {
                                    padding: "10px 14px",
                                    background: "var(--bg2)",
                                    border: "1px solid var(--border)",
                                    borderRadius: "8px",
                                    fontSize: "13.5px",
                                    color: "var(--text)"
                                },
                                children: [
                                    _jsx("div", { style: { fontSize: "11px", color: "var(--text-muted)", marginBottom: "4px" }, children: `From: ${getSenderName(messageInfoTarget.senderId)}` }),
                                    _jsx("div", { style: { fontWeight: 600 }, children: formatHumanReplyPreview(messageInfoTarget.text || "") })
                                ]
                            }),
                            _jsxs("div", {
                                className: "settings-status-row",
                                children: [
                                    _jsx("span", { children: "📤 Sent At" }),
                                    _jsx("strong", {
                                        children: messageInfoTarget.createdAt
                                            ? formatMessageDateTime(messageInfoTarget.createdAt)
                                            : "Sending…"
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                className: "settings-status-row",
                                children: [
                                    _jsx("span", { children: "✓✓ Delivered" }),
                                    _jsx("strong", {
                                        children: messageInfoTarget.createdAt
                                            ? formatMessageDateTime(messageInfoTarget.createdAt)
                                            : "Pending delivery"
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                className: "settings-status-row",
                                children: [
                                    _jsx("span", { children: "👁️ Seen Status" }),
                                    _jsx("strong", {
                                        style: { color: "var(--primary)" },
                                        children: (() => {
                                            const createdMs = toMs(messageInfoTarget.createdAt);
                                            if (!createdMs) return "Not seen yet";
                                            if (isGroup) {
                                                const seenList = participants
                                                    .filter((uid) => uid !== messageInfoTarget.senderId)
                                                    .map((uid) => {
                                                        const rMs = toMs(conversation?.readAt?.[uid]);
                                                        if (rMs && rMs >= createdMs) {
                                                            return `${memberProfiles[uid]?.nickname || "Member"} (${formatMessageDateTime(rMs)})`;
                                                        }
                                                        return null;
                                                    })
                                                    .filter(Boolean);
                                                return seenList.length > 0 ? seenList.join(", ") : "Delivered (Not seen yet)";
                                            }
                                            const peerUid = messageInfoTarget.senderId === myUid ? otherUid : myUid;
                                            const readMs = toMs(conversation?.readAt?.[peerUid]);
                                            return readMs && readMs >= createdMs
                                                ? `✓✓ Seen on ${formatMessageDateTime(readMs)}`
                                                : "✓✓ Delivered (Unseen)";
                                        })()
                                    })
                                ]
                            })
                        ]
                    }),
                    _jsx("div", {
                        className: "modal-actions",
                        children: _jsx("button", { type: "button", onClick: () => setMessageInfoTarget(null), children: "Done" })
                    })
                ]
            })
        })),
        toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
