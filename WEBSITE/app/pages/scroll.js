/**
 * Silent Key — Scroll Tab (v11.0.0)
 * Totally Random Vertical Reels & Shorts Discovery Feed (YouTube Shorts, Viral MP4 Clips & Instagram Reel Embeds)
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useCallback } from "react";
import { collection, getDocs, query, where, doc, getDoc, writeBatch, serverTimestamp, increment } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=11.0.0";
import { encryptChatPayload } from "../utils/crypto.js?v=11.0.0";
import { getMessageExpiry } from "../utils/retention.js?v=11.0.0";
import Toast from "../components/toast.js?v=11.0.0";

const BUILTIN_SHORTS_POOL = [
  { id: "yt_1", type: "youtube", videoId: "aqz-KE-bpKQ", title: "Big Buck Bunny 60fps Short Clip", category: "funny", author: "@BlenderStudio" },
  { id: "yt_2", type: "youtube", videoId: "jfKfPfyJRdk", title: "Lofi Beats & Chill Visuals", category: "music", author: "@LofiGirl" },
  { id: "yt_3", type: "youtube", videoId: "LXb3EKWsInQ", title: "4K Ultra HD Nature & Wildlife", category: "tech", author: "@ScenicEarth" },
  { id: "yt_4", type: "youtube", videoId: "5qap5aO4i9A", title: "Late Night Synth & Coding Vibes", category: "music", author: "@Chillhop" },
  { id: "yt_5", type: "youtube", videoId: "Bey4XXJAqS8", title: "Satisfying Motion & Engineering", category: "tech", author: "@DesignLab" },
  { id: "yt_6", type: "youtube", videoId: "tO01J-M3g0U", title: "High Speed Hypercar Track Run", category: "cars", author: "@Motorsport" },
  { id: "yt_7", type: "youtube", videoId: "ysz5S6PUM-U", title: "Next-Gen Unreal Engine 5 Showcase", category: "gaming", author: "@GameDev" },
  { id: "yt_8", type: "youtube", videoId: "dQw4w9WgXcQ", title: "Classic Internet Meme Throwback", category: "funny", author: "@RetroVibes" },
  { id: "mp4_twincraft", type: "mp4", url: "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=11.0.0", title: "TwinCraft Studio — Custom Artisan Essentials", category: "tech", author: "@TwinCraftStudio" }
];

const SUBREDDIT_MAP = {
  random: ["Unexpected", "Satisfyingasfuck", "memes", "nextfuckinglevel"],
  funny: ["memes", "Unexpected", "ContagiousLaughter"],
  gaming: ["gaming", "GamePhysics"],
  music: ["listentothis", "WeAreTheMusicMakers"],
  cars: ["cars", "SupercarPorn"],
  tech: ["Satisfyingasfuck", "Damnthatsinteresting", "gadgets"]
};

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function ScrollPage() {
  const [category, setCategory] = useState("random");
  const [reels, setReels] = useState(() => shuffleArray(BUILTIN_SHORTS_POOL));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [likedIds, setLikedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("silentKeyLikedReels_v11") || "{}");
    } catch {
      return {};
    }
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState("");
  const [customTitleInput, setCustomTitleInput] = useState("");
  const [shareTargetReel, setShareTargetReel] = useState(null);
  const [myChats, setMyChats] = useState([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [toast, setToast] = useState(null);

  const fetchLiveRandomReels = useCallback(async (cat) => {
    setLoadingMore(true);
    try {
      const subs = SUBREDDIT_MAP[cat] || SUBREDDIT_MAP.random;
      const pickedSub = subs[Math.floor(Math.random() * subs.length)];
      const res = await fetch(`https://www.reddit.com/r/${pickedSub}/hot.json?limit=25`);
      const json = await res.json();
      const posts = json?.data?.children || [];
      const fetched = [];
      for (const item of posts) {
        const d = item?.data;
        if (!d || d.over_18) continue;
        const redditVideoUrl = d.secure_media?.reddit_video?.fallback_url || d.preview?.reddit_video_preview?.fallback_url;
        if (redditVideoUrl) {
          fetched.push({
            id: `rd_${d.id}`,
            type: "mp4",
            url: redditVideoUrl,
            title: d.title || "Viral Reel",
            category: cat,
            author: `u/${d.author || "creator"}`
          });
        } else if (d.url && (d.url.includes("youtube.com/shorts/") || d.url.includes("youtu.be/"))) {
          const m = d.url.match(/(?:shorts\/|youtu\.be\/|v=)([A-Za-z0-9_-]{11})/);
          if (m?.[1]) {
            fetched.push({
              id: `yt_${m[1]}`,
              type: "youtube",
              videoId: m[1],
              title: d.title || "YouTube Short",
              category: cat,
              author: `u/${d.author || "creator"}`
            });
          }
        }
      }
      let customSaved = [];
      try {
        customSaved = JSON.parse(localStorage.getItem("silentKeyCustomReels_v11") || "[]");
      } catch {}
      const basePool = cat === "random"
        ? BUILTIN_SHORTS_POOL
        : BUILTIN_SHORTS_POOL.filter((x) => x.category === cat || x.id === "mp4_twincraft");
      const merged = shuffleArray([...customSaved, ...fetched, ...basePool]);
      if (merged.length > 0) {
        setReels(merged);
        setCurrentIndex(0);
      }
    } catch {
      const basePool = cat === "random"
        ? BUILTIN_SHORTS_POOL
        : BUILTIN_SHORTS_POOL.filter((x) => x.category === cat);
      setReels(shuffleArray(basePool.length ? basePool : BUILTIN_SHORTS_POOL));
      setCurrentIndex(0);
    } finally {
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveRandomReels(category);
  }, [category, fetchLiveRandomReels]);

  const currentReel = reels[currentIndex % Math.max(1, reels.length)] || BUILTIN_SHORTS_POOL[0];

  const stepNext = () => {
    setCurrentIndex((i) => (i + 1) % Math.max(1, reels.length));
  };

  const stepPrev = () => {
    setCurrentIndex((i) => (i - 1 + Math.max(1, reels.length)) % Math.max(1, reels.length));
  };

  const shuffleNow = () => {
    setReels((prev) => shuffleArray(prev));
    setCurrentIndex(0);
    setToast({ type: "info", message: "🎲 Shuffled random Reels & Shorts feed!" });
  };

  const toggleLike = (reelId) => {
    setLikedIds((prev) => {
      const next = { ...prev, [reelId]: !prev[reelId] };
      try { localStorage.setItem("silentKeyLikedReels_v11", JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const handleAddCustomReel = () => {
    const raw = customUrlInput.trim();
    if (!raw) return;
    let newEntry = null;
    const ytMatch = raw.match(/(?:shorts\/|youtu\.be\/|v=|embed\/)([A-Za-z0-9_-]{11})/);
    const igMatch = raw.match(/instagram\.com\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
    if (ytMatch?.[1]) {
      newEntry = {
        id: `yt_${ytMatch[1]}_${Date.now()}`,
        type: "youtube",
        videoId: ytMatch[1],
        title: customTitleInput.trim() || "Added YouTube Short",
        category: "random",
        author: "@YouTubeShorts"
      };
    } else if (igMatch?.[1]) {
      newEntry = {
        id: `ig_${igMatch[1]}_${Date.now()}`,
        type: "instagram",
        reelCode: igMatch[1],
        title: customTitleInput.trim() || "Instagram Reel",
        category: "random",
        author: "@InstagramReel"
      };
    } else if (raw.startsWith("https://")) {
      newEntry = {
        id: `mp4_${Date.now()}`,
        type: "mp4",
        url: raw,
        title: customTitleInput.trim() || "Custom Video Reel",
        category: "random",
        author: "@CustomReel"
      };
    } else {
      setToast({ type: "error", message: "Paste a valid YouTube Short, Instagram Reel, or MP4 URL." });
      return;
    }

    try {
      const existing = JSON.parse(localStorage.getItem("silentKeyCustomReels_v11") || "[]");
      const updated = [newEntry, ...existing].slice(0, 50);
      localStorage.setItem("silentKeyCustomReels_v11", JSON.stringify(updated));
    } catch {}
    setReels((prev) => [newEntry, ...prev]);
    setCurrentIndex(0);
    setCustomUrlInput("");
    setCustomTitleInput("");
    setShowAddModal(false);
    setToast({ type: "success", message: "🎬 Added to your Scroll feed!" });
  };

  const openShareModal = async (reel) => {
    setShareTargetReel(reel);
    const myUid = auth.currentUser?.uid;
    if (!myUid) return;
    setLoadingChats(true);
    try {
      const q = query(collection(db, "conversations"), where("participants", "array-contains", myUid));
      const snap = await getDocs(q);
      const list = [];
      for (const d of snap.docs) {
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
        list.push({ id: d.id, title, participants: data.participants || [], peerPublicKeyJwk: peerPub, type: data.type });
      }
      setMyChats(list);
    } catch {
      setMyChats([]);
    } finally {
      setLoadingChats(false);
    }
  };

  const shareReelToChat = async (chatItem) => {
    const myUid = auth.currentUser?.uid;
    if (!myUid || !shareTargetReel || !chatItem) return;
    const link = shareTargetReel.type === "youtube"
      ? `https://www.youtube.com/shorts/${shareTargetReel.videoId}`
      : shareTargetReel.type === "instagram"
        ? `https://www.instagram.com/reel/${shareTargetReel.reelCode}/`
        : shareTargetReel.url;
    const textPayload = `🎬 Shared from Scroll: ${shareTargetReel.title}\n${link}`;
    try {
      const enc = await encryptChatPayload(textPayload, {
        conversationId: chatItem.id,
        participants: chatItem.participants,
        peerPublicKeyJwk: chatItem.type === "group" ? null : chatItem.peerPublicKeyJwk
      });
      const msgRef = doc(collection(db, "messages"));
      const convRef = doc(db, "conversations", chatItem.id);
      const batch = writeBatch(db);
      batch.set(msgRef, {
        conversationId: chatItem.id,
        senderId: myUid,
        text: enc,
        replyTo: null,
        createdAt: serverTimestamp(),
        expiresAt: getMessageExpiry(),
        deletedFor: [],
        reactions: {},
        editedAt: null,
        unsent: false
      });
      const patch = {
        lastMessage: enc,
        lastMessageAt: serverTimestamp(),
        lastMessageId: msgRef.id,
        lastSenderId: myUid
      };
      chatItem.participants.forEach((u) => {
        if (u !== myUid) patch[`unread.${u}`] = increment(1);
      });
      batch.update(convRef, patch);
      await batch.commit();
      setShareTargetReel(null);
      setToast({ type: "success", message: `📤 Sent to ${chatItem.title}!` });
    } catch {
      setToast({ type: "error", message: "Could not share reel." });
    }
  };

  return _jsxs("div", {
    className: "scroll-page-shell",
    children: [
      // Top Category & Randomize Bar
      _jsxs("div", {
        className: "scroll-topbar",
        children: [
          _jsxs("div", {
            className: "scroll-categories",
            children: [
              ["random", "🎲 Random Mix"],
              ["funny", "😂 Memes & Funny"],
              ["gaming", "🎮 Gaming"],
              ["music", "🎵 Music"],
              ["cars", "🚗 Supercars"],
              ["tech", "🧠 Tech & Satisfying"]
            ].map(([key, label]) => (
              _jsx("button", {
                key,
                type: "button",
                className: `scroll-cat-pill ${category === key ? "active" : ""}`,
                onClick: () => setCategory(key),
                children: label
              })
            ))
          }),
          _jsxs("div", {
            className: "scroll-top-actions",
            children: [
              _jsx("button", {
                type: "button",
                className: "ghost xs",
                onClick: shuffleNow,
                title: "Shuffle random order",
                children: loadingMore ? "⏳ Loading…" : "🔀 Shuffle"
              }),
              _jsx("button", {
                type: "button",
                className: "xs",
                onClick: () => setShowAddModal(true),
                children: "➕ Add YT/IG Reel"
              })
            ]
          })
        ]
      }),

      // Center 9:16 Vertical Stage
      _jsxs("div", {
        className: "scroll-stage-wrap",
        children: [
          _jsxs("div", {
            className: "scroll-player-frame",
            children: [
              currentReel.type === "youtube" && _jsx("iframe", {
                key: currentReel.id,
                src: `https://www.youtube.com/embed/${currentReel.videoId}?autoplay=1&loop=1&playlist=${currentReel.videoId}&rel=0&playsinline=1`,
                title: currentReel.title,
                allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
                allowFullScreen: true,
                className: "scroll-iframe"
              }),
              currentReel.type === "instagram" && _jsx("iframe", {
                key: currentReel.id,
                src: `https://www.instagram.com/reel/${currentReel.reelCode}/embed`,
                title: currentReel.title,
                allowFullScreen: true,
                className: "scroll-iframe"
              }),
              currentReel.type === "mp4" && _jsx("video", {
                key: currentReel.id,
                src: currentReel.url,
                autoPlay: true,
                loop: true,
                controls: true,
                playsInline: true,
                className: "scroll-video"
              }),
              _jsxs("div", {
                className: "scroll-caption-overlay",
                children: [
                  _jsx("div", { className: "scroll-author-badge", children: currentReel.author || "@Creator" }),
                  _jsx("div", { className: "scroll-reel-title", children: currentReel.title }),
                  _jsxs("div", { className: "scroll-counter-tag", children: ["Reel ", (currentIndex % Math.max(1, reels.length)) + 1, " of ", reels.length] })
                ]
              })
            ]
          }),

          // Right-hand Vertical Action Dock
          _jsxs("div", {
            className: "scroll-side-actions",
            children: [
              _jsxs("button", {
                type: "button",
                className: "scroll-action-btn",
                onClick: stepPrev,
                title: "Previous Reel",
                children: [_jsx("span", { children: "▲" }), _jsx("small", { children: "Prev" })]
              }),
              _jsxs("button", {
                type: "button",
                className: `scroll-action-btn ${likedIds[currentReel.id] ? "liked" : ""}`,
                onClick: () => toggleLike(currentReel.id),
                title: "Like Reel",
                children: [_jsx("span", { children: likedIds[currentReel.id] ? "❤️" : "🤍" }), _jsx("small", { children: likedIds[currentReel.id] ? "Liked" : "Like" })]
              }),
              _jsxs("button", {
                type: "button",
                className: "scroll-action-btn",
                onClick: () => openShareModal(currentReel),
                title: "Send Reel to a Silent Key Chat",
                children: [_jsx("span", { children: "📤" }), _jsx("small", { children: "Share" })]
              }),
              _jsxs("button", {
                type: "button",
                className: "scroll-action-btn",
                onClick: shuffleNow,
                title: "Random Reel",
                children: [_jsx("span", { children: "🎲" }), _jsx("small", { children: "Random" })]
              }),
              _jsxs("button", {
                type: "button",
                className: "scroll-action-btn primary",
                onClick: stepNext,
                title: "Next Reel",
                children: [_jsx("span", { children: "▼" }), _jsx("small", { children: "Next" })]
              })
            ]
          })
        ]
      }),

      // Add YouTube Short / Instagram Reel Modal
      showAddModal && (_jsx("div", {
        className: "modal-overlay",
        onClick: () => setShowAddModal(false),
        children: _jsxs("div", {
          className: "modal",
          onClick: (e) => e.stopPropagation(),
          children: [
            _jsx("div", { className: "modal-title", children: "➕ Add YouTube Short or Instagram Reel" }),
            _jsxs("div", {
              className: "modal-body",
              style: { display: "flex", flexDirection: "column", gap: "10px" },
              children: [
                _jsx("p", { className: "settings-note", children: "Paste any YouTube Shorts URL, Instagram Reel URL, or direct MP4 link to add it to your Scroll feed:" }),
                _jsxs("div", { className: "field", children: [
                  _jsx("label", { children: "Reel / Short Link" }),
                  _jsx("input", {
                    value: customUrlInput,
                    onChange: (e) => setCustomUrlInput(e.target.value),
                    placeholder: "https://www.youtube.com/shorts/... or https://www.instagram.com/reel/..."
                  })
                ] }),
                _jsxs("div", { className: "field", children: [
                  _jsx("label", { children: "Caption / Title (Optional)" }),
                  _jsx("input", {
                    value: customTitleInput,
                    onChange: (e) => setCustomTitleInput(e.target.value),
                    placeholder: "e.g. Crazy drift clip"
                  })
                ] })
              ]
            }),
            _jsxs("div", {
              className: "modal-actions",
              children: [
                _jsx("button", { type: "button", className: "ghost", onClick: () => setShowAddModal(false), children: "Cancel" }),
                _jsx("button", { type: "button", onClick: handleAddCustomReel, children: "Add to Scroll" })
              ]
            })
          ]
        })
      })),

      // Share Reel to Chat Modal
      shareTargetReel && (_jsx("div", {
        className: "modal-overlay",
        onClick: () => setShareTargetReel(null),
        children: _jsxs("div", {
          className: "modal",
          onClick: (e) => e.stopPropagation(),
          children: [
            _jsx("div", { className: "modal-title", children: "📤 Share Reel to Chat" }),
            _jsxs("div", {
              className: "modal-body",
              children: [
                _jsx("p", { className: "settings-note", children: `Send "${shareTargetReel.title}" to an encrypted chat:` }),
                loadingChats ? _jsx("div", { className: "admin-empty-row", children: "Loading chats…" }) : myChats.length === 0 ? _jsx("div", { className: "admin-empty-row", children: "No active chats found." }) : _jsx("div", {
                  style: { display: "flex", flexDirection: "column", gap: "8px", maxHeight: "240px", overflowY: "auto" },
                  children: myChats.map((c) => (
                    _jsxs("button", {
                      key: c.id,
                      type: "button",
                      className: "ghost",
                      style: { display: "flex", justifyContent: "space-between", width: "100%", padding: "10px 14px" },
                      onClick: () => shareReelToChat(c),
                      children: [
                        _jsx("strong", { style: { color: "var(--text)" }, children: c.title }),
                        _jsx("span", { style: { color: "var(--primary)", fontWeight: 700 }, children: "Send →" })
                      ]
                    })
                  ))
                })
              ]
            }),
            _jsx("div", { className: "modal-actions", children: _jsx("button", { type: "button", className: "ghost", onClick: () => setShareTargetReel(null), children: "Cancel" }) })
          ]
        })
      })),

      toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })
    ]
  });
}
