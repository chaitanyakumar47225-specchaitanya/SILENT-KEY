import { AngledBrandWatermark } from "../components/stealthlock.js?v=11.2.5.1";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { doc, getDoc, addDoc, updateDoc, collection, getDocs, query, where, arrayRemove, setDoc, Timestamp, serverTimestamp, } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=11.2.5.1";
import withTimeout from "../utils/withtimeout.js?v=11.2.5.1";
import Avatar from "../components/avatar.js?v=11.2.5.1";
import ChatCard, { formatCleanPreviewText } from "../components/chatcard.js?v=11.2.5.1";
import Toast from "../components/toast.js?v=11.2.5.1";
import ConfirmModal from "../components/confirmmodal.js?v=11.2.5.1";
import { SidebarAdCard } from "../components/sidebar.js?v=11.2.5.1";
import { normalizeSkId, isValidSkId } from "../utils/skid.js?v=11.2.5.1";
import { toMillis } from "../utils/time.js?v=11.2.5.1";
import { compressAvatar } from "../utils/avatarimage.js?v=11.2.5.1";
import { decryptChatPayload, ensureUserCryptoKey } from "../utils/crypto.js?v=11.2.5.1";
const ACTIVE_WINDOW_MS = 12 * 60 * 1000;
const MESSAGE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_GROUP_MEMBERS = 30;
const isActiveNow = (profile) => {
    const lastSeen = toMillis(profile?.lastSeen);
    return Boolean(lastSeen) && Date.now() - lastSeen < ACTIVE_WINDOW_MS;
};
const profileCache = new Map();
const PROFILE_LS_KEY = "silentkey_profile_cache_v1";
const PROFILE_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function formatPreviewIfMedia(text) {
    return formatCleanPreviewText(text);
}

async function getCachedProfile(uid) {
    if (profileCache.has(uid))
        return profileCache.get(uid);
    try {
        const raw = typeof localStorage !== "undefined" ? localStorage.getItem(PROFILE_LS_KEY) : null;
        if (raw) {
            const store = JSON.parse(raw);
            const entry = store?.[uid];
            if (entry && entry.cachedAt && (Date.now() - entry.cachedAt < PROFILE_CACHE_TTL_MS)) {
                profileCache.set(uid, entry.profile);
                return entry.profile;
            }
        }
    } catch {}
    const userSnap = await withTimeout(getDoc(doc(db, "users", uid)), 10000, "chat partner lookup");
    if (!userSnap.exists())
        return null;
    const profile = { ...userSnap.data(), uid };
    profileCache.set(uid, profile);
    try {
        if (typeof localStorage !== "undefined") {
            const raw = localStorage.getItem(PROFILE_LS_KEY);
            const store = raw ? JSON.parse(raw) : {};
            store[uid] = { cachedAt: Date.now(), profile };
            localStorage.setItem(PROFILE_LS_KEY, JSON.stringify(store));
        }
    } catch {}
    return profile;
}

