import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { addDoc, collection, onSnapshot, query, where, limit, orderBy, serverTimestamp, doc, setDoc, deleteDoc, updateDoc, getDoc, arrayUnion, arrayRemove, increment, Timestamp, writeBatch, deleteField, } from "firebase/firestore";
import { encryptMessage, decryptMessage, getCachedPublicKey, encryptGroupMessage, decryptGroupMessage } from "../utils/crypto.js";
import { auth, db } from "../firebase.js";
import withTimeout from "../utils/withtimeout.js";
import { showMessageNotification } from "../utils/notifications.js";
import Avatar from "../components/avatar.js";
import EmojiPicker from "../components/emojipicker.js";
import RetentionModal from "../components/retentionmodal.js";
import WikipediaThemeModal from "../components/wikipediathememodal.js";
import { formatRetentionLabel, DEFAULT_RETENTION_MS } from "../utils/retention.js";
import CustomNicknameModal from "../components/customnicknamemodal.js";
import { getCustomNickname, getEffectiveNickname } from "../utils/customnicknames.js";

import ChatWallpaperModal, { getChatWallpaperConfig } from "../components/chatwallpapermodal.js";

import Toast from "../components/toast.js";
import ConfirmModal from "../components/confirmmodal.js";
import MessageMenu from "../components/messagemenu.js";
import ReportModal from "../components/reportmodal.js";
import { normalizeSkId, isValidSkId } from "../utils/skid.js";
import { formatMessageDateTime, toMillis } from "../utils/time.js";
import { compressAvatar } from "../utils/avatarimage.js";
const ACTIVE_WINDOW_MS = 12 * 60 * 1000;
const MESSAGE_RETENTION_DAYS = 7;
const MESSAGE_RETENTION_MS = MESSAGE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const TYPING_WRITE_INTERVAL_MS = 3000;
const TYPING_IDLE_CLEAR_MS = 2500;
const isAllowedReaction = (emoji) => typeof emoji === "string" && emoji.trim().length > 0 && emoji.length <= 16;
const ALLOWED_REACTIONS = { has: (e) => isAllowedReaction(e) };
const toMs = toMillis;
const isActiveNow = (profile) => Date.now() - toMs(profile?.lastSeen) < ACTIVE_WINDOW_MS;
const getMessageExpiry = (customMs) => Timestamp.fromMillis(Date.now() + (customMs || MESSAGE_RETENTION_MS));
function isExpiredMessage(message) {
    if (!message || !message.seenAt) {
        // Core Architectural Rule: An unseen message NEVER disappears before being read!
        return false;
    }
    const seenMs = toMs(message.seenAt) || toMs(message.readAt);
    if (!seenMs) return false;
    const duration = message.retentionMs || (message.expiresAt ? (toMs(message.expiresAt) - seenMs) : DEFAULT_RETENTION_MS);
    const expiresAtMs = message.expiresAt ? toMs(message.expiresAt) : (seenMs + duration);
    return expiresAtMs <= Date.now();
}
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
export default function Conversation() {
    const { id } = useParams();
    const navigate = useNavigate();
    const myUid = auth.currentUser?.uid;
    const [text, setText] = useState("");
    const [messages, setMessages] = useState([]);
    const [typingUser, setTypingUser] = useState(false);
    const [otherUser, setOtherUser] = useState(null);
    const [memberProfiles, setMemberProfiles] = useState({});
    const [conversation, setConversation] = useState(null);
    const [myProfile, setMyProfile] = useState(null);
    const [chatWallpaper, setChatWallpaper] = useState(() => getChatWallpaperConfig(id));
    const [messageLimit, setMessageLimit] = useState(50);
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [showChatDetailsModal, setShowChatDetailsModal] = useState(false);
    const [showWallpaperModal, setShowWallpaperModal] = useState(false);
    const [showNicknameModal, setShowNicknameModal] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [showE2eeModal, setShowE2eeModal] = useState(false);
    const [showWikiModal, setShowWikiModal] = useState(false);
    const [retentionMs, setRetentionMs] = useState(DEFAULT_RETENTION_MS);
    const [showRetentionModal, setShowRetentionModal] = useState(false);
    const [currentTime, setCurrentTime] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const insertEmoji = (emoji) => {
        setText((prev) => prev + emoji);
        inputRef.current?.focus();
    };

    const handleSaveRetention = async (newMs) => {
        setRetentionMs(newMs);
        setShowRetentionModal(false);
        if (id) {
            try {
                await updateDoc(doc(db, "conversations", id), { retentionMs: newMs });
                setToast({ type: "success", message: `Retention updated to ${formatRetentionLabel(newMs)}.` });
            } catch (err) {
                console.warn("Failed to update retention:", err);
            }
        }
    };

    useEffect(() => {
        setChatWallpaper(getChatWallpaperConfig(id));
    }, [id]);

    useEffect(() => {
        const handleWallpaperUpdate = (e) => {
            const detail = e?.detail;
            if (!detail) {
                setChatWallpaper(getChatWallpaperConfig(id));
                return;
            }
            if (!detail.chatId || detail.chatId === id || detail.conversationId === id) {
                setChatWallpaper({
                    url: detail.url || "",
                    opacity: detail.opacity !== undefined ? detail.opacity : 0.35,
                    blur: detail.blur !== undefined ? detail.blur : 0
                });
            }
        };
        window.addEventListener("silentkey:wallpaper-updated", handleWallpaperUpdate);
        window.addEventListener("silentkey:wallpaper-changed", handleWallpaperUpdate);
        return () => {
            window.removeEventListener("silentkey:wallpaper-updated", handleWallpaperUpdate);
            window.removeEventListener("silentkey:wallpaper-changed", handleWallpaperUpdate);
        };
    }, [id]);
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
    const lastSendTimeRef = useRef(0);
    const decryptedCacheRef = useRef(new Map());
    const [toast, setToast] = useState(null);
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
    const typingClearTimerRef = useRef(null);
    const conversationStateRef = useRef(null);
    const otherUserRef = useRef(null);
    const memberProfilesRef = useRef({});
    const loadedParticipantsKeyRef = useRef("");
    const isGroup = conversation?.type === "group";
    const isAdminUser = Boolean(
        auth.currentUser?.email === "chaitanyakumar47225@gmail.com" ||
        auth.currentUser?.uid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || auth.currentUser?.uid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1" ||
        auth.currentUser?.claims?.admin
    );
    const conversationReady = Boolean(conversation && (conversation.participants?.includes(myUid) || isAdminUser));
    const participants = Array.isArray(conversation?.participants) ? conversation.participants : [];
    const admins = Array.isArray(conversation?.admins) ? conversation.admins : [];
    const isGroupAdmin = isGroup && (admins.includes(myUid) || conversation?.createdBy === myUid);
    const blockedBy = Array.isArray(conversation?.blockedBy) ? conversation.blockedBy : [];
    const currentUid = auth.currentUser?.uid || myUid;
    const otherUid = !isGroup ? conversation?.participants?.find((uid) => uid !== currentUid) : null;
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
            if (!cancelled && snap.exists())
                setMyProfile({ ...snap.data(), uid: myUid });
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
                    // Wait for auth to settle instead of showing loadError immediately
                    return;
                }
                let convoSnap = await withTimeout(getDoc(doc(db, "conversations", id)), 12000, "conversation load");
                if (cancelled)
                    return;
                let convoData = convoSnap.exists() ? convoSnap.data() : null;

                // If conversation does not exist, auto-create private conversation if id is valid deterministic format
                if (!convoData) {
                    const parts = id.split("_");
                    if (parts.length === 2 && (parts[0] === currentUid || parts[1] === currentUid)) {
                        console.info("[Silent Key] Auto-initializing private conversation:", id);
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
                            retentionMs: DEFAULT_RETENTION_MS
                        };
                        try {
                            await setDoc(doc(db, "conversations", id), convoData);
                        } catch (initErr) {
                            console.warn("[Silent Key] Conversation auto-create note:", initErr);
                        }
                    } else {
                        console.warn("[Silent Key] Conversation document does not exist:", id);
                        setLoadError(true);
                        setLoading(false);
                        return;
                    }
                }

                const isUserAdmin = Boolean(
                    auth.currentUser?.email === "chaitanyakumar47225@gmail.com" ||
                    (currentUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || currentUid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1")
                );
                if (!Array.isArray(convoData.participants) || (!convoData.participants.includes(currentUid) && !isUserAdmin)) {
                    console.warn("[Silent Key] Current user is not a participant in conversation:", id, currentUid);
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
                            const userSnap = await withTimeout(getDoc(doc(db, "users", targetUid)), 8000, "other user load");
                            if (userSnap.exists()) {
                                const profile = { ...userSnap.data(), uid: targetUid };
                                otherUserRef.current = profile;
                                setOtherUser(profile);
                            } else {
                                const fallbackProfile = {
                                    uid: targetUid,
                                    nickname: ((targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || targetUid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1")) ? "Silent Key Owner" : "Friend",
                                    skid: ((targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || targetUid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1")) ? "SK-ADM999" : targetUid.slice(0, 8),
                                    photoURL: ""
                                };
                                otherUserRef.current = fallbackProfile;
                                setOtherUser(fallbackProfile);
                            }
                        } catch (otherErr) {
                            console.warn("Could not load other user profile:", otherErr);
                            const fallbackProfile = {
                                uid: targetUid,
                                nickname: ((targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || targetUid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1")) ? "Silent Key Owner" : "Friend",
                                skid: ((targetUid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || targetUid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1")) ? "SK-ADM999" : targetUid.slice(0, 8),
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
                console.error(err);
                if (!cancelled)
                    setLoadError(true);
            }
            if (!cancelled)
                setLoading(false);
        };
        load();
        return () => { cancelled = true; };
    }, [id, myUid, loadAttempt, markRead]);
    useEffect(() => {
        const unsub = onSnapshot(doc(db, "conversations", id), (snap) => {
            if (!snap.exists())
                return;
            const data = snap.data();
            conversationStateRef.current = data;
            setConversation(data);
            setLoading(false);
            setGroupNameDraft((current) => current || data.name || "");
            setGroupPhotoDraft((current) => current || data.photoURL || "");
            if (data.type === "group")
                loadProfiles(data.participants || []);
        }, (err) => console.error("Conversation metadata listener error:", err));
        return unsub;
    }, [id]);
    useEffect(() => {
        if (!conversationReady)
            return undefined;
        firstMessagesSnapshotRef.current = true;
        let unsub = null;
        let isCancelled = false;

        const setupListener = (useOrdering = true) => {
            if (isCancelled) return;
            let q;
            try {
                if (useOrdering) {
                    q = query(
                        collection(db, "messages"),
                        where("conversationId", "==", id),
                        orderBy("createdAt", "desc"),
                        limit(messageLimit || 50)
                    );
                } else {
                    q = query(
                        collection(db, "messages"),
                        where("conversationId", "==", id),
                        limit(messageLimit || 50)
                    );
                }
            } catch (err) {
                console.warn("[Silent Key] Query construct note:", err);
                q = query(collection(db, "messages"), where("conversationId", "==", id), limit(50));
            }

            unsub = onSnapshot(q, async (snap) => {
                setLoading(false);
                const arr = [];
                snap.forEach((d) => arr.push({ id: d.id, ...d.data() }));
                setHasMoreMessages(arr.length >= (messageLimit || 50));
                
                // Native E2EE Asynchronous Decryption
                let peerKey = otherUserRef.current?.publicKey || memberProfilesRef.current[otherUid]?.publicKey;
                if (!peerKey && otherUid) {
                    peerKey = await getCachedPublicKey(otherUid, db);
                }
                const decryptedArr = await Promise.all(arr.map(async (m) => {
                    if (!m.ciphertext || !m.iv) {
                        return m;
                    }
                    const cacheKey = `${m.id}_${m.ciphertext.slice(0, 16)}`;
                    if (decryptedCacheRef.current.has(cacheKey)) {
                        return { ...m, text: decryptedCacheRef.current.get(cacheKey) };
                    }
                    let plain = "";
                    if (isGroup) {
                        plain = await decryptGroupMessage(id, m);
                    } else {
                        if (peerKey) {
                            try {
                                plain = await decryptMessage(peerKey, m);
                            } catch { }
                        }
                        if (!plain || plain.startsWith("[Encrypted Message")) {
                            try {
                                const convoPlain = await decryptGroupMessage(id, m);
                                if (convoPlain) {
                                    plain = convoPlain;
                                }
                            } catch { }
                        }
                    }
                    if (!plain) {
                        plain = m.text || "[Encrypted Message]";
                    }
                    if (plain && !plain.startsWith("[Encrypted")) {
                        decryptedCacheRef.current.set(cacheKey, plain);
                    }
                    return { ...m, text: plain };
                }));

                // Mark unseen incoming messages as seen/read to start their custom retention timer!
                if (myUid) {
                    const unseenIncoming = arr.filter((m) => m.senderId && m.senderId !== myUid && !m.seenAt);
                    if (unseenIncoming.length > 0) {
                        const now = Timestamp.now();
                        const batch = writeBatch(db);
                        unseenIncoming.forEach((m) => {
                            const duration = m.retentionMs || conversationStateRef.current?.retentionMs || DEFAULT_RETENTION_MS;
                            const expiryTime = Timestamp.fromMillis(Date.now() + duration);
                            batch.update(doc(db, "messages", m.id), {
                                seenAt: serverTimestamp(),
                                readAt: serverTimestamp(),
                                expiresAt: expiryTime
                            });
                            m.seenAt = now;
                            m.readAt = now;
                            m.expiresAt = expiryTime;
                        });
                        batch.commit().catch((e) => console.warn("[Retention] Failed to record seenAt:", e));
                    }
                }

                const sortedDecrypted = sortMessagesAsc(decryptedArr);
                if (sortedDecrypted.length > 0) {
                    const latest = sortedDecrypted[sortedDecrypted.length - 1];
                    if (latest?.text && !latest.text.startsWith("[Encrypted")) {
                        try {
                            localStorage.setItem(`silentkey_last_msg_${id}`, latest.text);
                        } catch {}
                    }
                }
                setMessages(sortedDecrypted);
                const isFirstSnapshot = firstMessagesSnapshotRef.current;
                firstMessagesSnapshotRef.current = false;
                const incomingAdded = snap.docChanges().some((change) => {
                    const data = change.doc.data();
                    return change.type === "added" && data.senderId && data.senderId !== myUid;
                });
                if (incomingAdded) {
                    await markRead(true);
                }
                if (!isFirstSnapshot && incomingAdded && document.hidden) {
                    const newestIncoming = snap.docChanges()
                        .map((change) => ({ id: change.doc.id, ...change.doc.data() }))
                        .filter((m) => m.senderId && m.senderId !== myUid)
                        .sort((a, b) => (toMs(b.createdAt) || 0) - (toMs(a.createdAt) || 0))[0];
                    const latestConversation = conversationStateRef.current;
                    const latestOtherUser = otherUserRef.current;
                    const senderDisplayName = latestConversation?.type === "group"
                        ? (latestConversation?.name || "Silent Key Group")
                        : (latestOtherUser?.nickname || "Friend");
                    showMessageNotification({
                        title: "Silent Key",
                        senderName: senderDisplayName,
                        body: newestIncoming?.unsent
                            ? "Message unsent"
                            : (newestIncoming?.text || "New message"),
                        url: `/chat/${id}`,
                        tag: `silent-key-${id}`,
                    });
                }
            }, (err) => {
                console.warn("[Silent Key] Messages listener note:", err?.message || err);
                if (useOrdering) {
                    // Fallback to unindexed query if composite index is not deployed in Firestore
                    console.info("[Silent Key] Falling back to unindexed message query (sorted in-memory).");
                    setupListener(false);
                } else {
                    console.error("[Silent Key] Messages listener error:", err);
                    setLoadError(true);
                }
            });
        };

        setupListener(true);

        return () => {
            isCancelled = true;
            if (unsub) unsub();
        };
    }, [id, myUid, markRead, loadAttempt, conversationReady, messageLimit]);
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
    const sendMessage = async () => {
        const outgoingText = text.trim();
        if (!outgoingText || sending)
            return;
        if (!myUid || !conversationReady) {
            setToast({ type: "error", message: "This conversation is not ready yet. Please try again." });
            return;
        }
        // Client-side rate limiting: 1 message per second
        const now = Date.now();
        if (now - lastSendTimeRef.current < 1000) {
            setToast({ type: "warning", message: "Please wait a moment before sending another message." });
            return;
        }
        lastSendTimeRef.current = now;

        if (outgoingText.length > 4000) {
            setToast({ type: "error", message: "Messages are limited to 4,000 characters." });
            return;
        }
        if (chatBlocked) {
            setToast({ type: "info", message: iBlocked ? "Unblock this user before sending." : "You cannot send messages in this blocked chat." });
            return;
        }

        // Optimistically clear input immediately for snappy messaging UX
        setText("");
        const savedReplyTarget = replyTarget;
        setReplyTarget(null);
        setSending(true);

        try {
            const messageRef = doc(collection(db, "messages"));
            const conversationRef = doc(db, "conversations", id);

            // Strict E2EE Encryption for both 1-on-1 private and Group conversations
            let ciphertext = null;
            let iv = null;
            if (!isGroup) {
                let peerKey = otherUserRef.current?.publicKey || memberProfilesRef.current[otherUid]?.publicKey;
                if (!peerKey && otherUid) {
                    peerKey = await getCachedPublicKey(otherUid, db);
                }

                if (peerKey) {
                    try {
                        const enc = await encryptMessage(peerKey, outgoingText);
                        ciphertext = enc.ciphertext;
                        iv = enc.iv;
                    } catch (e) {
                        console.error("[E2EE] Pairwise encryption failed, using conversation key:", e);
                    }
                }

                // If peerKey was unavailable or failed, securely encrypt using conversation-derived AES-GCM-256 key
                if (!ciphertext || !iv) {
                    try {
                        const enc = await encryptGroupMessage(id, outgoingText);
                        ciphertext = enc.ciphertext;
                        iv = enc.iv;
                    } catch (e) {
                        console.error("[E2EE] Encryption failed:", e);
                        setToast({ type: "error", message: "E2EE Encryption Error: Message could not be securely encrypted. Not sent." });
                        setText(outgoingText);
                        setReplyTarget(savedReplyTarget);
                        setSending(false);
                        return;
                    }
                }
            } else {
                // Group Chat Zero-Knowledge AES-GCM 256 Encryption
                try {
                    const enc = await encryptGroupMessage(id, outgoingText);
                    ciphertext = enc.ciphertext;
                    iv = enc.iv;
                } catch (e) {
                    console.error("[Group E2EE] Encryption failed:", e);
                    setToast({ type: "error", message: "Group Encryption Error: Message could not be securely encrypted. Not sent." });
                    setText(outgoingText);
                    setReplyTarget(savedReplyTarget);
                    setSending(false);
                    return;
                }
            }

            // FAIL-CLOSED: Plaintext fallback is strictly prohibited!
            if (!ciphertext || !iv) {
                setToast({ type: "error", message: "Security Error: Message encryption verification failed. Not sent." });
                setText(outgoingText);
                setReplyTarget(savedReplyTarget);
                setSending(false);
                return;
            }

            const effectiveRetention = Math.floor(Number(retentionMs) || conversationStateRef.current?.retentionMs || DEFAULT_RETENTION_MS);

            const messageDoc = {
                conversationId: id,
                senderId: myUid,
                senderUid: myUid,
                replyTo: savedReplyTarget
                    ? { messageId: savedReplyTarget.id, senderId: savedReplyTarget.senderId }
                    : null,
                createdAt: serverTimestamp(),
                retentionMs: effectiveRetention,
                seenAt: null, // Timer strictly begins at seenAt, NOT at send time!
                readAt: null,
                expiresAt: null,
                deletedFor: [],
                reactions: {},
                editedAt: null,
                unsent: false,
                ciphertext: ciphertext,
                iv: iv,
                text: isGroup ? "[Encrypted Group Message]" : "[Encrypted Message]"
            };
            decryptedCacheRef.current.set(`${messageRef.id}_${ciphertext.slice(0, 16)}`, outgoingText);
            try {
                localStorage.setItem(`silentkey_last_msg_${id}`, outgoingText);
            } catch {}

            const batch = writeBatch(db);
            batch.set(messageRef, messageDoc);
            const conversationPatch = {
                lastMessage: isGroup ? "[Encrypted Group Message]" : "[Encrypted Message]",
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

            await withTimeout(batch.commit(), 25000, "message send");

            try {
                if (myTypingRef)
                    await deleteDoc(myTypingRef);
            }
            catch { /* ignore */ }
        }
        catch (err) {
            console.error("Message send failed:", err);
            setText(outgoingText);
            setReplyTarget(savedReplyTarget);
            setToast({ type: "error", message: "Failed to send. Please try again." });
        }
        finally {
            setSending(false);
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
                await withTimeout(batch.commit(), 25000, "delete message");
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
            const isEncrypted = Boolean(editTarget.ciphertext && editTarget.iv) || !isGroup;
            let newCiphertext = null;
            let newIv = null;
            const updatedFields = {
                editedAt: serverTimestamp()
            };

            if (!isGroup) {
                let peerKey = otherUserRef.current?.publicKey || memberProfilesRef.current[otherUid]?.publicKey;
                if (!peerKey && otherUid) {
                    peerKey = await getCachedPublicKey(otherUid, db);
                }

                if (peerKey) {
                    try {
                        const enc = await encryptMessage(peerKey, trimmed);
                        newCiphertext = enc.ciphertext;
                        newIv = enc.iv;
                    } catch (err) {
                        console.error("[E2EE] Failed to re-encrypt message edit with peer key:", err);
                    }
                }

                if (!newCiphertext || !newIv) {
                    try {
                        const enc = await encryptGroupMessage(id, trimmed);
                        newCiphertext = enc.ciphertext;
                        newIv = enc.iv;
                    } catch (err) {
                        console.error("[E2EE] Failed to re-encrypt message edit with conversation key:", err);
                        setToast({ type: "error", message: "Failed to securely re-encrypt message edit." });
                        setSavingEdit(false);
                        return;
                    }
                }

                updatedFields.ciphertext = newCiphertext;
                updatedFields.iv = newIv;
                updatedFields.text = "[Encrypted Message]";
                decryptedCacheRef.current.set(`${editTarget.id}_${newCiphertext.slice(0, 16)}`, trimmed);
            } else {
                // Group Chat Message Re-encryption
                try {
                    const enc = await encryptGroupMessage(id, trimmed);
                    newCiphertext = enc.ciphertext;
                    newIv = enc.iv;
                } catch (err) {
                    console.error("[Group E2EE] Failed to re-encrypt group message edit:", err);
                    setToast({ type: "error", message: "Failed to securely re-encrypt group message edit." });
                    setSavingEdit(false);
                    return;
                }
            }

            if (!newCiphertext || !newIv) {
                setToast({ type: "error", message: "Security Error: Re-encryption failed. Edit not saved." });
                setSavingEdit(false);
                return;
            }

            updatedFields.ciphertext = newCiphertext;
            updatedFields.iv = newIv;
            updatedFields.text = isGroup ? "[Encrypted Group Message]" : "[Encrypted Message]";
            decryptedCacheRef.current.set(`${editTarget.id}_${newCiphertext.slice(0, 16)}`, trimmed);

            const shouldUpdatePreview = (conversationStateRef.current?.lastMessageId === editTarget.id
                || (!conversationStateRef.current?.lastMessageId
                    && conversationStateRef.current?.lastSenderId === myUid
                    && conversationStateRef.current?.lastMessage === editTarget.text));

            const batch = writeBatch(db);
            batch.update(doc(db, "messages", editTarget.id), updatedFields);
            if (shouldUpdatePreview) {
                batch.update(doc(db, "conversations", id), {
                    lastMessage: isGroup ? "[Encrypted Group Message]" : "[Encrypted Message]",
                    lastMessageAt: serverTimestamp()
                });
            }
            await withTimeout(batch.commit(), 25000, "save edit");

            patchLocalMessage(editTarget.id, {
                text: trimmed,
                ciphertext: newCiphertext || editTarget.ciphertext,
                iv: newIv || editTarget.iv,
                editedAt: Timestamp.now()
            });

            setToast({ type: "success", message: "Message edited and securely re-encrypted." });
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
            let reportedPlaintext = "";
            if (reportedMessage) {
                reportedPlaintext = reportedMessage.text || "";
            } else {
                reportedPlaintext = allMessages.slice(-5).map(m => {
                    const sName = memberProfilesRef.current[m.senderId]?.nickname || (m.senderId === myUid ? "You" : (otherUserRef.current?.nickname || "Them"));
                    return `[${sName}]: ${m.text || "[empty]"}`;
                }).join("\n");
            }

            await addDoc(collection(db, "reports"), {
                reporterId: myUid,
                reportingUserId: myUid,
                reporterSkid: myProfile?.skid || "",
                reportedUid,
                reportedUserId: reportedUid,
                reportedSkid,
                conversationId: id,
                messageId: reportTarget?.messageId || null,
                reportedPlaintext,
                reason,
                note,
                status: "pending",
                actionTaken: "",
                reviewedAt: null,
                reviewedBy: null,
                timestamp: serverTimestamp(),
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
    const customAlias = otherUser ? (getCustomNickname(otherUser.skid) || getCustomNickname(otherUser.uid)) : "";
    const effectiveOtherName = customAlias || otherUser?.nickname || "Chat";
    const headerTitle = isGroup ? (conversation?.name || "Group") : effectiveOtherName;
    const headerSub = isGroup
        ? (typingUser && !chatBlocked ? "someone is typing…" : `${participants.length} members`)
        : (typingUser && !chatBlocked ? "typing…" : otherUser?.skid);
    return (_jsxs("div", { className: "conv-shell", style: { position: "relative", overflow: "hidden" }, children: [
        chatWallpaper?.url && _jsx("div", { className: "conv-custom-bg", style: { backgroundImage: `url("${chatWallpaper.url}")`, opacity: chatWallpaper.opacity !== undefined ? chatWallpaper.opacity : 0.25, filter: `blur(${chatWallpaper.blur || 0}px)` } }),_jsxs("div", { className: "conv-header", children: [_jsx("button", { className: "icon-btn conv-back", onClick: () => navigate("/chat"), title: "Back", children: "\u2190" }), isGroup ? (_jsxs(_Fragment, { children: [_jsx(Avatar, { photoURL: conversation?.photoURL || "", nickname: headerTitle, size: 40 }), _jsxs("div", { className: "conv-header-info conv-header-clickable", onClick: openGroupInfo, title: "Click for group details", children: [_jsxs("div", { className: "conv-header-name", children: [headerTitle, _jsx("span", { className: "conv-header-chevron", children: "▾" })] }), _jsx("div", { className: "conv-header-sub", children: headerSub })] })] })) : otherUser && (_jsxs(_Fragment, { children: [_jsx("div", { style: { cursor: "pointer" }, onClick: () => setShowChatDetailsModal(true), title: "Click for contact info & options", children: _jsx(Avatar, { photoURL: otherUser.photoURL, nickname: otherUser.nickname, size: 40, online: isActiveNow(otherUser) }) }), _jsxs("div", { className: "conv-header-info conv-header-clickable", onClick: () => setShowChatDetailsModal(true), title: "Click for contact info & options", children: [_jsxs("div", { className: "conv-header-name", style: { display: "flex", alignItems: "center", gap: "6px" }, children: [
                    effectiveOtherName,
                    customAlias && _jsx("span", { className: "conv-alias-pill", title: `Original: ${otherUser.nickname}`, children: "Private Alias" }),
                    _jsx("span", { className: "conv-header-chevron", children: "▾" })
                ] }), _jsx("div", { className: "conv-header-sub", children: headerSub })] })] })), _jsxs("div", { className: "conv-header-actions", children: [
isGroup ? (_jsx("button", { type: "button", className: "icon-btn", onClick: openGroupInfo, title: "Group info", children: "\uD83D\uDC65" })) : (_jsx("button", { type: "button", className: "icon-btn", onClick: () => setShowChatDetailsModal(true), title: "Chat options", children: "⋮" }))] })] }), chatBlocked && (_jsx("div", { className: `conv-block-banner ${iBlocked ? "mine" : "theirs"}`, children: iBlocked ? "You blocked this user. Unblock to send messages again." : "This chat is blocked by the other user. You cannot send messages here." })), _jsxs("div", { className: "conv-messages", ref: scrollRef, onScroll: closeMessageMenu, children: [hasMoreMessages && _jsx("div", { style: { textAlign: "center", padding: "8px 0 12px" }, children: _jsx("button", { type: "button", className: "button ghost sm", onClick: () => setMessageLimit((prev) => prev + 50), children: "↑ Load older messages" }) }), visibleMessages.length === 0 ? (_jsx("div", { className: "conv-empty", children: "No messages yet. Say hello \uD83D\uDC4B" })) : (visibleMessages.map((msg) => {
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
                    return (_jsxs("div", { id: `message-${msg.id}`, className: `msg-row ${mine ? "mine" : "other"} ${highlightedMessageId === msg.id ? "msg-highlighted" : ""}`, children: [isGroup && !mine && senderProfile && _jsx("div", { className: "msg-sender-name", children: senderProfile.nickname }), _jsxs("div", { className: "msg-bubble-wrap", children: [_jsxs("div", { className: `msg-bubble ${(deletedEverywhere || unsent) ? "deleted-msg" : ""}`, onClick: (event) => !(deletedEverywhere || unsent) && toggleMessageMenu(event, msg.id), children: [!deletedEverywhere && !unsent && msg.replyTo && (_jsxs("button", { type: "button", className: `msg-reply-preview ${replyAvailable ? "" : "unavailable"}`, onClick: (event) => {
                                                    event.stopPropagation();
                                                    if (replyAvailable) {
                                                        scrollToMessage(msg.replyTo.messageId);
                                                    }
                                                    else {
                                                        setToast({ type: "info", message: "The original message is no longer available." });
                                                    }
                                                }, "aria-disabled": !replyAvailable, title: replyAvailable ? "Jump to original message" : "Original message unavailable", children: [_jsxs("span", { className: "msg-reply-name", children: ["\u21A9 ", replyLabel] }), _jsx("span", { className: "msg-reply-text", children: replyText })] })), _jsx("span", { className: "msg-main-text", children: deletedEverywhere ? "This message was deleted" : unsent ? "This message was unsent" : msg.text }), !deletedEverywhere && !unsent && msg.editedAt && _jsx("span", { className: "msg-edited", children: " edited" })] }), reactions.length > 0 && !deletedEverywhere && !unsent && (isGroup ? (_jsxs("div", { className: "msg-reactions-display msg-reactions-with-avatars", "aria-label": `${reactionEntries.length} reaction${reactionEntries.length === 1 ? "" : "s"}`, children: [reactionEntries.slice(0, 8).map(({ uid, emoji, profile }) => (_jsxs("span", { className: "msg-reaction-person", title: `${profile?.nickname || "Group member"} reacted ${emoji}`, children: [_jsx(Avatar, { photoURL: profile?.photoURL || "", nickname: profile?.nickname || "?", size: 22 }), _jsx("span", { className: "msg-reaction-emoji", children: emoji })] }, uid))), reactionEntries.length > 8 && _jsxs("span", { className: "msg-reaction-extra", title: `${reactionEntries.length - 8} more reactions`, children: ["+", reactionEntries.length - 8] })] })) : (_jsx("div", { className: "msg-reactions-display", children: reactions.slice(0, 6).map((emoji, idx) => _jsx("span", { children: emoji }, `${emoji}-${idx}`)) }))), openMenuId === msg.id && !deletedEverywhere && !unsent && (_jsx(MessageMenu, { isMine: mine, canEdit: canModify, canUnsend: canModify, onReply: () => startReply(msg), onEdit: () => startEdit(msg), onUnsend: () => requestDelete(msg.id, "unsend"), onDeleteForMe: () => requestDelete(msg.id, "me"), onReact: (emoji) => reactToMessage(msg.id, emoji), anchorRect: menuAnchorRect, onReport: () => { closeMessageMenu(); setReportTarget({ messageId: msg.id }); }, onClose: closeMessageMenu }) )] }), !deletedEverywhere && msg.createdAt && (_jsxs("div", { className: `msg-time ${isGroup && mine ? "msg-time-group" : ""}`, children: [formatMessageDateTime(msg.createdAt), mine && !unsent && !isGroup && _jsxs("span", { className: "msg-seen-marker", children: [" \u00B7 ", seenText(msg)] }), mine && !unsent && isGroup && (seenMemberUids.length > 0 ? (_jsxs("span", { className: "msg-group-seen-avatars", "aria-label": `Seen by ${seenMemberUids.length} group member${seenMemberUids.length === 1 ? "" : "s"}`, children: [seenMemberUids.slice(0, 6).map((uid) => {
                                                const profile = memberProfiles[uid];
                                                return _jsx("span", { className: "msg-group-seen-avatar", title: `Seen by ${profile?.nickname || "Group member"}`, children: _jsx(Avatar, { photoURL: profile?.photoURL || "", nickname: profile?.nickname || "?", size: 18 }) }, uid);
                                            }), seenMemberUids.length > 6 && _jsxs("span", { className: "msg-group-seen-extra", title: `${seenMemberUids.length - 6} more members saw this message`, children: ["+", seenMemberUids.length - 6] })] })) : (_jsx("span", { className: "msg-group-sent-marker", children: " · Sent" })))] }))] }, msg.id));
                }))] }), _jsx("div", { className: "conv-typing", children: typingUser && !chatBlocked ? `${isGroup ? "Someone" : (otherUser?.nickname || "Someone")} is typing…` : "" }), replyTarget && (_jsxs("div", { className: "composer-reply-bar", children: [_jsxs("div", { className: "composer-reply-copy", children: [_jsxs("div", { className: "composer-reply-name", children: ["Replying to ", getSenderName(replyTarget.senderId)] }), _jsx("div", { className: "composer-reply-text", children: replyTarget.unsent ? "Message unsent" : replyTarget.text })] }), _jsx("button", { className: "icon-btn icon-sm", type: "button", onClick: () => setReplyTarget(null), title: "Cancel reply", children: "\u00D7" })] })), _jsxs("div", { className: "conv-input-row", children: [
                showEmojiPicker && _jsxs(_Fragment, { children: [
                    _jsx("div", { className: "emoji-picker-backdrop", onClick: () => setShowEmojiPicker(false) }),
                    _jsx(EmojiPicker, { onSelect: (e) => insertEmoji(e), onClose: () => setShowEmojiPicker(false) })
                ] }),
                _jsx("button", { type: "button", className: "conv-emoji-btn", onClick: (e) => { e.stopPropagation(); setShowEmojiPicker(!showEmojiPicker); }, title: "Emoji Picker", children: "😊" }),_jsx("input", { ref: inputRef, value: text, onChange: (e) => { setText(e.target.value); updateTyping(e.target.value); }, onKeyDown: (e) => {
                            if (e.key === "Enter" && !e.nativeEvent?.isComposing) {
                                e.preventDefault();
                                sendMessage();
                            }
                        }, placeholder: chatBlocked ? "Blocked chat" : "Type a message…", maxLength: 4000, disabled: chatBlocked || sending }), _jsx("button", { className: "conv-send-btn", onClick: sendMessage, title: "Send", disabled: chatBlocked || sending || !text.trim(), children: sending ? "…" : "➤" })] }), pendingDelete && (_jsx(ConfirmModal, { title: pendingDelete.mode === "unsend" ? "Unsend this message?" : "Delete for you?", body: pendingDelete.mode === "unsend"
                    ? "This replaces the message with an unsent notice for everyone. This is available only for 15 minutes after sending."
                    : "This message will be hidden from your view only. Other group members may still see it.", confirmText: pendingDelete.mode === "unsend" ? "Unsend" : "Delete", danger: true, onConfirm: confirmDelete, onCancel: () => setPendingDelete(null) })), editTarget && (_jsx("div", { className: "modal-overlay", onClick: () => !savingEdit && setEditTarget(null), children: _jsxs("div", { className: "modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: "Edit message" }), _jsxs("div", { className: "modal-body", children: [_jsx("textarea", { className: "settings-textarea", value: editText, onChange: (e) => setEditText(e.target.value), maxLength: 4000, rows: 4 }), _jsx("div", { className: "settings-note", children: "Messages can be edited only within 15 minutes." })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", disabled: savingEdit, onClick: () => setEditTarget(null), children: "Cancel" }), _jsx("button", { disabled: savingEdit || !editText.trim(), onClick: saveEdit, children: savingEdit ? "Saving…" : "Save Edit" })] })] }) })), groupInfoOpen && isGroup && (_jsx("div", { className: "modal-overlay", onClick: closeGroupInfo, children: _jsxs("div", { className: "modal group-modal", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "modal-title", style: { display: "flex", alignItems: "center", gap: "8px" }, children: [_jsx("span", { children: "👥" }), _jsx("span", { children: "Group Info" }), _jsx("span", { style: { fontSize: "0.72rem", background: "rgba(16,185,129,0.12)", color: "#10b981", border: "1px solid rgba(16,185,129,0.3)", borderRadius: "10px", padding: "2px 8px", marginLeft: "auto", fontWeight: "normal" }, children: "🛡️ Cloud Encrypted" })] }), _jsxs("div", { className: "modal-body", children: [_jsxs("div", { className: "group-photo-editor", children: [_jsx(Avatar, { photoURL: groupPhotoDraft, nickname: headerTitle, size: 76 }), _jsx("div", { className: "group-photo-actions", children: isGroupAdmin ? (_jsxs(_Fragment, { children: [_jsx("label", { className: "button-like ghost", htmlFor: "edit-group-photo", children: groupPhotoBusy ? "Preparing…" : "Choose picture" }), _jsx("input", { id: "edit-group-photo", className: "visually-hidden-file", type: "file", accept: "image/*", disabled: groupBusy || groupPhotoBusy, onChange: (e) => {
                                                            const file = e.target.files?.[0];
                                                            e.target.value = "";
                                                            chooseGroupPhoto(file);
                                                        } }), groupPhotoDraft && (_jsx("button", { className: "ghost", type: "button", disabled: groupBusy || groupPhotoBusy, onClick: () => setGroupPhotoDraft(""), children: "Remove" })), _jsx("button", { type: "button", disabled: groupBusy || groupPhotoBusy || groupPhotoDraft === (conversation?.photoURL || ""), onClick: saveGroupPhoto, children: "Save Picture" }), _jsx("div", { className: "settings-note", children: "The image is compressed before being stored in Firestore." })] })) : (_jsx("div", { className: "settings-note", children: "Only a group admin can change the group picture." })) })] }), _jsxs("div", { className: "auth-field", children: [_jsx("label", { children: "Group name" }), _jsxs("div", { className: "search-row compact", children: [_jsx("input", { value: groupNameDraft, onChange: (e) => setGroupNameDraft(e.target.value), maxLength: 32, disabled: !isGroupAdmin || groupBusy }), isGroupAdmin && _jsx("button", { onClick: saveGroupName, disabled: groupBusy || groupNameDraft.trim().length < 3, children: "Rename" })] })] }), isGroupAdmin && (_jsxs("div", { className: "auth-field", children: [_jsx("label", { children: "Add member by SK-ID" }), _jsxs("div", { className: "search-row compact", children: [_jsx("input", { value: groupAddSkId, onChange: (e) => setGroupAddSkId(e.target.value.toUpperCase().replace(/\s+/g, "") || "SK-"), onBlur: () => setGroupAddSkId((v) => normalizeSkId(v) || "SK-"), onKeyDown: (e) => e.key === "Enter" && addGroupMember(), maxLength: 9, disabled: groupBusy }), _jsx("button", { onClick: addGroupMember, disabled: groupBusy, children: "Add" })] })] })), _jsxs("div", { className: "group-member-list", children: [_jsxs("div", { className: "settings-note", children: [participants.length, " members"] }), participants.map((uid) => {
                                            const profile = memberProfiles[uid];
                                            const isAdminMember = admins.includes(uid) || conversation?.createdBy === uid;
                                            return (_jsxs("div", { className: "group-member-row", children: [_jsx(Avatar, { photoURL: profile?.photoURL, nickname: profile?.nickname || "?", size: 32 }), _jsxs("div", { children: [_jsxs("div", { className: "group-member-name", children: [profile?.nickname || "Unknown member", " ", uid === myUid ? "(You)" : ""] }), _jsxs("div", { className: "group-member-sub", children: [profile?.skid || "", " ", isAdminMember ? "• Admin" : ""] })] }), isGroupAdmin && uid !== myUid && (_jsx("button", { className: "icon-btn danger icon-sm", onClick: () => removeGroupMember(uid), disabled: groupBusy, children: "\u00D7" }))] }, uid));
                                        })] })] }), conversation?.createdBy === myUid && (_jsx("div", { className: "settings-note", children: "The group creator cannot leave until ownership-transfer support is added." })), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "danger", disabled: groupBusy || conversation?.createdBy === myUid, onClick: leaveGroup, title: conversation?.createdBy === myUid ? "Group creator cannot leave" : "Leave group", children: "Leave Group" }), _jsx("button", { className: "ghost", disabled: groupBusy || groupPhotoBusy, onClick: closeGroupInfo, children: "Close" })] })] }) })), pendingBlock && (_jsx(ConfirmModal, { title: pendingBlock === "block" ? "Block this user?" : "Unblock this user?", body: pendingBlock === "block"
                    ? "This stops both sides from sending messages in this chat until you unblock them. The old messages stay visible."
                    : "You and this user will be able to send messages in this chat again.", confirmText: pendingBlock === "block" ? "Block" : "Unblock", danger: pendingBlock === "block", onConfirm: confirmBlockChange, onCancel: () => setPendingBlock(null) })), reportTarget && (_jsx(ReportModal, { targetName: reportTarget === "user" ? (otherUser?.nickname || "this user") : reportTarget === "group" ? (conversation?.name || "this group") : "this message",
                reportedPlaintext: reportTarget?.messageId
                    ? (allMessages.find((m) => m.id === reportTarget.messageId)?.text || "")
                    : allMessages.slice(-5).map(m => {
                        const sName = memberProfilesRef.current[m.senderId]?.nickname || (m.senderId === myUid ? "You" : (otherUserRef.current?.nickname || "Them"));
                        return `[${sName}]: ${m.text || "[empty]"}`;
                    }).join("\n"),
                submitting: submittingReport,
                onSubmit: submitReport,
                onCancel: () => setReportTarget(null) })), showWallpaperModal && _jsx(ChatWallpaperModal, { conversationId: id, chatName: headerTitle, onClose: () => setShowWallpaperModal(false) }),
            showChatDetailsModal && otherUser && _jsx("div", { className: "modal-overlay", onClick: () => setShowChatDetailsModal(false), children: _jsxs("div", { className: "modal conv-details-modal", style: { maxWidth: "440px", width: "95vw" }, onClick: (e) => e.stopPropagation(), children: [
                _jsxs("div", { className: "conv-details-profile", style: { textAlign: "center", padding: "16px 0 12px" }, children: [
                    _jsx(Avatar, { photoURL: otherUser.photoURL, nickname: otherUser.nickname, size: 72, online: isActiveNow(otherUser) }),
                    _jsx("h3", { style: { margin: "10px 0 2px", fontSize: "1.2rem", color: "var(--text)" }, children: effectiveOtherName }),
                    customAlias && _jsxs("div", { style: { fontSize: "0.8rem", color: "var(--text-muted)" }, children: ["Original Name: ", otherUser.nickname] }),
                    _jsxs("div", { style: { fontSize: "0.82rem", color: "var(--primary)", marginTop: "4px", fontWeight: 600 }, children: ["SK-ID: ", otherUser.skid] }),
                    _jsxs("div", { style: { fontSize: "0.78rem", color: isActiveNow(otherUser) ? "#10b981" : "var(--text-muted)", marginTop: "2px" }, children: [
                        isActiveNow(otherUser) ? "● Active Now" : (otherUser.lastSeen ? `Last seen: ${formatMessageDateTime(otherUser.lastSeen)}` : "Offline")
                    ] }),
                    _jsx("div", { style: { display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.3)", borderRadius: "12px", padding: "3px 10px", fontSize: "0.76rem", color: "#10b981", marginTop: "8px" }, children: "🔒 End-to-End Encrypted" })
                ] }),
                _jsxs("div", { className: "conv-details-options", style: { display: "flex", flexDirection: "column", gap: "8px", margin: "12px 0 18px" }, children: [
                    _jsxs("button", { type: "button", className: "conv-details-item", onClick: () => { setShowChatDetailsModal(false); setShowNicknameModal(true); }, children: [
                        _jsx("span", { className: "conv-details-icon", children: "✏️" }),
                        _jsxs("div", { className: "conv-details-text", children: [
                            _jsx("div", { className: "conv-details-title", children: "Set Private Nickname" }),
                            _jsx("div", { className: "conv-details-desc", children: customAlias ? `Current alias: "${customAlias}"` : "Set a custom name visible only to you" })
                        ] }),
                        _jsx("span", { className: "conv-details-arrow", children: "›" })
                    ] }),
                    _jsxs("button", { type: "button", className: "conv-details-item", onClick: () => { setShowChatDetailsModal(false); setShowWallpaperModal(true); }, children: [
                        _jsx("span", { className: "conv-details-icon", children: "🖼️" }),
                        _jsxs("div", { className: "conv-details-text", children: [
                            _jsx("div", { className: "conv-details-title", children: "Chat Wallpaper & Google/Wiki Themes" }),
                            _jsx("div", { className: "conv-details-desc", children: chatWallpaper?.url ? "Custom wallpaper applied for this chat" : "Fetch cool web backgrounds or Wikipedia themes" })
                        ] }),
                        _jsx("span", { className: "conv-details-arrow", children: "›" })
                    ] }),
                    _jsxs("button", { type: "button", className: "conv-details-item", onClick: () => { setShowChatDetailsModal(false); setShowRetentionModal(true); }, children: [
                        _jsx("span", { className: "conv-details-icon", children: "⏱️" }),
                        _jsxs("div", { className: "conv-details-text", children: [
                            _jsx("div", { className: "conv-details-title", children: "Disappearing Messages" }),
                            _jsx("div", { className: "conv-details-desc", children: `Current retention: ${formatRetentionLabel(retentionMs)}` })
                        ] }),
                        _jsx("span", { className: "conv-details-arrow", children: "›" })
                    ] }),
                    _jsxs("button", { type: "button", className: "conv-details-item", onClick: () => { setShowChatDetailsModal(false); setShowE2eeModal(true); }, children: [
                        _jsx("span", { className: "conv-details-icon", children: "🔒" }),
                        _jsxs("div", { className: "conv-details-text", children: [
                            _jsx("div", { className: "conv-details-title", children: "Encryption Details" }),
                            _jsx("div", { className: "conv-details-desc", children: "Verify ECDH NIST P-256 & AES-GCM 256 keys" })
                        ] }),
                        _jsx("span", { className: "conv-details-arrow", children: "›" })
                    ] }),
                    _jsxs("button", { type: "button", className: `conv-details-item ${iBlocked ? "item-unblock" : "item-danger"}`, onClick: () => { setShowChatDetailsModal(false); setPendingBlock(iBlocked ? "unblock" : "block"); }, children: [
                        _jsx("span", { className: "conv-details-icon", children: iBlocked ? "✅" : "🚫" }),
                        _jsxs("div", { className: "conv-details-text", children: [
                            _jsx("div", { className: "conv-details-title", children: iBlocked ? "Unblock Contact" : "Block Contact" }),
                            _jsx("div", { className: "conv-details-desc", children: iBlocked ? "Restore ability to send and receive messages" : "Stop messages and calls from this user" })
                        ] }),
                        _jsx("span", { className: "conv-details-arrow", children: "›" })
                    ] }),
                    _jsxs("button", { type: "button", className: "conv-details-item item-danger", onClick: () => { setShowChatDetailsModal(false); setReportTarget("user"); }, children: [
                        _jsx("span", { className: "conv-details-icon", children: "🚩" }),
                        _jsxs("div", { className: "conv-details-text", children: [
                            _jsx("div", { className: "conv-details-title", children: "Report User" }),
                            _jsx("div", { className: "conv-details-desc", children: "Report harassment, abuse, or spam to moderators" })
                        ] }),
                        _jsx("span", { className: "conv-details-arrow", children: "›" })
                    ] })
                ] }),
                _jsx("div", { className: "modal-actions", children: [
                    _jsx("button", { type: "button", className: "button ghost", onClick: () => setShowChatDetailsModal(false), children: "Done" })
                ] })
            ] }) }),
            showNicknameModal && otherUser && _jsx(CustomNicknameModal, { targetUser: otherUser, onClose: () => setShowNicknameModal(false) }),
            showE2eeModal && _jsx("div", { className: "modal-overlay", onClick: () => setShowE2eeModal(false), children: _jsxs("div", { className: "modal e2ee-verify-modal", style: { maxWidth: "480px" }, onClick: (e) => e.stopPropagation(), children: [
                _jsxs("div", { className: "modal-title", style: { display: "flex", alignItems: "center", gap: "8px", color: "#10b981" }, children: [
                    _jsx("span", { children: "🔒" }),
                    _jsx("span", { children: "End-to-End Encryption Verified" })
                ] }),
                _jsx("p", { className: "modal-body", style: { margin: "8px 0 16px 0", fontSize: "0.9rem", color: "var(--text)" }, children: "This conversation is secured with browser-native Web Crypto API end-to-end encryption. Only participants hold the private decryption keys." }),
                _jsxs("div", { style: { display: "grid", gap: "8px", background: "var(--bg)", padding: "14px", borderRadius: "8px", border: "1px solid var(--border)", fontSize: "0.84rem", marginBottom: "16px" }, children: [
                    _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: "var(--text-muted)" }, children: "Key Agreement:" }), _jsx("strong", { style: { color: "#38bdf8" }, children: "ECDH NIST P-256" })] }),
                    _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: "var(--text-muted)" }, children: "Symmetric Cipher:" }), _jsx("strong", { style: { color: "#34d399" }, children: "AES-GCM 256-bit" })] }),
                    _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: "var(--text-muted)" }, children: "Key Derivation:" }), _jsx("strong", { style: { color: "#a78bfa" }, children: "HKDF-SHA256" })] }),
                    _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: "var(--text-muted)" }, children: "Keystore Isolation:" }), _jsx("strong", { style: { color: "#f59e0b" }, children: "Local IndexedDB" })] }),
                    _jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [_jsx("span", { style: { color: "var(--text-muted)" }, children: "Server Access:" }), _jsx("strong", { style: { color: "#ef4444" }, children: "Zero Plaintext Visibility" })] })
                ] }),
                _jsx("div", { className: "modal-actions", children: _jsx("button", { type: "button", className: "button", onClick: () => setShowE2eeModal(false), children: "Done" }) })
            ] }) }),
            showWikiModal && _jsx(WikipediaThemeModal, { conversationId: id, onClose: () => setShowWikiModal(false), onApplied: () => setToast({ type: "success", message: "Custom Wikipedia theme updated for this chat." }) }),
            showRetentionModal && _jsx(RetentionModal, { currentRetentionMs: retentionMs, onSave: handleSaveRetention, onClose: () => setShowRetentionModal(false) }),
            toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })] }));
}
