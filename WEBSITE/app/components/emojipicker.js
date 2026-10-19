/**
 * EmojiPicker — WhatsApp Desktop Style Emoji, GIF & Infinite Sticker Studio (v11.0.0)
 * Matches the exact WhatsApp layout:
 *   1. Top monochrome category icon strip with green active underline
 *   2. Rounded pill "Search emoji / sticker" input with green focus ring
 *   3. Dense 10-column friendly emoji grid (all harsh/mean stickers removed)
 *   4. Bottom centered mode pill switcher: 😊 (Emoji) | GIF (Animated) | 🎭 (Infinite Stickers)
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo, useRef } from "react";
import { EMOJI_CATEGORIES } from "../utils/emojis.js?v=11.0.0";
import { createCustomStickerFromFile, getSavedStickers, saveStickerToTray, removeStickerFromTray } from "../utils/media.js?v=11.0.0";

const CATEGORY_ICONS = {
  smileys: "😊",
  gestures: "👋",
  hearts: "❤️",
  animals: "🐾",
  food: "☕",
  activities: "🏀",
  travel: "🚗",
  objects: "💡"
};

function makeCustomStickerDataUrl({ topText, bottomText, emoji = "✨", bg = "#111b21", accent = "#00a884" }) {
  const safeTop = (topText || "").replace(/[<>&"]/g, "").slice(0, 22).toUpperCase();
  const safeBot = (bottomText || "").replace(/[<>&"]/g, "").slice(0, 24).toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
    <rect width="220" height="220" rx="28" fill="${bg}" stroke="${accent}" stroke-width="3"/>
    <text x="110" y="114" font-size="72" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
    <text x="110" y="34" fill="${accent}" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="900" text-anchor="middle">${safeTop}</text>
    <text x="110" y="192" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" text-anchor="middle">${safeBot}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Friendly, warm, expressive animated stickers (Google Noto Animated WebP — 0 harsh/mean memes)
const ANIMATED_GIFS_AND_STICKERS = [
  { id: "noto_smile", title: "Warm Smile", tags: "happy smile joy warm", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f60a/512.webp" },
  { id: "noto_heart_eyes", title: "Love It", tags: "love heart eyes awesome", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f60d/512.webp" },
  { id: "noto_star_struck", title: "Star Struck", tags: "star excited wow amazing", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f929/512.webp" },
  { id: "noto_party", title: "Celebrate", tags: "party celebrate congrats", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f973/512.webp" },
  { id: "noto_hug", title: "Warm Hug", tags: "hug care thanks friend", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f917/512.webp" },
  { id: "noto_rofl", title: "Laughing", tags: "laugh happy funny lol", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f923/512.webp" },
  { id: "noto_cool", title: "Cool Vibes", tags: "cool sunglasses chill", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f60e/512.webp" },
  { id: "noto_fire", title: "On Fire", tags: "fire awesome lit", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.webp" },
  { id: "noto_heart", title: "Beating Heart", tags: "heart love care", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/2764_fe0f/512.webp" },
  { id: "noto_100", title: "100% Agree", tags: "100 agree perfect", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.webp" },
  { id: "noto_salute", title: "Respect", tags: "salute respect thanks", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1fae1/512.webp" },
  { id: "noto_rocket", title: "Launch", tags: "rocket fast go", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f680/512.webp" },
  { id: "noto_sparkles", title: "Sparkles", tags: "sparkles magic shine", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/2728/512.webp" },
  { id: "noto_thumbsup", title: "Thumbs Up", tags: "thumbs up ok great", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f44d/512.webp" },
  { id: "noto_clap", title: "Applause", tags: "clap bravo great job", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f44f/512.webp" },
  { id: "noto_wave", title: "Hello Wave", tags: "hi hello wave hey", url: "https://fonts.gstatic.com/s/e/notoemoji/latest/1f44b/512.webp" }
];

const INFINITE_STICKER_TEMPLATES = [
  { emoji: "🌟", accent: "#00a884", bg: "#111b21", sub: "AWESOME!" },
  { emoji: "🎉", accent: "#10b981", bg: "#0f1715", sub: "LET'S GO!" },
  { emoji: "☕", accent: "#f59e0b", bg: "#18130a", sub: "CHILL VIBES" },
  { emoji: "🚀", accent: "#38bdf8", bg: "#0c1520", sub: "ON THE WAY" },
  { emoji: "❤️", accent: "#f43f5e", bg: "#190e12", sub: "THANK YOU!" },
  { emoji: "🙌", accent: "#34d399", bg: "#0d1914", sub: "RESPECT" },
  { emoji: "⚡", accent: "#eab308", bg: "#171408", sub: "LOCKED IN" },
  { emoji: "🤝", accent: "#2dd4bf", bg: "#0b1717", sub: "DEAL DONE" },
  { emoji: "🔥", accent: "#fb923c", bg: "#1a1109", sub: "PURE FIRE" },
  { emoji: "✨", accent: "#6ee7b7", bg: "#0e1714", sub: "GOOD VIBES" },
  { emoji: "🏆", accent: "#facc15", bg: "#181509", sub: "CHAMPION" },
  { emoji: "💯", accent: "#10b981", bg: "#0b1411", sub: "100% FACTS" }
];

export default function EmojiPicker({ onSelect, onSelectSticker, onClose }) {
  const [mode, setMode] = useState("emojis"); // "emojis" | "gifs" | "stickers"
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
      return matched.length > 0 ? [...new Set(matched)] : EMOJI_CATEGORIES.flatMap((c) => c.emojis);
    }
    const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
    return cat ? cat.emojis : EMOJI_CATEGORIES[0].emojis;
  }, [activeCategory, searchQuery]);

  const filteredGifs = useMemo(() => {
    if (!searchQuery.trim()) return ANIMATED_GIFS_AND_STICKERS;
    const q = searchQuery.toLowerCase().trim();
    return ANIMATED_GIFS_AND_STICKERS.filter(
      (s) => s.title.toLowerCase().includes(q) || s.tags.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  // Infinite Sticker Edition: dynamically generates custom stickers for ANY phrase typed in searchQuery, plus 12 instant templates + saved custom stickers
  const infiniteStickers = useMemo(() => {
    const customLabel = searchQuery.trim() || "SILENT KEY";
    return INFINITE_STICKER_TEMPLATES.map((tpl, idx) => ({
      id: `inf_${idx}_${customLabel}`,
      title: searchQuery.trim() ? `${customLabel} (${tpl.emoji})` : tpl.sub,
      url: makeCustomStickerDataUrl({
        topText: searchQuery.trim() ? customLabel : tpl.sub,
        bottomText: searchQuery.trim() ? tpl.sub : "SILENT KEY",
        emoji: tpl.emoji,
        bg: tpl.bg,
        accent: tpl.accent
      })
    }));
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
    className: "conv-emoji-picker-container wa-emoji-popover",
    onClick: (e) => e.stopPropagation(),
    children: [
      // 1. Top WhatsApp Category Strip (when in Emojis mode) or Header Bar (in GIF/Sticker mode)
      mode === "emojis" ? (
        _jsx("div", {
          className: "conv-emoji-tabs wa-emoji-cat-bar",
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
              children: CATEGORY_ICONS[cat.id] || cat.icon
            })
          ))
        })
      ) : (
        _jsxs("div", {
          className: "conv-emoji-topbar",
          children: [
            _jsx("strong", {
              style: { fontSize: "12.5px", color: "var(--text)" },
              children: mode === "gifs" ? "✨ Animated Reaction Stickers" : "🎭 Infinite Sticker Studio (Type any word below!)"
            }),
            _jsxs("div", {
              style: { display: "flex", gap: "6px", alignItems: "center" },
              children: [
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
                  children: creatingSticker ? "…" : "➕ Photo Sticker"
                })
              ]
            })
          ]
        })
      ),

      // 2. WhatsApp-Style Rounded Pill Search Input
      _jsx("div", {
        className: "conv-emoji-header wa-search-wrap",
        children: _jsxs("div", {
          className: "wa-search-pill",
          children: [
            _jsx("span", { className: "wa-search-icon", children: "🔍" }),
            _jsx("input", {
              type: "text",
              className: "conv-emoji-search",
              placeholder: mode === "emojis"
                ? "Search emoji"
                : mode === "gifs"
                  ? "Search animated stickers…"
                  : "Type any text to generate infinite custom stickers…",
              value: searchQuery,
              onChange: (e) => setSearchQuery(e.target.value)
            }),
            searchQuery && _jsx("button", {
              type: "button",
              className: "icon-btn icon-sm",
              onClick: () => setSearchQuery(""),
              children: "×"
            })
          ]
        })
      }),

      // 3. Main Body: Dense 10-Column Emoji Grid | Animated GIFs | Infinite Stickers
      _jsxs("div", {
        className: "conv-emoji-body",
        children: [
          mode === "emojis" && _jsx("div", {
            className: "conv-emoji-grid wa-dense-grid",
            children: currentEmojis.map((emoji, idx) => (
              _jsx("button", {
                type: "button",
                key: `${emoji}-${idx}`,
                className: "conv-emoji-item",
                onClick: () => onSelect(emoji),
                children: emoji
              })
            ))
          }),

          mode === "gifs" && _jsx("div", {
            className: "conv-sticker-grid",
            children: filteredGifs.map((stk) => (
              _jsxs("button", {
                type: "button",
                key: stk.id,
                className: "conv-sticker-card",
                onClick: () => onSelectSticker && onSelectSticker(stk.url),
                title: stk.title,
                children: [
                  _jsx("img", { src: stk.url, alt: stk.title, loading: "lazy" }),
                  _jsx("span", { children: stk.title })
                ]
              })
            ))
          }),

          mode === "stickers" && _jsxs("div", {
            className: "conv-sticker-saved-wrap",
            children: [
              savedStickers.length > 0 && _jsxs("div", {
                style: { padding: "6px 10px 0" },
                children: [
                  _jsx("div", { style: { fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, marginBottom: "6px" }, children: "⭐ Your Saved Photo Stickers" }),
                  _jsx("div", {
                    className: "conv-sticker-grid",
                    style: { padding: "0 0 8px 0" },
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
                ]
              }),
              _jsx("div", {
                className: "conv-sticker-grid",
                children: infiniteStickers.map((stk) => (
                  _jsxs("button", {
                    type: "button",
                    key: stk.id,
                    className: "conv-sticker-card",
                    onClick: () => onSelectSticker && onSelectSticker(stk.url),
                    children: [
                      _jsx("img", { src: stk.url, alt: stk.title }),
                      _jsx("span", { children: stk.title })
                    ]
                  })
                ))
              })
            ]
          })
        ]
      }),

      // 4. Bottom Centered Mode Pill Switcher (😊 | GIF | 🎭) Matching WhatsApp Screenshot
      _jsx("div", {
        className: "wa-emoji-bottom-bar",
        children: _jsxs("div", {
          className: "wa-emoji-bottom-pill",
          children: [
            _jsx("button", {
              type: "button",
              className: `wa-mode-btn ${mode === "emojis" ? "active" : ""}`,
              onClick: () => setMode("emojis"),
              title: "Emojis",
              children: "😊"
            }),
            _jsx("button", {
              type: "button",
              className: `wa-mode-btn ${mode === "gifs" ? "active" : ""}`,
              onClick: () => setMode("gifs"),
              title: "Animated Stickers & GIFs",
              children: "GIF"
            }),
            _jsx("button", {
              type: "button",
              className: `wa-mode-btn ${mode === "stickers" ? "active" : ""}`,
              onClick: () => setMode("stickers"),
              title: "Infinite Stickers",
              children: "🎭"
            })
          ]
        })
      })
    ]
  });
}
