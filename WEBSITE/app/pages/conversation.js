import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { addDoc, collection, onSnapshot, query, where, serverTimestamp, doc, setDoc, deleteDoc, updateDoc, getDoc, arrayUnion, arrayRemove, increment, Timestamp, writeBatch, deleteField, } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../firebase.js?v=10.0.0";
import withTimeout from "../utils/withtimeout.js?v=10.0.0";
import { showMessageNotification } from "../utils/notifications.js?v=10.0.0";
import Avatar from "../components/avatar.js?v=10.0.0";
import Toast from "../components/toast.js?v=10.0.0";
import ConfirmModal from "../components/confirmmodal.js?v=10.0.0";
import { fetchAdsForPlacement } from "../utils/campaigns.js?v=10.0.0";
import MessageMenu from "../components/messagemenu.js?v=10.0.0";
import ReportModal from "../components/reportmodal.js?v=10.0.0";
import { normalizeSkId, isValidSkId } from "../utils/skid.js?v=10.0.0";
import { formatMessageDateTime, toMillis } from "../utils/time.js?v=10.0.0";
import { compressAvatar } from "../utils/avatarimage.js?v=10.0.0";
import EmojiPicker from "../components/emojipicker.js?v=10.0.0";
import ChatWallpaperModal, { getChatWallpaperConfig } from "../components/chatwallpapermodal.js?v=10.0.0";
import CustomNicknameModal from "../components/customnicknamemodal.js?v=10.0.0";
import { getEffectiveNickname } from "../utils/customnicknames.js?v=10.0.0";
import { uploadChatMedia, formatMediaMessage, parseMediaMessage, saveStickerToTray, isJumboEmojiMessage } from "../utils/media.js?v=10.0.0";
import { playMessageChime } from "../utils/sound.js?v=10.0.0";
import { ensureUserCryptoKey, encryptChatPayload, decryptChatPayload, getKeyFingerprint, getOrGenerateKeyPair, isEncryptedEnvelope } from "../utils/crypto.js?v=10.0.0";

