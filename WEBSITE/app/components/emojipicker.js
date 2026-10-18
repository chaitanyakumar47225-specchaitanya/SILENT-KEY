/**
 * EmojiPicker — Unified Emoji, Sticker & Custom Meme Picker (v10.5.9)
 * Polished Tactical Carbon & Signal Emerald UI with zero class mismatches.
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo, useRef } from "react";
import { EMOJI_CATEGORIES } from "../utils/emojis.js?v=10.5.9";
import { createCustomStickerFromFile, getSavedStickers, saveStickerToTray, removeStickerFromTray } from "../utils/media.js?v=10.5.9";

function makeMangaMemeStickerSvg({ topText, bottomText, emoji, bg = "#111614", accent = "#34d399", sub = "@SilentKey" }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
    <rect width="220" height="220" rx="24" fill="${bg}" stroke="rgba(52,211,153,0.35)" stroke-width="3"/>
    <text x="110" y="118" font-size="68" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
    <text x="110" y="34" fill="${accent}" font-family="Impact, system-ui, sans-serif" font-size="18" font-weight="900" text-anchor="middle" stroke="#000" stroke-width="4" paint-order="stroke">${topText}</text>
    <text x="110" y="186" fill="#ffffff" font-family="Impact, system-ui, sans-serif" font-size="17" font-weight="900" text-anchor="middle" stroke="#000" stroke-width="4" paint-order="stroke">${bottomText}</text>
    <text x="110" y="208" fill="#94a3b8" font-family="sans-serif" font-size="10" text-anchor="middle">${sub}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const BUILTIN_STICKERS = [
  {
    id: "manga_domain",
    title: "Locked In",
    tags: "anime manga jjk sukuna gojo hands domain",
    url: makeMangaMemeStickerSvg({ topText: "DOMAIN EXPANSION", bottomText: "LOCKED IN 🤞", emoji: "🙏", bg: "#0b0e0d", accent: "#34d399", sub: "@SilentKey" })
  },
  {
    id: "meme_maaro",
    title: "Maaro Mujhe",
    tags: "maaro mujhe maaro desi meme hindi cry",
    url: makeMangaMemeStickerSvg({ topText: "MAARO MUJHE", bottomText: "MAARO 😭", emoji: "😩", bg: "#141816", accent: "#fbbf24", sub: "@DesiMeme" })
  },
  {
    id: "manga_cinema",
    title: "Absolute Cinema",
    tags: "cinema anime manga peak fiction hands",
    url: makeMangaMemeStickerSvg({ topText: "ABSOLUTE", bottomText: "CINEMA 🙌", emoji: "🕴️", bg: "#0f1412", accent: "#e2e8f0", sub: "@PeakFiction" })
  },
  {
    id: "manga_cooking",
    title: "Let Him Cook",
    tags: "cook anime manga fire bro",
    url: makeMangaMemeStickerSvg({ topText: "HOLD UP…", bottomText: "LET HIM COOK 🔥", emoji: "👨‍🍳", bg: "#18130a", accent: "#fb923c", sub: "@Reaction" })
  },
  {
    id: "meme_kuchbhi",
    title: "Kuch Bhi",
    tags: "kuch bhi desi hindi meme shocked",
    url: makeMangaMemeStickerSvg({ topText: "BHAI…", bottomText: "KUCH BHI?! 💀", emoji: "🤨", bg: "#0e1715", accent: "#34d399", sub: "@DesiReaction" })
  },
  {
    id: "meme_paisa",
    title: "Paisa Hi Paisa",
    tags: "paisa hera pheri baburao raju meme",
    url: makeMangaMemeStickerSvg({ topText: "PAISA HI PAISA", bottomText: "HOGA 💸", emoji: "🤑", bg: "#091913", accent: "#10b981", sub: "@HeraPheri" })
  },
  {
    id: "manga_stare",
    title: "Silent Stare",
    tags: "anime stare eyes dark manga serious",
    url: makeMangaMemeStickerSvg({ topText: "SILENT STARE", bottomText: "NO WORDS…", emoji: "👁️", bg: "#0b0e0d", accent: "#f87171", sub: "@SilentKey" })
  },
  {
    id: "meme_bruh",
    title: "Certified Bruh",
    tags: "bruh skull dead meme funny",
    url: makeMangaMemeStickerSvg({ topText: "CERTIFIED", bottomText: "BRUH MOMENT 💀", emoji: "💀", bg: "#111614", accent: "#34d399", sub: "@Reaction" })
  },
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
  }
];

const QUICK_EMOJIS = ["😀", "😂", "🤣", "😊", "😍", "🥰", "😎", "🤔", "😭", "😤", "👍", "🙏", "🔥", "❤️", "✨", "🎉", "💯", "🤝", "🚀", "⚡", "✅"];

export default function EmojiPicker({ onSelect, onSelectSticker, onClose }) {
  const [mode, setMode] = useState("emojis"); // Default to Emojis tab so tapping 😊 immediately shows emojis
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
        if (cat.name.toLowerCase().includes(q) || cat.id.toLowerCase().includes(q)) {
          matched.push(...cat.emojis);
        }
      }
      if (matched.length === 0) {
        return EMOJI_CATEGORIES.flatMap((c) => c.emojis);
      }
      return [...new Set(matched)];
    }
    const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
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
    onClick: (e) => e.stopPropagation(),
    children: [
      // Top Mode Switcher: Emojis | Stickers | Saved
      _jsxs("div", {
        className: "conv-emoji-topbar",
        children: [
          _jsxs("div", {
            className: "conv-emoji-mode-group",
            children: [
              _jsx("button", {
                type: "button",
                className: `conv-emoji-mode-btn ${mode === "emojis" ? "active" : ""}`,
                onClick: () => setMode("emojis"),
                children: "😊 Emojis"
              }),
              _jsx("button", {
                type: "button",
                className: `conv-emoji-mode-btn ${mode === "stickers" ? "active" : ""}`,
                onClick: () => setMode("stickers"),
                children: "🎭 Stickers"
              }),
              _jsxs("button", {
                type: "button",
                className: `conv-emoji-mode-btn ${mode === "saved" ? "active" : ""}`,
                onClick: () => { setSavedStickers(getSavedStickers()); setMode("saved"); },
                children: ["⭐ Saved (", savedStickers.length, ")"]
              })
            ]
          }),
          _jsx("button", {
            type: "button",
            className: "icon-btn icon-sm",
            onClick: onClose,
            title: "Close emoji picker",
            children: "✕"
          })
        ]
      }),

      // Search & Custom Sticker Upload Bar
      _jsxs("div", {
        className: "conv-emoji-header",
        children: [
          _jsx("input", {
            type: "text",
            className: "conv-emoji-search",
            placeholder: mode === "emojis" ? "Filter emoji category (smileys, hands, hearts)…" : "Search stickers & memes…",
            value: searchQuery,
            onChange: (e) => setSearchQuery(e.target.value)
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
            className: "ghost xs",
            onClick: () => stickerFileRef.current?.click(),
            disabled: creatingSticker,
            title: "Turn any image into a custom sticker",
            children: creatingSticker ? "…" : "➕ Sticker"
          })
        ]
      }),

      // Quick Reaction Bar
      mode === "emojis" && !searchQuery && _jsx("div", {
        className: "conv-emoji-quickbar",
        children: QUICK_EMOJIS.slice(0, 14).map((em) => (
          _jsx("button", {
            type: "button",
            className: "conv-emoji-item",
            onClick: () => onSelect(em),
            children: em
          }, `quick-${em}`)
        ))
      }),

      // EMOJIS MODE
      mode === "emojis" && _jsxs("div", {
        className: "conv-emoji-body",
        children: [
          _jsx("div", {
            className: "conv-emoji-tabs",
            children: EMOJI_CATEGORIES.map((cat) => (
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

      // STICKERS MODE
      mode === "stickers" && _jsx("div", {
        className: "conv-sticker-grid",
        children: filteredStickers.map((stk) => (
          _jsxs("button", {
            type: "button",
            key: stk.id,
            className: "conv-sticker-card",
            onClick: () => onSelectSticker && onSelectSticker(stk.url),
            title: `Send ${stk.title}`,
            children: [
              _jsx("img", {
                src: stk.url,
                alt: stk.title,
                loading: "lazy"
              }),
              _jsx("span", { children: stk.title })
            ]
          })
        ))
      }),

      // SAVED STICKERS MODE
      mode === "saved" && _jsx("div", {
        className: "conv-sticker-saved-wrap",
        children: savedStickers.length === 0 ? (
          _jsxs("div", {
            className: "conv-sticker-empty",
            children: [
              _jsx("div", { style: { fontSize: "26px", marginBottom: "6px" }, children: "⭐" }),
              _jsx("div", { children: "No saved custom stickers yet." }),
              _jsx("div", { style: { fontSize: "11px", marginTop: "4px", opacity: 0.8 }, children: "Tap '➕ Sticker' above to create a sticker from any photo, or save stickers directly from chat." })
            ]
          })
        ) : (
          _jsx("div", {
            className: "conv-sticker-grid",
            children: savedStickers.map((stk) => (
              _jsxs("div", {
                key: stk.id || stk.url,
                className: "conv-sticker-card",
                children: [
                  _jsx("img", {
                    src: stk.url,
                    alt: stk.title || "Saved Sticker",
                    onClick: () => onSelectSticker && onSelectSticker(stk.url)
                  }),
                  _jsx("button", {
                    type: "button",
                    className: "conv-sticker-del-btn",
                    title: "Remove sticker",
                    onClick: (e) => {
                      e.stopPropagation();
                      setSavedStickers(removeStickerFromTray(stk.url));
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
