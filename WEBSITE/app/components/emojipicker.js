/**
 * EmojiPicker — Unified Emoji, Instagram-Style Sticker & Custom Meme Picker
 * Props:
 *   onSelect        – (emoji: string) => void
 *   onSelectSticker – (stickerUrl: string) => void
 *   onClose         – () => void
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo, useRef } from "react";
import { EMOJI_CATEGORIES } from "../utils/emojis.js?v=10.0.0";
import { createCustomStickerFromFile, getSavedStickers, saveStickerToTray, removeStickerFromTray } from "../utils/media.js?v=10.0.0";

function makeMangaMemeStickerSvg({ topText, bottomText, emoji, bg = "#090b10", accent = "#f8fafc", sub = "@SilentKey" }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
    <defs>
      <radialGradient id="g" cx="50%" cy="45%" r="60%">
        <stop offset="0%" stop-color="#27272a"/>
        <stop offset="100%" stop-color="${bg}"/>
      </radialGradient>
    </defs>
    <rect width="220" height="220" rx="28" fill="url(#g)" stroke="rgba(255,255,255,0.22)" stroke-width="3"/>
    <line x1="0" y1="30" x2="220" y2="190" stroke="rgba(255,255,255,0.05)" stroke-width="2"/>
    <line x1="220" y1="30" x2="0" y2="190" stroke="rgba(255,255,255,0.05)" stroke-width="2"/>
    <text x="110" y="118" font-size="68" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
    <text x="110" y="34" fill="${accent}" font-family="Impact, system-ui, sans-serif" font-size="19" font-weight="900" text-anchor="middle" stroke="#000" stroke-width="4" paint-order="stroke">${topText}</text>
    <text x="110" y="186" fill="${accent}" font-family="Impact, system-ui, sans-serif" font-size="18" font-weight="900" text-anchor="middle" stroke="#000" stroke-width="4" paint-order="stroke">${bottomText}</text>
    <text x="110" y="208" fill="#94a3b8" font-family="sans-serif" font-size="10" text-anchor="middle">${sub}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const BUILTIN_STICKERS = [
  // Manga / Desi / Reaction Meme Panels (Zero external dependency + 0 bytes storage)
  {
    id: "manga_domain",
    title: "Domain Expansion",
    tags: "anime manga jjk sukuna gojo hands domain",
    url: makeMangaMemeStickerSvg({ topText: "DOMAIN EXPANSION", bottomText: "LOCKED IN 🤞", emoji: "🙏", bg: "#050507", accent: "#f8fafc", sub: "@MangaPanel" })
  },
  {
    id: "meme_maaro",
    title: "Maaro Mujhe Maaro",
    tags: "maaro mujhe maaro desi meme hindi cry",
    url: makeMangaMemeStickerSvg({ topText: "MAARO MUJHE", bottomText: "MAARO 😭", emoji: "😩", bg: "#18101c", accent: "#fbbf24", sub: "@DesiMeme" })
  },
  {
    id: "manga_cinema",
    title: "Absolute Cinema",
    tags: "cinema anime manga peak fiction hands",
    url: makeMangaMemeStickerSvg({ topText: "ABSOLUTE", bottomText: "CINEMA 🙌", emoji: "🕴️", bg: "#090a0f", accent: "#e2e8f0", sub: "@PeakFiction" })
  },
  {
    id: "manga_cooking",
    title: "Let Him Cook",
    tags: "cook anime manga fire bro",
    url: makeMangaMemeStickerSvg({ topText: "HOLD UP…", bottomText: "LET HIM COOK 🔥", emoji: "👨‍🍳", bg: "#1c1108", accent: "#fb923c", sub: "@AnimeReaction" })
  },
  {
    id: "meme_kuchbhi",
    title: "Kuch Bhi",
    tags: "kuch bhi desi hindi meme shocked",
    url: makeMangaMemeStickerSvg({ topText: "BHAI…", bottomText: "KUCH BHI?! 💀", emoji: "🤨", bg: "#0c1424", accent: "#38bdf8", sub: "@DesiReaction" })
  },
  {
    id: "meme_paisa",
    title: "Paisa Hi Paisa",
    tags: "paisa hera pheri baburao raju meme",
    url: makeMangaMemeStickerSvg({ topText: "PAISA HI PAISA", bottomText: "HOGA 💸", emoji: "🤑", bg: "#061c12", accent: "#34d399", sub: "@HeraPheri" })
  },
  {
    id: "manga_stare",
    title: "Manga Death Stare",
    tags: "anime stare eyes dark manga serious",
    url: makeMangaMemeStickerSvg({ topText: "SILENT STARE", bottomText: "NO WORDS…", emoji: "👁️", bg: "#050505", accent: "#f43f5e", sub: "@MangaStare" })
  },
  {
    id: "meme_bruh",
    title: "Certified Bruh",
    tags: "bruh skull dead meme funny",
    url: makeMangaMemeStickerSvg({ topText: "CERTIFIED", bottomText: "BRUH MOMENT 💀", emoji: "💀", bg: "#0f1117", accent: "#34d399", sub: "@Reaction" })
  },
  // Google Noto Animated 512px WebP Stickers (Streamed from Google Fonts CDN — 0 bytes storage)
  {
    id: "noto_fire",
    title: "Animated Fire",
    tags: "fire lit hot animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.webp"
  },
  {
    id: "noto_rofl",
    title: "Rolling Laughing",
    tags: "laugh rofl lol funny animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f923/512.webp"
  },
  {
    id: "noto_sob",
    title: "Crying Loudly",
    tags: "cry sad sob tears animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f62d/512.webp"
  },
  {
    id: "noto_skull",
    title: "Dead Skull",
    tags: "skull dead bruh rip animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f480/512.webp"
  },
  {
    id: "noto_mindblown",
    title: "Mind Blown",
    tags: "mind blown shocked boom animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f92f/512.webp"
  },
  {
    id: "noto_salute",
    title: "Respect Salute",
    tags: "salute respect boss animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1fae1/512.webp"
  },
  {
    id: "noto_pleading",
    title: "Pleading Eyes",
    tags: "please cute puppy eyes sad animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f97a/512.webp"
  },
  {
    id: "noto_heart",
    title: "Beating Heart",
    tags: "heart love red animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/2764_fe0f/512.webp"
  },
  {
    id: "noto_party",
    title: "Party Celebration",
    tags: "party celebrate congrats animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f973/512.webp"
  },
  {
    id: "noto_100",
    title: "100 Real",
    tags: "100 facts real true animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.webp"
  },
  {
    id: "noto_cool",
    title: "Sunglasses Boss",
    tags: "cool chill boss sunglasses animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f60e/512.webp"
  },
  {
    id: "noto_eyes",
    title: "Side Eye",
    tags: "eyes looking sus animated",
    url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f440/512.webp"
  }
];

export default function EmojiPicker({ onSelect, onSelectSticker, onClose }) {
  const [mode, setMode] = useState("stickers"); // "emojis" | "stickers" | "saved"
  const [activeCategory, setActiveCategory] = useState("smileys");
  const [searchQuery, setSearchQuery] = useState("");
  const [savedStickers, setSavedStickers] = useState(() => getSavedStickers());
  const [creatingSticker, setCreatingSticker] = useState(false);
  const stickerFileRef = useRef(null);

  const currentEmojis = useMemo(() => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matched = [];
      for (const cat of EMOJI_CATEGORIES) {
        for (const e of cat.emojis) {
          if (cat.name.toLowerCase().includes(q) || cat.id.includes(q)) {
            matched.push(e);
          }
        }
      }
      return matched.length > 0 ? matched : EMOJI_CATEGORIES[0].emojis;
    }
    const cat = EMOJI_CATEGORIES.find(c => c.id === activeCategory);
    return cat ? cat.emojis : EMOJI_CATEGORIES[0].emojis;
  }, [activeCategory, searchQuery]);

  const filteredStickers = useMemo(() => {
    if (!searchQuery.trim()) return BUILTIN_STICKERS;
    const q = searchQuery.toLowerCase().trim();
    return BUILTIN_STICKERS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.tags.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleCreateCustomSticker = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCreatingSticker(true);
    try {
      const stickerDataUrl = await createCustomStickerFromFile(file);
      const updated = saveStickerToTray(stickerDataUrl, file.name.replace(/\.[^.]+$/, "") || "Custom Sticker");
      setSavedStickers(updated);
      if (onSelectSticker) {
        onSelectSticker(stickerDataUrl);
      }
    } catch (err) {
      console.error("Custom sticker error:", err);
    } finally {
      setCreatingSticker(false);
    }
  };

  return _jsxs("div", {
    className: "conv-emoji-picker-container",
    style: { width: "min(360px, 94vw)", maxHeight: "390px", display: "flex", flexDirection: "column" },
    onClick: (e) => e.stopPropagation(),
    children: [
      // Top Mode Switcher: Stickers | Emojis | My Saved Stickers
      _jsxs("div", {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 10px",
          borderBottom: "1px solid var(--border)",
          gap: "6px"
        },
        children: [
          _jsxs("div", {
            style: { display: "flex", gap: "4px", flex: 1 },
            children: [
              _jsx("button", {
                type: "button",
                className: mode === "stickers" ? "sm" : "ghost sm",
                style: { flex: 1, padding: "5px 8px", fontSize: "12px", borderRadius: "8px" },
                onClick: () => setMode("stickers"),
                children: "🎭 Stickers"
              }),
              _jsx("button", {
                type: "button",
                className: mode === "emojis" ? "sm" : "ghost sm",
                style: { flex: 1, padding: "5px 8px", fontSize: "12px", borderRadius: "8px" },
                onClick: () => setMode("emojis"),
                children: "😊 Emojis"
              }),
              _jsxs("button", {
                type: "button",
                className: mode === "saved" ? "sm" : "ghost sm",
                style: { flex: 1, padding: "5px 8px", fontSize: "12px", borderRadius: "8px" },
                onClick: () => { setSavedStickers(getSavedStickers()); setMode("saved"); },
                children: ["⭐ Saved (", savedStickers.length, ")"]
              })
            ]
          }),
          _jsx("button", {
            type: "button",
            className: "icon-btn icon-sm",
            onClick: onClose,
            title: "Close picker",
            children: "✕"
          })
        ]
      }),

      // Search & Custom Sticker Upload Bar
      _jsxs("div", {
        className: "conv-emoji-header",
        style: { padding: "8px 10px", display: "flex", gap: "6px", alignItems: "center" },
        children: [
          _jsx("input", {
            type: "text",
            className: "conv-emoji-search",
            placeholder: mode === "emojis" ? "Search emojis…" : "Search anime, manga, memes…",
            value: searchQuery,
            onChange: (e) => setSearchQuery(e.target.value),
            style: { flex: 1 }
          }),
          _jsx("input", {
            ref: stickerFileRef,
            type: "file",
            accept: "image/*",
            className: "visually-hidden-file",
            onChange: handleCreateCustomSticker
          }),
          _jsx("button", {
            type: "button",
            className: "sm",
            onClick: () => stickerFileRef.current?.click(),
            disabled: creatingSticker,
            title: "Turn any meme/anime image from your device into a sticker",
            style: { whiteSpace: "nowrap", fontSize: "11px", padding: "6px 10px" },
            children: creatingSticker ? "…" : "➕ Photo Sticker"
          })
        ]
      }),

      // EMOJIS MODE
      mode === "emojis" && _jsxs("div", {
        style: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 },
        children: [
          _jsx("div", {
            className: "conv-emoji-tabs",
            children: EMOJI_CATEGORIES.map(cat => (
              _jsx("button", {
                type: "button",
                key: cat.id,
                className: `conv-emoji-tab ${activeCategory === cat.id && !searchQuery ? "active" : ""}`,
                onClick: () => {
                  setActiveCategory(cat.id);
                  setSearchQuery("");
                },
                title: cat.name,
                children: cat.icon
              })
            ))
          }),
          _jsx("div", {
            className: "conv-emoji-grid",
            style: { overflowY: "auto", maxHeight: "230px" },
            children: currentEmojis.map((emoji, idx) => (
              _jsx("button", {
                type: "button",
                key: `${emoji}-${idx}`,
                className: "conv-emoji-item",
                onClick: () => onSelect(emoji),
                children: emoji
              })
            ))
          })
        ]
      }),

      // STICKERS & MEMES MODE
      mode === "stickers" && _jsx("div", {
        style: {
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: "8px",
          padding: "10px",
          overflowY: "auto",
          maxHeight: "265px"
        },
        children: filteredStickers.map((stk) => (
          _jsxs("button", {
            key: stk.id,
            type: "button",
            onClick: () => onSelectSticker && onSelectSticker(stk.url),
            title: `Send ${stk.title}`,
            style: {
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: "12px",
              padding: "6px",
              cursor: "pointer",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "4px",
              transition: "transform 0.12s ease, background 0.12s ease"
            },
            children: [
              _jsx("img", {
                src: stk.url,
                alt: stk.title,
                loading: "lazy",
                style: { width: "76px", height: "76px", objectFit: "contain", borderRadius: "10px", display: "block" }
              }),
              _jsx("span", {
                style: { fontSize: "10px", color: "var(--text-muted, #94a3b8)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" },
                children: stk.title
              })
            ]
          })
        ))
      }),

      // MY SAVED STICKERS MODE
      mode === "saved" && _jsx("div", {
        style: { padding: "10px", overflowY: "auto", maxHeight: "265px" },
        children: savedStickers.length === 0 ? (
          _jsxs("div", {
            style: { textAlign: "center", padding: "28px 12px", color: "var(--text-muted)", fontSize: "12.5px" },
            children: [
              _jsx("div", { style: { fontSize: "28px", marginBottom: "6px" }, children: "🎭" }),
              _jsx("div", { children: "No saved custom stickers yet." }),
              _jsx("div", { style: { fontSize: "11px", marginTop: "4px" }, children: "Click '➕ Photo Sticker' above to turn any anime/meme image into a reusable sticker, or tap any sticker in chat to save it!" })
            ]
          })
        ) : (
          _jsx("div", {
            style: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" },
            children: savedStickers.map((stk) => (
              _jsxs("div", {
                key: stk.id || stk.url,
                style: {
                  position: "relative",
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: "12px",
                  padding: "6px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center"
                },
                children: [
                  _jsx("img", {
                    src: stk.url,
                    alt: stk.title || "Saved Sticker",
                    onClick: () => onSelectSticker && onSelectSticker(stk.url),
                    style: { width: "80px", height: "80px", objectFit: "cover", borderRadius: "10px", cursor: "pointer" }
                  }),
                  _jsx("button", {
                    type: "button",
                    title: "Remove from saved stickers",
                    onClick: (e) => {
                      e.stopPropagation();
                      setSavedStickers(removeStickerFromTray(stk.url));
                    },
                    style: {
                      position: "absolute",
                      top: "4px",
                      right: "4px",
                      width: "20px",
                      height: "20px",
                      borderRadius: "50%",
                      padding: 0,
                      fontSize: "11px",
                      background: "rgba(0,0,0,0.7)",
                      color: "#f87171",
                      border: "none",
                      cursor: "pointer"
                    },
                    children: "×"
                  })
                ]
              })
            ))
          })
        )
      })
    ]
  });
}