const ACTIVE_WINDOW_MS = 12 * 60 * 1000;
const MESSAGE_RETENTION_DAYS = 7;
const MESSAGE_RETENTION_MS = MESSAGE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const TYPING_WRITE_INTERVAL_MS = 3000;
const TYPING_IDLE_CLEAR_MS = 2500;
const ALLOWED_REACTIONS = new Set(["👍", "❤️", "😂", "😮", "😢"]);
const toMs = toMillis;
const isActiveNow = (profile) => Date.now() - toMs(profile?.lastSeen) < ACTIVE_WINDOW_MS;
const getMessageExpiry = () => Timestamp.fromMillis(Date.now() + MESSAGE_RETENTION_MS);
const isExpiredMessage = (message) => message?.expiresAt && toMs(message.expiresAt) <= Date.now();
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
    const map = new Map();
    messages.forEach((m) => map.set(m.id, m));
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
    const allMessages = useMemo(() => uniqueMessages(messages), [messages]);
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
    const sendMediaAttachment = async (mediaType, mediaUrl, captionText = "") => {
        if (!myUid || !conversationReady || chatBlocked) return;
        setSending(true);
        try {
            const rawPayload = formatMediaMessage(mediaType, mediaUrl, captionText);
            const previewLabel = mediaType === "sticker" ? "🎭 Sticker" : mediaType === "image" ? "📷 Photo" : mediaType === "audio" ? "🎤 Voice note" : "🎬 Video";
            const participantsList = conversationStateRef.current?.participants || [myUid, otherUser?.uid].filter(Boolean);
            const peerKey = isGroup ? null : (otherUser?.publicKey || otherUserRef.current?.publicKey || null);
            const encryptedOutgoing = await encryptChatPayload(rawPayload, {
                conversationId: id,
                participants: participantsList,
                peerPublicKeyJwk: peerKey,
            });
            const encryptedPreview = await encryptChatPayload(previewLabel, {
                conversationId: id,
                participants: participantsList,
                peerPublicKeyJwk: peerKey,
            });
            // Media messages use a 24-hour expiry window to keep storage lightweight at 10k-user scale
            const mediaExpiry = Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
            const messageRef = doc(collection(db, "messages"));
            const conversationRef = doc(db, "conversations", id);
            const batch = writeBatch(db);
            batch.set(messageRef, {
                conversationId: id,
                senderId: myUid,
                text: encryptedOutgoing,
                replyTo: replyTarget ? { messageId: replyTarget.id, senderId: replyTarget.senderId } : null,
                createdAt: serverTimestamp(),
                expiresAt: mediaExpiry,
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
            setReplyTarget(null);
        } catch (err) {
            console.error("Media send error:", err);
            setToast({ type: "error", message: "Could not send media. Ensure updated Firestore rules are published." });
        } finally {
            setSending(false);
        }
    };

    const handleMediaFileSelect = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        if (chatBlocked) {
            setToast({ type: "info", message: "Unblock this chat before sending media." });
            return;
        }
        const isVideo = file.type.startsWith("video/");
        setUploadingMedia(true);
        setToast({ type: "info", message: isVideo ? "Uploading video…" : "Compressing & encrypting photo…" });
        try {
            const uploaded = await uploadChatMedia(file, isVideo ? "video" : "image");
            await sendMediaAttachment(uploaded.mediaType, uploaded.url, text.trim());
            setText("");
        } catch (err) {
            setToast({ type: "error", message: err.message || "Could not prepare media file." });
        } finally {
            setUploadingMedia(false);
        }
    };

    const toggleVoiceRecording = async () => {
        if (chatBlocked) return;
        if (recordingVoice && mediaRecorderRef.current) {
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
            voiceChunksRef.current = [];
            const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
                ? "audio/webm;codecs=opus"
                : MediaRecorder.isTypeSupported("audio/webm")
                    ? "audio/webm"
                    : "";
            const recorder = mimeType ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 16000 }) : new MediaRecorder(stream);
            recorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) voiceChunksRef.current.push(ev.data);
            };
            recorder.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
                if (blob.size < 400) return;
                setUploadingMedia(true);
                try {
                    const uploaded = await uploadChatMedia(blob, "audio");
                    await sendMediaAttachment("audio", uploaded.url, "");
                } catch (err) {
                    setToast({ type: "error", message: err.message || "Could not send voice note." });
                } finally {
                    setUploadingMedia(false);
                }
            };
            mediaRecorderRef.current = recorder;
            recorder.start();
            setRecordingVoice(true);
            setToast({ type: "info", message: "🎤 Recording voice note (max 20s)… Tap mic again to send." });
            setTimeout(() => {
                if (recorder.state === "recording") {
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
        const cleanText = String(msg.text || "").replace(/^🔥BURN1:/, "🔥 [1-Time Message]").replace(/^📊POLL1:.*/, "📊 [Encrypted Poll]");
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

    const renderMessageContent = (rawText, msgObj = null) => {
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
                parsed.mediaType === "audio" && _jsx("audio", {
                    controls: true,
                    src: parsed.mediaUrl,
                    onClick: (ev) => ev.stopPropagation(),
                    style: { maxWidth: "min(240px, 66vw)", height: "36px" }
                }),
                parsed.mediaType === "video" && _jsx("video", {
                    controls: true,
                    playsInline: true,
                    src: parsed.mediaUrl,
                    onClick: (ev) => ev.stopPropagation(),
                    style: { maxWidth: "min(260px, 70vw)", maxHeight: "260px", borderRadius: "10px" }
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
    const saveGroupName = async () => {
        const name = groupNameDraft.trim();
        if (!isGroupAdmin || name.length < 3)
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
    const chooseGroupPhoto = async (file) => {
        if (!file || !isGroupAdmin)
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
        if (!isGroupAdmin)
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
        if (!isGroupAdmin || !skid || skid === "SK-")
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
        if (!isGroupAdmin || uid === myUid)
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
        if (conversation?.createdBy === myUid) {
            setToast({ type: "error", message: "The group creator cannot leave in this version." });
            return;
        }
        setGroupBusy(true);
        try {
            await updateDoc(doc(db, "conversations", id), {
                participants: arrayRemove(myUid),
                admins: arrayRemove(myUid),
                hiddenFor: arrayUnion(myUid),
                [`unread.${myUid}`]: deleteField(),
                [`readAt.${myUid}`]: deleteField(),
                [`clearedAt.${myUid}`]: deleteField(),
            });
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
    const visibleMessages = allMessages.filter((m) => {
        const createdMs = toMs(m.createdAt);
        const afterMyClear = !clearedAtMs || !createdMs || createdMs > clearedAtMs;
        const visibleForMe = isDeletedForEveryone(m) || !m.deletedFor?.includes(myUid);
        return afterMyClear && !isExpiredMessage(m) && visibleForMe;
    });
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
            `Notice: All messages on Silent Key auto-delete after ${MESSAGE_RETENTION_DAYS} days.`,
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
                        className: "icon-btn",
                        onClick: () => setShowSearchBar((v) => !v),
                        title: "Search in conversation",
                        style: showSearchBar ? { color: "var(--primary)", background: "var(--primary-dim)" } : undefined,
                        children: "🔍"
                    }),
                    _jsx("button", {
                        type: "button",
                        className: "icon-btn",
                        onClick: openE2eeModal,
                        title: "Verify Cryptographic Session Fingerprint",
                        children: "🔐"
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
                ] })] }), _jsx(ConversationAdStrip, {}),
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
        })), chatBlocked && (_jsx("div", { className: `conv-block-banner ${iBlocked ? "mine" : "theirs"}`, children: iBlocked ? "You blocked this user. Unblock to send messages again." : "This chat is blocked by the other user. You cannot send messages here." })), _jsx("div", { className: "conv-messages", ref: scrollRef, onScroll: closeMessageMenu, children: visibleMessages.length === 0 ? (_jsx("div", { className: "conv-empty", children: "No messages yet. Say hello \uD83D\uDC4B" })) : (visibleMessages.map((msg) => {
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
                            : (replyMessage.text || "Message unavailable");
                    return (_jsxs("div", { id: `message-${msg.id}`, className: `msg-row ${mine ? "mine" : "other"} ${highlightedMessageId === msg.id ? "msg-highlighted" : ""}`, children: [isGroup && !mine && senderProfile && _jsx("div", { className: "msg-sender-name", children: senderProfile.nickname }), _jsxs("div", { className: "msg-bubble-wrap", children: [_jsxs("div", { className: `msg-bubble ${(deletedEverywhere || unsent) ? "deleted-msg" : ""}`, style: (!deletedEverywhere && !unsent && !msg.replyTo && (isJumboEmojiMessage(msg.text) || parseMediaMessage(msg.text)?.mediaType === "sticker")) ? { background: "transparent", border: "none", boxShadow: "none", padding: "2px 0" } : undefined, onClick: (event) => !(deletedEverywhere || unsent) && toggleMessageMenu(event, msg.id), children: [!deletedEverywhere && !unsent && msg.replyTo && (_jsxs("button", { type: "button", className: `msg-reply-preview ${replyAvailable ? "" : "unavailable"}`, onClick: (event) => {
                                                    event.stopPropagation();
                                                    if (replyAvailable) {
                                                        scrollToMessage(msg.replyTo.messageId);
                                                    }
                                                    else {
                                                        setToast({ type: "info", message: "The original message is no longer available." });
                                                    }
                                                }, "aria-disabled": !replyAvailable, title: replyAvailable ? "Jump to original message" : "Original message unavailable", children: [_jsxs("span", { className: "msg-reply-name", children: ["\u21A9 ", replyLabel] }), _jsx("span", { className: "msg-reply-text", children: replyText })] })), _jsx("span", { className: "msg-main-text", children: deletedEverywhere ? "This message was deleted" : unsent ? "This message was unsent" : renderMessageContent(msg.text, msg) }), !deletedEverywhere && !unsent && msg.editedAt && _jsx("span", { className: "msg-edited", children: " edited" })] }), reactions.length > 0 && !deletedEverywhere && !unsent && (isGroup ? (_jsxs("div", { className: "msg-reactions-display msg-reactions-with-avatars", "aria-label": `${reactionEntries.length} reaction${reactionEntries.length === 1 ? "" : "s"}`, children: [reactionEntries.slice(0, 8).map(({ uid, emoji, profile }) => (_jsxs("span", { className: "msg-reaction-person", title: `${profile?.nickname || "Group member"} reacted ${emoji}`, children: [_jsx(Avatar, { photoURL: profile?.photoURL || "", nickname: profile?.nickname || "?", size: 22 }), _jsx("span", { className: "msg-reaction-emoji", children: emoji })] }, uid))), reactionEntries.length > 8 && _jsxs("span", { className: "msg-reaction-extra", title: `${reactionEntries.length - 8} more reactions`, children: ["+", reactionEntries.length - 8] })] })) : (_jsx("div", { className: "msg-reactions-display", children: reactions.slice(0, 6).map((emoji, idx) => _jsx("span", { children: emoji }, `${emoji}-${idx}`)) }))), openMenuId === msg.id && !deletedEverywhere && !unsent && (_jsx(MessageMenu, { isMine: mine, canEdit: canModify, canUnsend: canModify, isPinned: pinnedMessage?.id === msg.id, onReply: () => startReply(msg), onPin: () => handleTogglePin(msg), onForward: () => openForwardModal(msg), onCopy: () => { navigator.clipboard?.writeText(String(msg.text || "").replace(/^🔥BURN1:/, "")); setToast({ type: "success", message: "Message copied." }); }, onEdit: () => startEdit(msg), onUnsend: () => requestDelete(msg.id, "unsend"), onDeleteForMe: () => requestDelete(msg.id, "me"), onReact: (emoji) => reactToMessage(msg.id, emoji), anchorRect: menuAnchorRect, onReport: () => { closeMessageMenu(); setReportTarget({ messageId: msg.id }); }, onClose: closeMessageMenu }))] }), !deletedEverywhere && msg.createdAt && (_jsxs("div", { className: `msg-time ${isGroup && mine ? "msg-time-group" : ""}`, children: [formatMessageDateTime(msg.createdAt), mine && !unsent && !isGroup && _jsxs("span", { className: "msg-seen-marker", children: [" \u00B7 ", seenText(msg)] }), mine && !unsent && isGroup && (seenMemberUids.length > 0 ? (_jsxs("span", { className: "msg-group-seen-avatars", "aria-label": `Seen by ${seenMemberUids.length} group member${seenMemberUids.length === 1 ? "" : "s"}`, children: [seenMemberUids.slice(0, 6).map((uid) => {
                                                const profile = memberProfiles[uid];
                                                return _jsx("span", { className: "msg-group-seen-avatar", title: `Seen by ${profile?.nickname || "Group member"}`, children: _jsx(Avatar, { photoURL: profile?.photoURL || "", nickname: profile?.nickname || "?", size: 18 }) }, uid);
                                            }), seenMemberUids.length > 6 && _jsxs("span", { className: "msg-group-seen-extra", title: `${seenMemberUids.length - 6} more members saw this message`, children: ["+", seenMemberUids.length - 6] })] })) : (_jsx("span", { className: "msg-group-sent-marker", children: " · Sent" })))] }))] }, msg.id));
                })) }), _jsx("div", { className: "conv-typing", children: typingUser && !chatBlocked ? `${isGroup ? "Someone" : (otherUser?.nickname || "Someone")} is typing…` : "" }), replyTarget && (_jsxs("div", { className: "composer-reply-bar", children: [_jsxs("div", { className: "composer-reply-copy", children: [_jsxs("div", { className: "composer-reply-name", children: ["Replying to ", getSenderName(replyTarget.senderId)] }), _jsx("div", { className: "composer-reply-text", children: replyTarget.unsent ? "Message unsent" : replyTarget.text })] }), _jsx("button", { className: "icon-btn icon-sm", type: "button", onClick: () => setReplyTarget(null), title: "Cancel reply", children: "\u00D7" })] })), _jsxs("div", { className: "conv-input-row", style: { position: "sticky", bottom: 0, zIndex: 10, paddingBottom: "max(12px, env(safe-area-inset-bottom, 12px))" }, children: [
                    _jsx("button", { type: "button", className: "icon-btn emoji-toggle-btn", onClick: () => setShowEmojiPicker((v) => !v), title: "Insert emoji", children: "😊" }),
                    _jsx("input", { ref: mediaInputRef, type: "file", accept: "image/*,video/*", className: "visually-hidden-file", onChange: handleMediaFileSelect, disabled: chatBlocked || uploadingMedia }),
                    _jsx("button", { type: "button", className: "icon-btn", onClick: () => mediaInputRef.current?.click(), title: "Send Photo or Video (24h auto-delete)", disabled: chatBlocked || uploadingMedia, children: uploadingMedia ? "⏳" : "📷" }),
                    _jsx("button", { type: "button", className: "icon-btn", onClick: toggleVoiceRecording, title: recordingVoice ? "Tap to stop & send voice note" : "Record Voice Note (max 20s)", disabled: chatBlocked || uploadingMedia, style: recordingVoice ? { background: "rgba(239, 68, 68, 0.25)", color: "#f87171", borderColor: "#ef4444" } : undefined, children: recordingVoice ? "⏹️" : "🎤" }),
                    _jsx("button", { type: "button", className: "icon-btn", onClick: () => setBurnMode((v) => !v), title: "Toggle Burn-on-Read (1-Time View Message, self-destructs 10s after reading)", disabled: chatBlocked, style: burnMode ? { background: "rgba(245, 158, 11, 0.22)", color: "#fbbf24", border: "1px solid rgba(245, 158, 11, 0.5)" } : undefined, children: "🔥" }),
                    _jsx("button", { type: "button", className: "icon-btn", onClick: () => setShowPollModal(true), title: "Create Encrypted Poll", disabled: chatBlocked, children: "📊" }),
                    _jsx("input", { ref: inputRef, value: text, onChange: (e) => { setText(e.target.value); updateTyping(e.target.value); }, onKeyDown: (e) => {
                            if (e.key === "Enter" && !e.nativeEvent?.isComposing) {
                                e.preventDefault();
                                sendMessage();
                            }
                        }, placeholder: chatBlocked ? "Blocked chat" : "Type a message…", maxLength: 4000, disabled: chatBlocked }), _jsx("button", { className: "conv-send-btn", onClick: sendMessage, title: "Send", disabled: chatBlocked || !text.trim(), children: sending ? "…" : "➤" })] }), pendingDelete && (_jsx(ConfirmModal, { title: pendingDelete.mode === "unsend" ? "Unsend this message?" : "Delete for you?", body: pendingDelete.mode === "unsend"
                    ? "This replaces the message with an unsent notice for everyone. This is available only for 15 minutes after sending."
                    : "This message will be hidden from your view only. Other group members may still see it.", confirmText: pendingDelete.mode === "unsend" ? "Unsend" : "Delete", danger: true, onConfirm: confirmDelete, onCancel: () => setPendingDelete(null) })), editTarget && (_jsx("div", { className: "modal-overlay", onClick: () => !savingEdit && setEditTarget(null), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: "Edit message" }), _jsxs("div", { className: "modal-body", children: [_jsx("textarea", { className: "settings-textarea", value: editText, onChange: (e) => setEditText(e.target.value), maxLength: 4000, rows: 4 }), _jsx("div", { className: "settings-note", children: "Messages can be edited only within 15 minutes." })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", disabled: savingEdit, onClick: () => setEditTarget(null), children: "Cancel" }), _jsx("button", { disabled: savingEdit || !editText.trim(), onClick: saveEdit, children: savingEdit ? "Saving…" : "Save Edit" })] })] }) })), groupInfoOpen && isGroup && (_jsx("div", { className: "modal-overlay", onClick: closeGroupInfo, children: _jsxs("div", { className: "modal group-modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: "Group Info" }), _jsxs("div", { className: "modal-body", children: [_jsxs("div", { className: "group-photo-editor", children: [_jsx(Avatar, { photoURL: groupPhotoDraft, nickname: headerTitle, size: 76 }), _jsx("div", { className: "group-photo-actions", children: isGroupAdmin ? (_jsxs(_Fragment, { children: [_jsx("label", { className: "button-like ghost", htmlFor: "edit-group-photo", children: groupPhotoBusy ? "Preparing…" : "Choose picture" }), _jsx("input", { id: "edit-group-photo", className: "visually-hidden-file", type: "file", accept: "image/*", disabled: groupBusy || groupPhotoBusy, onChange: (e) => {
                                                            const file = e.target.files?.[0];
                                                            e.target.value = "";
                                                            chooseGroupPhoto(file);
                                                        } }), groupPhotoDraft && (_jsx("button", { className: "ghost", type: "button", disabled: groupBusy || groupPhotoBusy, onClick: () => setGroupPhotoDraft(""), children: "Remove" })), _jsx("button", { type: "button", disabled: groupBusy || groupPhotoBusy || groupPhotoDraft === (conversation?.photoURL || ""), onClick: saveGroupPhoto, children: "Save Picture" }), _jsx("div", { className: "settings-note", children: "The image is compressed before being stored in Firestore." })] })) : (_jsx("div", { className: "settings-note", children: "Only a group admin can change the group picture." })) })] }), _jsxs("div", { className: "auth-field", children: [_jsx("label", { children: "Group name" }), _jsxs("div", { className: "search-row compact", children: [_jsx("input", { value: groupNameDraft, onChange: (e) => setGroupNameDraft(e.target.value), maxLength: 32, disabled: !isGroupAdmin || groupBusy }), isGroupAdmin && _jsx("button", { onClick: saveGroupName, disabled: groupBusy || groupNameDraft.trim().length < 3, children: "Rename" })] })] }), isGroupAdmin && (_jsxs("div", { className: "auth-field", children: [_jsx("label", { children: "Add member by SK-ID" }), _jsxs("div", { className: "search-row compact", children: [_jsx("input", { value: groupAddSkId, onChange: (e) => setGroupAddSkId(e.target.value.toUpperCase().replace(/\s+/g, "") || "SK-"), onBlur: () => setGroupAddSkId((v) => normalizeSkId(v) || "SK-"), onKeyDown: (e) => e.key === "Enter" && addGroupMember(), maxLength: 9, disabled: groupBusy }), _jsx("button", { onClick: addGroupMember, disabled: groupBusy, children: "Add" })] })] })), _jsxs("div", { className: "group-member-list", children: [_jsxs("div", { className: "settings-note", children: [participants.length, " members"] }), participants.map((uid) => {
                                            const profile = memberProfiles[uid];
                                            const isAdminMember = admins.includes(uid) || conversation?.createdBy === uid;
                                            return (_jsxs("div", { className: "group-member-row", children: [_jsx(Avatar, { photoURL: profile?.photoURL, nickname: profile?.nickname || "?", size: 32 }), _jsxs("div", { children: [_jsxs("div", { className: "group-member-name", children: [profile?.nickname || "Unknown member", " ", uid === myUid ? "(You)" : ""] }), _jsxs("div", { className: "group-member-sub", children: [profile?.skid || "", " ", isAdminMember ? "• Admin" : ""] })] }), isGroupAdmin && uid !== myUid && (_jsx("button", { className: "icon-btn danger icon-sm", onClick: () => removeGroupMember(uid), disabled: groupBusy, children: "\u00D7" }))] }, uid));
                                        })] })] }), conversation?.createdBy === myUid && (_jsx("div", { className: "settings-note", children: "The group creator cannot leave until ownership-transfer support is added." })), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "danger", disabled: groupBusy || conversation?.createdBy === myUid, onClick: leaveGroup, title: conversation?.createdBy === myUid ? "Group creator cannot leave" : "Leave group", children: "Leave Group" }), _jsx("button", { className: "ghost", disabled: groupBusy || groupPhotoBusy, onClick: closeGroupInfo, children: "Close" })] })] }) })), pendingBlock && (_jsx(ConfirmModal, { title: pendingBlock === "block" ? "Block this user?" : "Unblock this user?", body: pendingBlock === "block"
                    ? "This stops both sides from sending messages in this chat until you unblock them. The old messages stay visible."
                    : "You and this user will be able to send messages in this chat again.", confirmText: pendingBlock === "block" ? "Block" : "Unblock", danger: pendingBlock === "block", onConfirm: confirmBlockChange, onCancel: () => setPendingBlock(null) })), reportTarget && (_jsx(ReportModal, { targetName: reportTarget === "user" ? (otherUser?.nickname || "this user") : reportTarget === "group" ? (conversation?.name || "this group") : "this message", submitting: submittingReport, onSubmit: submitReport, onCancel: () => setReportTarget(null) })), showEmojiPicker && _jsx(EmojiPicker, { onSelect: (emoji) => { setText((prev) => prev + emoji); setShowEmojiPicker(false); inputRef.current?.focus(); }, onSelectSticker: (stickerUrl) => { setShowEmojiPicker(false); sendMediaAttachment("sticker", stickerUrl, ""); }, onClose: () => setShowEmojiPicker(false) }),
        showWallpaperModal && _jsx(ChatWallpaperModal, { conversationId: id, onClose: () => { setShowWallpaperModal(false); setChatWallpaper(getChatWallpaperConfig(id)); } }),
                        showChatInfoMenu && (_jsx("div", { className: "modal-overlay", onClick: () => setShowChatInfoMenu(false), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), style: { maxWidth: "400px", width: "92vw", padding: "20px" }, children: [
            _jsxs("div", { style: { display: "flex", alignItems: "center", gap: "12px", paddingBottom: "14px", marginBottom: "14px", borderBottom: "1px solid var(--border)" }, children: [
                _jsx(Avatar, { photoURL: isGroup ? (conversation?.photoURL || "") : (otherUser?.photoURL || ""), nickname: headerTitle, size: 48, online: !isGroup && isActiveNow(otherUser) }),
                _jsxs("div", { style: { flex: 1, minWidth: 0 }, children: [
                    _jsx("div", { style: { fontWeight: 800, fontSize: "1.05rem", color: "var(--text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: headerTitle }),
                    _jsx("div", { style: { fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "monospace" }, children: headerSub }),
                    _jsx("div", { style: { fontSize: "0.74rem", color: "#34d399", fontWeight: 600, marginTop: "2px" }, children: "🔒 End-to-End Encrypted (AES-256-GCM)" })
                ] })
            ] }),
            _jsxs("div", { style: { display: "flex", flexDirection: "column", gap: "8px" }, children: [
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
        toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
