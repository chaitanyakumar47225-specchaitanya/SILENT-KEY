/**
 * Silent Key — Scroll Tab (v11.2.5)
 * True Vertical Scroll-Snap Reels & Shorts Feed (Mouse Wheel, Touch Swipe, Keyboard Arrows & Auto-Play)
 * Zero external utility dependencies so /scroll loads 100% reliably on every browser & CDN cache state.
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useCallback, useRef } from "react";
import { collection, getDocs, query, where, doc, getDoc, writeBatch, serverTimestamp, increment } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=11.2.5.1";
import { encryptChatPayload } from "../utils/crypto.js?v=11.2.5.1";
import Toast from "../components/toast.js?v=11.2.5.1";

// Instant-play direct HTML5 MP4/WebM video streams + YouTube Shorts
const INSTANT_PLAY_REELS = [
  {
    id: "reel_twincraft_45s",
    type: "mp4",
    url: "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=11.2.5.1",
    title: "TwinCraft Studio — Precision Artisan Showcase",
    category: "tech",
    author: "@TwinCraftStudio"
  },
  {
    id: "reel_twincraft_vid",
    type: "mp4",
    url: "/assets/advertisements/twincraft/twincraft_video.mp4?v=11.2.5.1",
    title: "TwinCraft — Custom Workspace Essentials",
    category: "tech",
    author: "@TwinCraftStudio"
  },
  {
    id: "reel_sk_media",
    type: "mp4",
    url: "/assets/advertisements/media.mp4?v=11.2.5.1",
    title: "Silent Key — Featured Partner Reel",
    category: "random",
    author: "@SilentKeyOfficial"
  },
  {
    id: "yt_short_1",
    type: "youtube",
    videoId: "aqz-KE-bpKQ",
    title: "YouTube Short — Blender 60fps Showcase",
    category: "funny",
    author: "@YouTubeShorts"
  },
  {
    id: "yt_short_2",
    type: "youtube",
    videoId: "LXb3EKWsInQ",
    title: "YouTube Short — 4K Tropical Wildlife & Nature",
    category: "tech",
    author: "@YouTubeShorts"
  },
  {
    id: "yt_short_3",
    type: "youtube",
    videoId: "tO01J-M3g0U",
    title: "YouTube Short — High Speed Track Run",
    category: "cars",
    author: "@YouTubeShorts"
  },
  {
    id: "yt_short_4",
    type: "youtube",
    videoId: "ysz5S6PUM-U",
    title: "YouTube Short — Unreal Engine Next-Gen Demo",
    category: "gaming",
    author: "@YouTubeShorts"
  },
  {
    id: "reel_cosmos",
    type: "mp4",
    url: "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c0/Big_Buck_Bunny_4K.webm/Big_Buck_Bunny_4K.webm.480p.vp9.webm",
    title: "Blender Open Movie — High Frame Rate Animation",
    category: "funny",
    author: "@BlenderStudio"
  },
  {
    id: "reel_earth",
    type: "mp4",
    url: "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/6c/Earth_from_Space_-_ISS_Time_Lapse.webm/Earth_from_Space_-_ISS_Time_Lapse.webm.480p.vp9.webm",
    title: "Orbital Night Pass Over Earth — ISS Timelapse",
    category: "tech",
    author: "@NASA_Earth"
  }
];

const TOPIC_QUERIES = {
  random: ["timelapse", "nature", "animation", "space", "cyberpunk", "ocean", "sports", "cat", "car"],
  funny: ["cat", "dog", "funny", "cartoon", "animation", "dance"],
  gaming: ["animation", "3d", "arcade", "fractal", "robot"],
  music: ["concert", "synthesizer", "piano", "guitar", "laser"],
  cars: ["sports car", "racing", "supercar", "train", "aircraft"],
  tech: ["space", "nasa", "physics", "timelapse", "aurora", "lightning"]
};

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function ReelVideoCard({ reel, isActive, isMuted, onToggleMute, isLiked, onToggleLike, onShare, index, total }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isActive) {
      el.currentTime = 0;
      el.play().catch(() => {
        el.muted = true;
        el.play().catch(() => {});
      });
    } else {
      el.pause();
    }
  }, [isActive, isMuted]);

  return _jsxs("div", {
    className: "scroll-snap-item",
    "data-reel-index": index,
    children: [
      _jsxs("div", {
        className: "scroll-player-frame",
        children: [
          reel.type === "youtube" ? (
            isActive ? (
              _jsx("iframe", {
                src: `https://www.youtube-nocookie.com/embed/${reel.videoId}?autoplay=1&mute=${isMuted ? 1 : 0}&loop=1&playlist=${reel.videoId}&rel=0&playsinline=1`,
                title: reel.title,
                referrerPolicy: "strict-origin-when-cross-origin",
                allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
                allowFullScreen: true,
                className: "scroll-iframe"
              })
            ) : (
              _jsx("div", { className: "scroll-placeholder", children: "🎬 Scroll to play YouTube Short" })
            )
          ) : reel.type === "instagram" ? (
            _jsx("iframe", {
              src: `https://www.instagram.com/reel/${reel.reelCode}/embed`,
              title: reel.title,
              referrerPolicy: "strict-origin-when-cross-origin",
              allowFullScreen: true,
              className: "scroll-iframe"
            })
          ) : (
            _jsx("video", {
              ref: videoRef,
              src: reel.url,
              loop: true,
              muted: isMuted,
              playsInline: true,
              controls: false,
              onClick: (e) => {
                const v = e.currentTarget;
                if (v.paused) v.play().catch(() => {});
                else v.pause();
              },
              className: "scroll-video"
            })
          ),

          // Top-right Audio Mute/Unmute Pill inside video frame
          _jsx("button", {
            type: "button",
            className: "scroll-mute-pill",
            onClick: (e) => { e.stopPropagation(); onToggleMute(); },
            children: isMuted ? "🔇 Tap to Unmute" : "🔊 Audio On"
          }),

          // Bottom Caption Overlay
          _jsxs("div", {
            className: "scroll-caption-overlay",
            children: [
              _jsx("div", { className: "scroll-author-badge", children: reel.author || "@SilentKeyScroll" }),
              _jsx("div", { className: "scroll-reel-title", children: reel.title }),
              _jsxs("div", { className: "scroll-counter-tag", children: ["Reel #", index + 1, " of ", total, " • Scroll or swipe up/down"] })
            ]
          })
        ]
      }),

      // Right-Side Floating Action Buttons
      _jsxs("div", {
        className: "scroll-side-actions",
        children: [
          _jsxs("button", {
            type: "button",
            className: `scroll-action-btn ${isLiked ? "liked" : ""}`,
            onClick: () => onToggleLike(reel.id),
            children: [_jsx("span", { children: isLiked ? "❤️" : "🤍" }), _jsx("small", { children: isLiked ? "Liked" : "Like" })]
          }),
          _jsxs("button", {
            type: "button",
            className: "scroll-action-btn",
            onClick: () => onShare(reel),
            children: [_jsx("span", { children: "📤" }), _jsx("small", { children: "Share" })]
          }),
          _jsxs("button", {
            type: "button",
            className: "scroll-action-btn",
            onClick: onToggleMute,
            children: [_jsx("span", { children: isMuted ? "🔇" : "🔊" }), _jsx("small", { children: isMuted ? "Muted" : "Sound" })]
          })
        ]
      })
    ]
  });
}

export default function ScrollPage() {
  const [category, setCategory] = useState("random");
  const [reels, setReels] = useState(() => shuffleArray(INSTANT_PLAY_REELS));
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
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
  const feedContainerRef = useRef(null);

  // Fetch random direct WebM/MP4 video clips from Wikimedia Commons (CORS origin=*, never blocked by Brave Shields!)
  const fetchWikimediaRandomVideos = useCallback(async (cat, append = false) => {
    setLoadingMore(true);
    try {
      const topics = TOPIC_QUERIES[cat] || TOPIC_QUERIES.random;
      const chosenTopic = topics[Math.floor(Math.random() * topics.length)];
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(`filetype:video ${chosenTopic}`)}&gsrlimit=20&prop=imageinfo&iiprop=url|extmetadata&format=json&origin=*`;
      const res = await fetch(apiUrl);
      const data = await res.json();
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const fetched = [];
      for (const p of pages) {
        const info = p.imageinfo?.[0];
        const url = info?.url || "";
        if (!url || (!url.endsWith(".webm") && !url.endsWith(".mp4") && !url.endsWith(".ogv"))) continue;
        const cleanTitle = (p.title || "Short Video")
          .replace(/^File:/i, "")
          .replace(/\.(webm|mp4|ogv)$/i, "")
          .replace(/_/g, " ")
          .slice(0, 70);
        fetched.push({
          id: `wm_${p.pageid}_${Math.random().toString(36).slice(2, 6)}`,
          type: "mp4",
          url,
          title: cleanTitle,
          category: cat,
          author: "@CommonsReel"
        });
      }
      let customSaved = [];
      try {
        customSaved = JSON.parse(localStorage.getItem("silentKeyCustomReels_v11") || "[]");
      } catch {}

      if (append) {
        setReels((prev) => [...prev, ...shuffleArray(fetched.length ? fetched : INSTANT_PLAY_REELS)]);
      } else {
        const combined = shuffleArray([...customSaved, ...fetched, ...INSTANT_PLAY_REELS]);
        setReels(combined.length > 0 ? combined : shuffleArray(INSTANT_PLAY_REELS));
        setActiveIndex(0);
        if (feedContainerRef.current) {
          feedContainerRef.current.scrollTop = 0;
        }
      }
    } catch {
      if (!append) {
        setReels(shuffleArray(INSTANT_PLAY_REELS));
        setActiveIndex(0);
      }
    } finally {
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchWikimediaRandomVideos(category, false);
  }, [category, fetchWikimediaRandomVideos]);

  // Track active reel on vertical scroll and auto-load more when nearing bottom
  const handleFeedScroll = (e) => {
    const el = e.currentTarget;
    if (!el || !el.clientHeight) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < reels.length) {
      setActiveIndex(idx);
    }
    if (el.scrollHeight - el.scrollTop - el.clientHeight < el.clientHeight * 1.5 && !loadingMore) {
      fetchWikimediaRandomVideos(category, true);
    }
  };

  const scrollToIndex = (targetIdx) => {
    const el = feedContainerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(reels.length - 1, targetIdx));
    setActiveIndex(clamped);
    el.scrollTo({ top: clamped * el.clientHeight, behavior: "smooth" });
  };

  // Keyboard ArrowUp / ArrowDown navigation
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, reels.length]);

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
        title: customTitleInput.trim() || "YouTube Short",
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
      setToast({ type: "error", message: "Paste a valid YouTube Short, Instagram Reel, or MP4/WebM URL." });
      return;
    }

    try {
      const existing = JSON.parse(localStorage.getItem("silentKeyCustomReels_v11") || "[]");
      const updated = [newEntry, ...existing].slice(0, 50);
      localStorage.setItem("silentKeyCustomReels_v11", JSON.stringify(updated));
    } catch {}
    setReels((prev) => [newEntry, ...prev]);
    setCustomUrlInput("");
    setCustomTitleInput("");
    setShowAddModal(false);
    scrollToIndex(0);
    setToast({ type: "success", message: "🎬 Reel added to top of Scroll feed!" });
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
        expiresAt: null,
        status: "sent",
        deliveredTo: [myUid],
        seenBy: [myUid],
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
      // Top Category & Controls Bar
      _jsxs("div", {
        className: "scroll-topbar",
        children: [
          _jsxs("div", {
            className: "scroll-categories",
            children: [
              ["random", "🎲 Random Mix"],
              ["funny", "😂 Funny & Anim"],
              ["gaming", "🎮 3D & Gaming"],
              ["music", "🎵 Music"],
              ["cars", "🚗 Speed & Cars"],
              ["tech", "🌌 Space & Tech"]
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
                onClick: () => scrollToIndex(activeIndex - 1),
                disabled: activeIndex <= 0,
                children: "▲ Prev"
              }),
              _jsx("button", {
                type: "button",
                className: "ghost xs",
                onClick: () => scrollToIndex(activeIndex + 1),
                children: "▼ Next"
              }),
              _jsx("button", {
                type: "button",
                className: "ghost xs",
                onClick: () => fetchWikimediaRandomVideos(category, false),
                children: loadingMore ? "⏳…" : "🔀 Shuffle"
              }),
              _jsx("button", {
                type: "button",
                className: "xs",
                onClick: () => setShowAddModal(true),
                children: "➕ Add Link"
              })
            ]
          })
        ]
      }),

      // True Vertical Scroll-Snap Container (Swipe or mouse-wheel up/down!)
      _jsx("div", {
        ref: feedContainerRef,
        className: "scroll-vertical-feed",
        onScroll: handleFeedScroll,
        children: reels.map((reel, idx) => (
          _jsx(ReelVideoCard, {
            reel,
            index: idx,
            total: reels.length,
            isActive: idx === activeIndex,
            isMuted,
            onToggleMute: () => setIsMuted((m) => !m),
            isLiked: Boolean(likedIds[reel.id]),
            onToggleLike: toggleLike,
            onShare: openShareModal
          }, reel.id)
        ))
      }),

      showAddModal && (_jsx("div", {
        className: "modal-overlay",
        onClick: () => setShowAddModal(false),
        children: _jsxs("div", {
          className: "modal",
          onClick: (e) => e.stopPropagation(),
          children: [
            _jsx("div", { className: "modal-title", children: "➕ Add YouTube Short, Instagram Reel or Video" }),
            _jsxs("div", {
              className: "modal-body",
              style: { display: "flex", flexDirection: "column", gap: "10px" },
              children: [
                _jsx("p", { className: "settings-note", children: "Paste any YouTube Shorts URL, Instagram Reel URL, or direct MP4/WebM link:" }),
                _jsxs("div", { className: "field", children: [
                  _jsx("label", { children: "Video / Reel Link" }),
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
                    placeholder: "e.g. Epic clip"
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