export default function Chat() {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchId, setSearchId] = useState("SK-");
    const [chatListQuery, setChatListQuery] = useState("");
    const [activeFilter, setActiveFilter] = useState("all");
    const [favChatIds, setFavChatIds] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem("silentKeyFavChats_v11") || "{}");
        } catch {
            return {};
        }
    });
    const toggleFavChat = (convId) => {
        setFavChatIds((prev) => {
            const next = { ...prev, [convId]: !prev[convId] };
            try { localStorage.setItem("silentKeyFavChats_v11", JSON.stringify(next)); } catch {}
            return next;
        });
    };
    const [foundUser, setFoundUser] = useState(null);
    const [mySkId, setMySkId] = useState("");
    const [chats, setChats] = useState([]);
    const [loadingConnections, setLoadingConnections] = useState(false);
    const [searching, setSearching] = useState(false);
    const [toast, setToast] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [loadError, setLoadError] = useState(false);
    const [showGroupModal, setShowGroupModal] = useState(false);
    const [groupName, setGroupName] = useState("");
    const [groupSkId, setGroupSkId] = useState("SK-");
    const [groupMembers, setGroupMembers] = useState([]);
    const [groupBusy, setGroupBusy] = useState(false);
    const [groupPhotoURL, setGroupPhotoURL] = useState("");
    const [groupPhotoBusy, setGroupPhotoBusy] = useState(false);
    const didInitialConnectionsLoadRef = useRef(false);
    const handleSearchInput = (value) => {
        const upper = value.toUpperCase().replace(/\s+/g, "");
        setSearchId(upper || "SK-");
    };
    const handleGroupSkInput = (value) => {
        const upper = value.toUpperCase().replace(/\s+/g, "");
        setGroupSkId(upper || "SK-");
    };
    const loadConnections = async () => {
        const user = auth.currentUser;
        if (!user) {
            navigate("/");
            return;
        }
        setLoadingConnections(true);
        setLoadError(false);
        try {
            getDoc(doc(db, "users", user.uid)).then((snap) => {
                if (snap.exists()) {
                    const myData = snap.data();
                    if (myData.skid) {
                        setMySkId(myData.skid);
                        setDoc(doc(db, "skids", myData.skid), { uid: user.uid, skid: myData.skid }, { merge: true }).catch(() => {});
                    }
                    ensureUserCryptoKey(user.uid, myData, db).catch(() => {});
                }
            }).catch(() => {});
            const q = query(collection(db, "conversations"), where("participants", "array-contains", user.uid));
            const snap = await withTimeout(getDocs(q), 15000, "connections load");
            const rows = await Promise.all(snap.docs.map(async (conversationDoc) => {
                const convo = conversationDoc.data();
                const blockedBy = Array.isArray(convo.blockedBy) ? convo.blockedBy : [];
                const isGroup = convo.type === "group";
                // V5.1 used hiddenFor when the user pressed Delete, which removed the
                // person from the list and forced another SK-ID search. Private chats
                // are restored automatically in V5.2+; the action now clears history
                // for the current user while keeping the connection visible.
                if (isGroup && convo.hiddenFor?.includes(user.uid))
                    return null;
                if (!isGroup && convo.hiddenFor?.includes(user.uid)) {
                    updateDoc(doc(db, "conversations", conversationDoc.id), {
                        hiddenFor: arrayRemove(user.uid),
                    }).catch((err) => console.warn("Could not restore hidden private chat:", err));
                }
                const clearedAtMs = toMillis(convo.clearedAt?.[user.uid]);
                const lastMessageAtMs = toMillis(convo.lastMessageAt);
                const historyCleared = Boolean(clearedAtMs && (!lastMessageAtMs || lastMessageAtMs <= clearedAtMs));
                const previewExpired = Boolean(lastMessageAtMs && lastMessageAtMs <= Date.now() - MESSAGE_RETENTION_MS);
                const hidePreview = historyCleared;
                if (isGroup) {
                    return {
                        conversationId: conversationDoc.id,
                        type: "group",
                        nickname: convo.name || "Untitled Group",
                        skid: `Group • ${convo.participants?.length || 0} members`,
                        photoURL: convo.photoURL || "",
                        online: false,
                        lastMessage: hidePreview ? "" : formatPreviewIfMedia(await decryptChatPayload(convo.lastMessage || "No messages yet", {
                            conversationId: conversationDoc.id,
                            participants: convo.participants || [],
                            peerPublicKeyJwk: null,
                        })),
                        lastMessageAt: hidePreview ? 0 : (convo.lastMessageAt || 0),
                        lastSenderId: convo.lastSenderId || "",
                        unreadCount: hidePreview ? 0 : (convo.unread?.[user.uid] || 0),
                        blockedBy,
                    };
                }
                const otherUid = convo.participants?.find((participantUid) => participantUid !== user.uid);
                if (!otherUid)
                    return null;
                const partner = await getCachedProfile(otherUid);
                if (!partner)
                    return null;
                return {
                    conversationId: conversationDoc.id,
                    type: "private",
                    lastMessage: hidePreview ? "" : formatPreviewIfMedia(await decryptChatPayload(convo.lastMessage || "", {
                        conversationId: conversationDoc.id,
                        participants: convo.participants || [user.uid, otherUid],
                        peerPublicKeyJwk: partner?.publicKey || null,
                    })),
                    lastMessageAt: hidePreview ? 0 : (convo.lastMessageAt || 0),
                    lastSenderId: convo.lastSenderId || "",
                    unreadCount: hidePreview ? 0 : (convo.unread?.[user.uid] || 0),
                    blockedBy,
                    ...partner,
                    online: isActiveNow(partner),
                };
            }));
            const arr = rows.filter(Boolean);
            arr.sort((a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt));
            setChats(arr);
        }
        catch (err) {
            console.error(err);
            setLoadError(true);
            setToast({ type: "error", message: "Could not load connections. Please try again." });
        }
        setLoadingConnections(false);
    };
    useEffect(() => {
        if (didInitialConnectionsLoadRef.current)
            return;
        didInitialConnectionsLoadRef.current = true;
        loadConnections();
    }, []);

    useEffect(() => {
        try {
            const params = new URLSearchParams(location.search || window.location.search);
            const connectParam = params.get("connect") || params.get("to");
            const pendingSession = sessionStorage.getItem("silentkey_pending_connect");
            const pendingLocal = localStorage.getItem("silentkey_pending_connect");
            const targetSkId = connectParam || pendingSession || pendingLocal;

            if (targetSkId) {
                sessionStorage.removeItem("silentkey_pending_connect");
                localStorage.removeItem("silentkey_pending_connect");
                if (connectParam) {
                    window.history.replaceState({}, "", "/chat");
                }
                connectWithSkId(targetSkId);
            }
        } catch (e) {}
    }, [location.search]);

    const shareMyInviteLink = async () => {
        if (!mySkId) {
            setToast({ type: "info", message: "Loading your SK-ID..." });
            return;
        }
        const link = `https://silent-key.in/chat?connect=${mySkId}`;
        if (navigator.share) {
            try {
                await navigator.share({
                    title: "Chat on Silent Key",
                    text: "Chat with me on Silent Key without sharing phone numbers:",
                    url: link
                });
                return;
            } catch (e) {}
        }
        try {
            await navigator.clipboard.writeText(link);
            setToast({ type: "success", message: "Direct chat link copied to clipboard!" });
        } catch {
            setToast({ type: "info", message: link });
        }
    };

    const resolveTargetUidBySkId = async (id) => {
        try {
            const skidSnap = await withTimeout(getDoc(doc(db, "skids", id)), 10000, "SK-ID search");
            if (skidSnap.exists() && skidSnap.data()?.uid) {
                return skidSnap.data().uid;
            }
        } catch (e) {
            console.warn("skids lookup note:", e);
        }
        if (id === "SK-ADM999") {
            return "RWkRVggx3tSQhnk7FNNwnuOo2lv1";
        }
        return null;
    };

    const openOrCreatePrivateConversation = async (myUid, targetUid) => {
        let conversationId = null;
        let existingDoc = null;
        try {
            const q = query(collection(db, "conversations"), where("participants", "array-contains", myUid));
            const existing = await withTimeout(getDocs(q), 8000, "existing chat lookup");
            existing.forEach((d) => {
                const data = d.data();
                const isPrivate = data.type !== "group" && Array.isArray(data.participants) && data.participants.length === 2;
                if (isPrivate && data.participants.includes(targetUid)) {
                    conversationId = d.id;
                    existingDoc = data;
                }
            });
        } catch (e) {
            console.warn("existing conversations query note:", e);
        }

        if (!conversationId) {
            const deterministicId = [myUid, targetUid].sort().join("_");
            conversationId = deterministicId;
            try {
                const docRef = doc(db, "conversations", deterministicId);
                const snap = await getDoc(docRef).catch(() => null);
                if (!snap || !snap.exists()) {
                    const now = Timestamp.now();
                    await setDoc(docRef, {
                        type: "private",
                        participants: [myUid, targetUid],
                        createdAt: now,
                        lastMessage: "",
                        lastMessageAt: null,
                        lastMessageId: "",
                        lastSenderId: "",
                        unread: { [myUid]: 0, [targetUid]: 0 },
                        readAt: { [myUid]: now, [targetUid]: null },
                        clearedAt: { [myUid]: null, [targetUid]: null },
                        hiddenFor: [],
                        blockedBy: [],
                    });
                } else if (snap.data()?.hiddenFor?.includes(myUid)) {
                    await updateDoc(docRef, { hiddenFor: arrayRemove(myUid) }).catch(() => {});
                }
            } catch (e) {
                // conversation.js will also auto-initialize if needed
                console.warn("conversation init note:", e);
            }
        } else if (existingDoc?.hiddenFor?.includes(myUid)) {
            await updateDoc(doc(db, "conversations", conversationId), {
                hiddenFor: arrayRemove(myUid),
            }).catch(() => {});
        }
        return conversationId;
    };

    const connectWithSkId = async (rawId) => {
        const id = normalizeSkId(rawId);
        if (!id || !isValidSkId(id)) return;
        setSearchId(id);
        const currentUser = auth.currentUser;
        if (!currentUser?.uid) {
            sessionStorage.setItem("silentkey_pending_connect", id);
            localStorage.setItem("silentkey_pending_connect", id);
            return;
        }
        setSearching(true);
        setToast({ type: "info", message: `Connecting to ${id}…` });
        try {
            const targetUid = await resolveTargetUidBySkId(id);
            if (!targetUid) {
                setToast({ type: "error", message: `No user found with SK-ID ${id}` });
                setSearching(false);
                return;
            }
            if (targetUid === currentUser.uid) {
                setToast({ type: "info", message: "That is your own SK-ID invite link." });
                setSearching(false);
                return;
            }
            const conversationId = await openOrCreatePrivateConversation(currentUser.uid, targetUid);
            navigate(`/chat/${conversationId}`);
        } catch (err) {
            console.error("Direct connect error:", err);
            setToast({ type: "error", message: "Could not start direct chat. Please try searching the SK-ID manually." });
        } finally {
            setSearching(false);
        }
    };

    const searchUser = async () => {
        setFoundUser(null);
        const id = normalizeSkId(searchId);
        setSearchId(id || "SK-");
        if (!id || id === "SK-") {
            setToast({ type: "error", message: "Enter an SK-ID to search." });
            return;
        }
        if (!isValidSkId(id)) {
            setToast({ type: "error", message: "SK-ID must look like SK-ABC123." });
            return;
        }
        setSearching(true);
        try {
            const targetUid = await resolveTargetUidBySkId(id);
            if (!targetUid) {
                setToast({ type: "error", message: "No user found with that SK-ID." });
                setSearching(false);
                return;
            }
            if (targetUid === auth.currentUser.uid) {
                setToast({ type: "info", message: "That's your own SK-ID." });
                setSearching(false);
                return;
            }
            const userSnap = await withTimeout(getDoc(doc(db, "users", targetUid)), 10000, "user profile load");
            if (!userSnap.exists()) {
                setToast({ type: "error", message: "That profile no longer exists." });
                setSearching(false);
                return;
            }
            setFoundUser({ ...userSnap.data(), uid: targetUid });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Search failed. Please try again." });
        }
        setSearching(false);
    };

    const startChat = async () => {
        if (!foundUser)
            return;
        try {
            const myUid = auth.currentUser.uid;
            const otherUid = foundUser.uid;
            const conversationId = await openOrCreatePrivateConversation(myUid, otherUid);
            navigate(`/chat/${conversationId}`);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Unable to start chat. Please try again." });
        }
    };

    const addGroupMember = async () => {
        const id = normalizeSkId(groupSkId);
        setGroupSkId(id || "SK-");
        if (!id || id === "SK-") {
            setToast({ type: "error", message: "Enter an SK-ID to add." });
            return;
        }
        if (!isValidSkId(id)) {
            setToast({ type: "error", message: "SK-ID must look like SK-ABC123." });
            return;
        }
        if (groupMembers.length >= MAX_GROUP_MEMBERS - 1) {
            setToast({ type: "error", message: `Groups are limited to ${MAX_GROUP_MEMBERS} members for now.` });
            return;
        }
        setGroupBusy(true);
        try {
            const skidSnap = await withTimeout(getDoc(doc(db, "skids", id)), 10000, "group SK-ID search");
            if (!skidSnap.exists()) {
                setToast({ type: "error", message: "No user found with that SK-ID." });
                setGroupBusy(false);
                return;
            }
            const targetUid = skidSnap.data().uid;
            if (targetUid === auth.currentUser.uid) {
                setToast({ type: "info", message: "You are already in the group." });
                setGroupBusy(false);
                return;
            }
            if (groupMembers.some((m) => m.uid === targetUid)) {
                setToast({ type: "info", message: "This user is already added." });
                setGroupBusy(false);
                return;
            }
            const userSnap = await withTimeout(getDoc(doc(db, "users", targetUid)), 10000, "group member profile load");
            if (!userSnap.exists()) {
                setToast({ type: "error", message: "That profile no longer exists." });
                setGroupBusy(false);
                return;
            }
            setGroupMembers((arr) => [...arr, { ...userSnap.data(), uid: targetUid }]);
            setGroupSkId("SK-");
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not add member." });
        }
        setGroupBusy(false);
    };
    const createGroup = async () => {
        const myUid = auth.currentUser?.uid;
        const name = groupName.trim();
        if (!myUid)
            return;
        if (name.length < 3) {
            setToast({ type: "error", message: "Group name must be at least 3 characters." });
            return;
        }
        if (groupMembers.length < 1) {
            setToast({ type: "error", message: "Add at least one other user." });
            return;
        }
        setGroupBusy(true);
        try {
            const participants = [...new Set([myUid, ...groupMembers.map((m) => m.uid)])];
            const unread = {};
            const readAt = {};
            const now = Timestamp.now();
            participants.forEach((uid) => {
                unread[uid] = 0;
                readAt[uid] = uid === myUid ? now : null;
            });
            const clearedAt = {};
            participants.forEach((uid) => {
                clearedAt[uid] = null;
            });
            const groupRef = await addDoc(collection(db, "conversations"), {
                type: "group",
                name,
                photoURL: groupPhotoURL || "",
                createdBy: myUid,
                admins: [myUid],
                participants,
                createdAt: now,
                lastMessage: "Group created",
                lastMessageAt: now,
                lastMessageId: "",
                lastSenderId: myUid,
                unread,
                readAt,
                clearedAt,
                hiddenFor: [],
                blockedBy: [],
            });
            setShowGroupModal(false);
            setGroupName("");
            setGroupSkId("SK-");
            setGroupMembers([]);
            setGroupPhotoURL("");
            navigate(`/chat/${groupRef.id}`);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not create group. Check Firestore rules." });
        }
        setGroupBusy(false);
    };
    const chooseGroupPhoto = async (file) => {
        if (!file)
            return;
        setGroupPhotoBusy(true);
        try {
            const compressed = await compressAvatar(file, { maxSize: 192, maxBytes: 80000 });
            setGroupPhotoURL(compressed);
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: err.message || "Could not prepare group picture." });
        }
        setGroupPhotoBusy(false);
    };
    const clearChat = async (conversationId) => {
        try {
            await updateDoc(doc(db, "conversations", conversationId), {
                [`clearedAt.${auth.currentUser.uid}`]: serverTimestamp(),
                [`unread.${auth.currentUser.uid}`]: 0,
                [`readAt.${auth.currentUser.uid}`]: serverTimestamp(),
            });
            setChats((arr) => arr.map((chat) => (chat.conversationId === conversationId
                ? { ...chat, lastMessage: "", lastMessageAt: 0, unreadCount: 0 }
                : chat)));
            setToast({ type: "info", message: "Chat history cleared for you. The person stays in your list." });
        }
        catch (err) {
            console.error(err);
            setToast({ type: "error", message: "Could not clear chat. Please try again." });
        }
        setConfirmDelete(null);
    };
    const closeGroupModal = () => {
        if (groupBusy || groupPhotoBusy)
            return;
        setShowGroupModal(false);
        setGroupName("");
        setGroupSkId("SK-");
        setGroupMembers([]);
        setGroupPhotoURL("");
    };
    const unreadTotal = chats.filter((x) => (x.unreadCount || 0) > 0).length;
    const filteredChats = chats.filter((chat) => {
        if (activeFilter === "unread" && !(chat.unreadCount > 0)) return false;
        if (activeFilter === "favourites" && !favChatIds[chat.conversationId]) return false;
        if (activeFilter === "groups" && chat.type !== "group") return false;
        const q = chatListQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            (chat.nickname || "").toLowerCase().includes(q) ||
            (chat.skid || "").toLowerCase().includes(q) ||
            formatCleanPreviewText(chat.lastMessage || "").toLowerCase().includes(q)
        );
    });

    return (_jsxs("div", {
        className: "chat-page wa-chat-page",
        style: { position: "relative" },
        children: [
            _jsx(AngledBrandWatermark, { opacity: 0.09 }),
            _jsxs("div", {
                className: "wa-chats-header",
                children: [
                    _jsx("div", { className: "chat-page-title", children: "Chats" }),
                    _jsxs("div", {
                        className: "chats-head-actions",
                        children: [
                            _jsx("button", { className: "ghost sm", onClick: shareMyInviteLink, title: "Copy your direct invite link", children: "🔗 Invite Link" }),
                            _jsx("button", { className: "sm", onClick: () => setShowGroupModal(true), children: "➕ New Group" })
                        ]
                    })
                ]
            }),

            // Unified Search or Start New Chat by SK-ID Bar
            _jsxs("div", {
                className: "wa-unified-search-wrap",
                children: [
                    _jsxs("div", {
                        className: "wa-unified-search-bar",
                        children: [
                            _jsx("span", { className: "wa-search-icon", children: "🔍" }),
                            _jsx("input", {
                                value: chatListQuery,
                                onChange: (e) => {
                                    const val = e.target.value;
                                    setChatListQuery(val);
                                    const trimmed = val.trim().toUpperCase();
                                    if (trimmed.startsWith("SK-") || /^[A-Z]{3}[0-9]{3}$/.test(trimmed)) {
                                        handleSearchInput(trimmed);
                                    }
                                },
                                onKeyDown: (e) => {
                                    if (e.key === "Enter") {
                                        const trimmed = chatListQuery.trim().toUpperCase();
                                        if (trimmed.startsWith("SK-") || /^[A-Z]{3}[0-9]{3}$/.test(trimmed)) {
                                            const norm = normalizeSkId(trimmed);
                                            setSearchId(norm);
                                            connectWithSkId(norm);
                                        }
                                    }
                                },
                                placeholder: "Search or start a new chat (type name or SK-AAA111)…"
                            }),
                            chatListQuery && _jsx("button", {
                                type: "button",
                                className: "icon-btn icon-sm",
                                onClick: () => { setChatListQuery(""); setFoundUser(null); },
                                children: "×"
                            }),
                            (chatListQuery.trim().toUpperCase().startsWith("SK-") || /^[A-Z]{3}[0-9]{3}$/i.test(chatListQuery.trim())) && _jsx("button", {
                                type: "button",
                                className: "xs",
                                disabled: searching,
                                onClick: () => {
                                    const norm = normalizeSkId(chatListQuery.trim());
                                    setSearchId(norm);
                                    connectWithSkId(norm);
                                },
                                children: searching ? "…" : "Connect SK-ID →"
                            })
                        ]
                    }),

                    // WhatsApp Filter Pills: All | Unread | Favourites | Groups
                    _jsxs("div", {
                        className: "wa-filter-pills",
                        children: [
                            _jsx("button", {
                                type: "button",
                                className: `wa-filter-pill ${activeFilter === "all" ? "active" : ""}`,
                                onClick: () => setActiveFilter("all"),
                                children: "All"
                            }),
                            _jsxs("button", {
                                type: "button",
                                className: `wa-filter-pill ${activeFilter === "unread" ? "active" : ""}`,
                                onClick: () => setActiveFilter("unread"),
                                children: ["Unread", unreadTotal > 0 ? ` ${unreadTotal}` : ""]
                            }),
                            _jsx("button", {
                                type: "button",
                                className: `wa-filter-pill ${activeFilter === "favourites" ? "active" : ""}`,
                                onClick: () => setActiveFilter("favourites"),
                                children: "Favourites"
                            }),
                            _jsx("button", {
                                type: "button",
                                className: `wa-filter-pill ${activeFilter === "groups" ? "active" : ""}`,
                                onClick: () => setActiveFilter("groups"),
                                children: "Groups"
                            })
                        ]
                    }),

                    foundUser && (_jsxs("div", {
                        className: "found-user-card",
                        children: [
                            _jsx(Avatar, { photoURL: foundUser.photoURL, nickname: foundUser.nickname, size: 42 }),
                            _jsxs("div", {
                                className: "found-user-info",
                                children: [
                                    _jsx("div", { className: "found-user-name", children: foundUser.nickname }),
                                    _jsx("div", { className: "found-user-skid", children: foundUser.skid })
                                ]
                            }),
                            _jsx("button", { onClick: startChat, children: "Start Chat" })
                        ]
                    }))
                ]
            }),

            _jsx("div", { className: "chat-mobile-ad-wrap", children: _jsx(SidebarAdCard, { variant: "banner" }) }),

            _jsx("div", {
                className: "chats-list-area",
                children: loadingConnections ? (
                    _jsx("div", { className: "loading-center", children: _jsx("div", { className: "spinner" }) })
                ) : loadError ? (
                    _jsxs("div", {
                        className: "load-error-box",
                        children: [
                            _jsx("div", { className: "load-error-icon", children: "⚠️" }),
                            _jsx("div", { className: "load-error-title", children: "Couldn't load your connections" }),
                            _jsx("div", { className: "load-error-body", children: "Try again after a moment." }),
                            _jsx("div", { className: "load-error-actions", children: _jsx("button", { onClick: loadConnections, children: "Retry" }) })
                        ]
                    })
                ) : filteredChats.length === 0 ? (
                    _jsxs("div", {
                        className: "chat-empty",
                        children: [
                            _jsx("div", { className: "chat-empty-icon", children: "💬" }),
                            _jsx("div", { className: "chat-empty-title", children: chatListQuery.trim() ? "No matching chats found" : "No connections in this view" }),
                            _jsx("div", {
                                className: "chat-empty-sub",
                                children: chatListQuery.trim()
                                    ? "Type a full SK-ID (like SK-ABC123) above and press Enter to connect with a new user."
                                    : "Enter a friend's SK-ID in the search bar above or create a group to start."
                            })
                        ]
                    })
                ) : (
                    _jsx("div", {
                        className: "chat-list wa-chat-list",
                        children: filteredChats.map((chat) => (
                            _jsx(ChatCard, {
                                chat: chat,
                                isFavourite: Boolean(favChatIds[chat.conversationId]),
                                onToggleFavourite: toggleFavChat,
                                onClick: () => navigate(`/chat/${chat.conversationId}`),
                                onDelete: () => setConfirmDelete(chat.conversationId)
                            }, chat.conversationId)
                        ))
                    })
                )
            }), showGroupModal && (_jsx("div", { className: "modal-overlay", onClick: closeGroupModal, children: _jsxs("div", { className: "modal group-modal", onClick: (e) => e.stopPropagation(), children: [_jsx("div", { className: "modal-title", children: "Create Group" }), _jsxs("div", { className: "modal-body", children: [_jsxs("div", { className: "group-photo-editor", children: [_jsx(Avatar, { photoURL: groupPhotoURL, nickname: groupName || "Group", size: 72 }), _jsxs("div", { className: "group-photo-actions", children: [_jsx("label", { className: "button-like ghost", htmlFor: "new-group-photo", children: groupPhotoBusy ? "Preparing…" : "Choose group picture" }), _jsx("input", { id: "new-group-photo", className: "visually-hidden-file", type: "file", accept: "image/*", disabled: groupBusy || groupPhotoBusy, onChange: (e) => {
                                                        const file = e.target.files?.[0];
                                                        e.target.value = "";
                                                        chooseGroupPhoto(file);
                                                    } }), groupPhotoURL && (_jsx("button", { className: "ghost", type: "button", disabled: groupBusy || groupPhotoBusy, onClick: () => setGroupPhotoURL(""), children: "Remove" })), _jsx("div", { className: "settings-note", children: "Compressed and stored in Firestore. Maximum source file: 5 MB." })] })] }), _jsxs("div", { className: "auth-field", children: [_jsx("label", { children: "Group name" }), _jsx("input", { value: groupName, onChange: (e) => setGroupName(e.target.value), placeholder: "Study Group", maxLength: 32, disabled: groupBusy })] }), _jsxs("div", { className: "auth-field", children: [_jsx("label", { children: "Add member by SK-ID" }), _jsxs("div", { className: "search-row compact", children: [_jsx("input", { value: groupSkId, onChange: (e) => handleGroupSkInput(e.target.value), onKeyDown: (e) => e.key === "Enter" && addGroupMember(), onBlur: () => setGroupSkId((v) => normalizeSkId(v) || "SK-"), placeholder: "SK-AAA111", maxLength: 9, disabled: groupBusy }), _jsx("button", { onClick: addGroupMember, disabled: groupBusy, children: "Add" })] })] }), _jsxs("div", { className: "group-member-list", children: [_jsxs("div", { className: "settings-note", children: ["Members: you + ", groupMembers.length] }), groupMembers.map((m) => (_jsxs("div", { className: "group-member-row", children: [_jsx(Avatar, { photoURL: m.photoURL, nickname: m.nickname, size: 32 }), _jsxs("div", { children: [_jsx("div", { className: "group-member-name", children: m.nickname }), _jsx("div", { className: "group-member-sub", children: m.skid })] }), _jsx("button", { className: "icon-btn danger icon-sm", onClick: () => setGroupMembers((arr) => arr.filter((x) => x.uid !== m.uid)), children: "\u00D7" })] }, m.uid)))] })] }), _jsxs("div", { className: "modal-actions", children: [_jsx("button", { className: "ghost", disabled: groupBusy || groupPhotoBusy, onClick: closeGroupModal, children: "Cancel" }), _jsx("button", { disabled: groupBusy || groupPhotoBusy || groupName.trim().length < 3 || groupMembers.length < 1, onClick: createGroup, children: groupBusy ? "Working…" : "Create Group" })] })] }) })), confirmDelete && (_jsx(ConfirmModal, { title: "Clear this chat?", body: "This hides all current messages from your account but keeps the person or group in your chat list. New messages will appear normally.", confirmText: "Clear Chat", danger: true, onConfirm: () => clearChat(confirmDelete), onCancel: () => setConfirmDelete(null) })), toast && (_jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) }))] }));
}
