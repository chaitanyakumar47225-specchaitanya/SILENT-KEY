/**
 * EmojiPicker — WhatsApp Desktop Style Emoji, GIF & Web Sticker Engine (v11.0.0)
 * Features:
 *   1. Top monochrome category icon strip with green active underline
 *   2. Rounded pill "Search emoji / web stickers" input with green focus ring
 *   3. Dense 10-column friendly emoji grid
 *   4. Massive Web Sticker Catalog (Google Noto 512px WebP + OpenMoji SVG + Live Wikimedia Commons Web Search)
 *      that loads strictly 50 stickers at a time (PAGE_SIZE = 50) with infinite scroll & "Load 50 More" button!
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo, useRef, useEffect } from "react";
import { EMOJI_CATEGORIES } from "../utils/emojis.js?v=14.9.788";
import { createCustomStickerFromFile, getSavedStickers, saveStickerToTray, removeStickerFromTray } from "../utils/media.js?v=14.9.788";

const STICKERS_PER_PAGE = 50;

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

function emojiToHexCodepoint(emojiStr) {
  const pts = [];
  for (const ch of Array.from(emojiStr)) {
    const cp = ch.codePointAt(0);
    if (cp && cp !== 0xfe0f) {
      pts.push(cp.toString(16).toLowerCase());
    }
  }
  return pts.join("_");
}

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

// Build a comprehensive catalog of 600+ high-res 512px Web Stickers from all emojis + OpenMoji SVG fallback
function buildFullWebStickerCatalog() {
  const catalog = [];
  const seenHex = new Set();

  for (const cat of EMOJI_CATEGORIES) {
    for (const em of cat.emojis) {
      const hex = emojiToHexCodepoint(em);
      if (!hex || seenHex.has(hex)) continue;
      seenHex.add(hex);
      const upperHex = hex.toUpperCase().replace(/_/g, "-");
      catalog.push({
        id: `web_stk_${hex}`,
        title: `${cat.name} ${em}`,
        tags: `${cat.id} ${cat.name.toLowerCase()} ${em}`,
        emoji: em,
        url: `https://fonts.gstatic.com/s/e/notoemoji/latest/${hex}/512.webp`,
        fallbackUrl: `https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@latest/color/svg/${upperHex}.svg`
      });
    }
  }

  // Also generate 200+ extra Unicode range stickers (1F300..1F64F, 1F680..1F6FF, 1F900..1F9FF) so the catalog has 800+ web stickers
  const extraRanges = [
    [0x1f600, 0x1f64f, "expressions"],
    [0x1f300, 0x1f3ff, "nature & symbols"],
    [0x1f400, 0x1f4ff, "animals & objects"],
    [0x1f680, 0x1f6c5, "travel & places"],
    [0x1f910, 0x1f9ff, "modern reactions"]
  ];
  for (const [startCp, endCp, label] of extraRanges) {
    for (let cp = startCp; cp <= endCp; cp++) {
      const hex = cp.toString(16).toLowerCase();
      if (seenHex.has(hex)) continue;
      seenHex.add(hex);
      let charStr = "✨";
      try { charStr = String.fromCodePoint(cp); } catch {}
      const upperHex = hex.toUpperCase();
      catalog.push({
        id: `web_u_${hex}`,
        title: `Sticker ${charStr}`,
        tags: `${label} ${hex} ${charStr}`,
        emoji: charStr,
        url: `https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@latest/color/svg/${upperHex}.svg`,
        fallbackUrl: makeCustomStickerDataUrl({ topText: "STICKER", bottomText: label.toUpperCase(), emoji: charStr })
      });
    }
  }
  return catalog;
}

const FULL_WEB_STICKER_CATALOG = buildFullWebStickerCatalog();

export default function EmojiPicker({ onSelect, onSelectSticker, onClose }) {
  const [mode, setMode] = useState("emojis"); // "emojis" | "gifs" | "stickers"
  const [activeCategory, setActiveCategory] = useState("smileys");
  const [searchQuery, setSearchQuery] = useState("");
  const [savedStickers, setSavedStickers] = useState(() => getSavedStickers());
  const [creatingSticker, setCreatingSticker] = useState(false);
  const [visibleCount, setVisibleCount] = useState(STICKERS_PER_PAGE);
  const [webSearchStickers, setWebSearchStickers] = useState([]);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const stickerFileRef = useRef(null);

  // Reset pagination to 50 whenever mode or search query changes
  useEffect(() => {
    setVisibleCount(STICKERS_PER_PAGE);
  }, [mode, searchQuery]);

  // Live Web Sticker Fetcher (fetches 50 stickers at a time from Wikimedia Commons when user types in search box)
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || mode === "emojis") {
      setWebSearchStickers([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingWeb(true);
      try {
        const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q + " icon OR sticker OR emoji")}&gsrlimit=50&prop=imageinfo&iiprop=url&iiurlwidth=256&format=json&origin=*`;
        const res = await fetch(apiUrl);
        const data = await res.json();
        if (!cancelled && data?.query?.pages) {
          const items = Object.values(data.query.pages)
            .map((p) => ({
              id: `wiki_stk_${p.pageid}`,
              title: (p.title || "Sticker").replace(/^File:/i, "").replace(/\.[^.]+$/, "").slice(0, 26),
              tags: q.toLowerCase(),
              url: p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url || "",
              fallbackUrl: ""
            }))
            .filter((x) => Boolean(x.url));
          setWebSearchStickers(items);
        }
      } catch {
        if (!cancelled) setWebSearchStickers([]);
      } finally {
        if (!cancelled) setSearchingWeb(false);
      }
    }, 320);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, mode]);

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

  // Combined Web Sticker Pool (filtered by searchQuery + live web search results), sliced in batches of 50!
  const allMatchingStickers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const baseFiltered = q
      ? FULL_WEB_STICKER_CATALOG.filter((s) => s.title.toLowerCase().includes(q) || s.tags.includes(q))
      : FULL_WEB_STICKER_CATALOG;
    return [...webSearchStickers, ...(baseFiltered.length > 0 ? baseFiltered : FULL_WEB_STICKER_CATALOG)];
  }, [searchQuery, webSearchStickers]);

  const paginatedStickers = useMemo(() => {
    return allMatchingStickers.slice(0, visibleCount);
  }, [allMatchingStickers, visibleCount]);

  const handleStickerScroll = (e) => {
    const el = e.currentTarget;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 90) {
      if (visibleCount < allMatchingStickers.length) {
        setVisibleCount((prev) => Math.min(allMatchingStickers.length, prev + STICKERS_PER_PAGE));
      }
    }
  };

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
            _jsxs("strong", {
              style: { fontSize: "12px", color: "var(--text)" },
              children: [
                mode === "gifs" ? "✨ Animated Web Stickers" : "🎭 All Web Stickers",
                ` (${paginatedStickers.length} / ${allMatchingStickers.length} loaded • 50 per batch)`
              ]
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
                : "Search web stickers (loads 50 at a time)…",
              value: searchQuery,
              onChange: (e) => setSearchQuery(e.target.value)
            }),
            searchingWeb && _jsx("span", { style: { fontSize: "11px", color: "var(--primary)" }, children: "⏳" }),
            searchQuery && _jsx("button", {
              type: "button",
              className: "icon-btn icon-sm",
              onClick: () => setSearchQuery(""),
              children: "×"
            })
          ]
        })
      }),

      // 3. Main Body: Dense 10-Column Emoji Grid | 50-at-a-Time Web Stickers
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

          (mode === "gifs" || mode === "stickers") && _jsxs("div", {
            className: "conv-sticker-saved-wrap",
            onScroll: handleStickerScroll,
            children: [
              mode === "stickers" && savedStickers.length > 0 && _jsxs("div", {
                style: { padding: "6px 10px 0" },
                children: [
                  _jsx("div", { style: { fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, marginBottom: "6px" }, children: "⭐ Your Saved Photo Stickers" }),
                  _jsx("div", {
                    className: "conv-sticker-grid",
                    style: { padding: "0 0 8px 0", maxHeight: "none" },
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
                style: { maxHeight: "none" },
                children: paginatedStickers.map((stk) => (
                  _jsxs("button", {
                    type: "button",
                    key: stk.id,
                    className: "conv-sticker-card",
                    onClick: () => onSelectSticker && onSelectSticker(stk.url),
                    title: stk.title,
                    children: [
                      _jsx("img", {
                        src: stk.url,
                        alt: stk.title,
                        loading: "lazy",
                        onError: (e) => {
                          if (stk.fallbackUrl && e.currentTarget.src !== stk.fallbackUrl) {
                            e.currentTarget.src = stk.fallbackUrl;
                          } else if (stk.emoji) {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = makeCustomStickerDataUrl({ topText: "STICKER", bottomText: "SILENT KEY", emoji: stk.emoji });
                          }
                        }
                      }),
                      _jsx("span", { children: stk.title })
                    ]
                  })
                ))
              }),
              visibleCount < allMatchingStickers.length && _jsx("div", {
                style: { padding: "8px 12px 14px", textAlign: "center" },
                children: _jsxs("button", {
                  type: "button",
                  className: "ghost sm",
                  style: { width: "100%" },
                  onClick: () => setVisibleCount((prev) => Math.min(allMatchingStickers.length, prev + STICKERS_PER_PAGE)),
                  children: [
                    "➕ Load Next 50 Stickers (",
                    paginatedStickers.length,
                    " / ",
                    allMatchingStickers.length,
                    ")"
                  ]
                })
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
              title: "Animated Web Stickers (50 per batch)",
              children: "GIF"
            }),
            _jsx("button", {
              type: "button",
              className: `wa-mode-btn ${mode === "stickers" ? "active" : ""}`,
              onClick: () => setMode("stickers"),
              title: "All Web Stickers (50 per batch)",
              children: "🎭"
            })
          ]
        })
      })
    ]
  });
}
