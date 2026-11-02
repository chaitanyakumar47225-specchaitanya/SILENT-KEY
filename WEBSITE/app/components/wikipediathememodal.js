import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { applyTheme, applyCustomWikiTheme } from "../utils/theme.js?v=14.9.788";

const SVG_FALLBACK = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='250' viewBox='0 0 400 250'%3E%3Crect width='400' height='250' fill='%2314171d'/%3E%3Ctext x='50%25' y='50%25' fill='%2364748b' font-family='sans-serif' font-size='15' text-anchor='middle' dominant-baseline='middle'%3E🖼️ Theme Preview%3C/text%3E%3C/svg%3E";

const WIKI_THEMES = [
  {
    title: "Hubble Ultra-Deep Field",
    category: "space",
    extract: "Deep cosmic sapphire palette with galaxy field wallpaper.",
    image: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=80",
    themeId: "sapphire",
    primary: "#34d399",
    bg: "#050914",
    surface: "#0d162c"
  },
  {
    title: "Tokyo Cyberpunk Neon",
    category: "cyberpunk",
    extract: "Electric cyan synthwave theme with neon Shinjuku nightscape.",
    image: "https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=1000&q=80",
    themeId: "cyberpunk",
    primary: "#00e5ff",
    bg: "#070814",
    surface: "#12152b"
  },
  {
    title: "Aurora Borealis Emerald",
    category: "nature",
    extract: "Arctic emerald glow inspired by northern polar lights.",
    image: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1000&q=80",
    themeId: "matrix",
    primary: "#10b981",
    bg: "#040d09",
    surface: "#0b2218"
  },
  {
    title: "Orion Violet Nebula",
    category: "space",
    extract: "Royal amethyst twilight paired with deep-space nebula clouds.",
    image: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1000&q=80",
    themeId: "amethyst",
    primary: "#10b981",
    bg: "#090514",
    surface: "#170d2b"
  },
  {
    title: "Kyoto Bamboo Forest",
    category: "nature",
    extract: "Serene Arashiyama bamboo grove with natural forest green accents.",
    image: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1000&q=80",
    themeId: "matrix",
    primary: "#22c55e",
    bg: "#060e08",
    surface: "#102214"
  },
  {
    title: "Solar Corona Amber",
    category: "space",
    extract: "Warm golden solar flare palette with dark espresso surfaces.",
    image: "https://images.unsplash.com/photo-1532693322450-2cb5c511067d?auto=format&fit=crop&w=1000&q=80",
    themeId: "amber",
    primary: "#f59e0b",
    bg: "#110903",
    surface: "#241407"
  },
  {
    title: "Deep Oceanic Abyss",
    category: "ocean",
    extract: "Midnight pelagic ocean blue with calm bioluminescent highlights.",
    image: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1000&q=80",
    themeId: "sapphire",
    primary: "#38bdf8",
    bg: "#040b14",
    surface: "#0b192c"
  },
  {
    title: "Alpine Starlight Peaks",
    category: "nature",
    extract: "Crisp high-altitude glacier slate with starry night contrast.",
    image: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=80",
    themeId: "oled",
    primary: "#34d399",
    bg: "#05080f",
    surface: "#0f1726"
  }
];

const QUICK_CATEGORIES = [
  { id: "all", label: "✨ All Themes" },
  { id: "space", label: "🌌 Space" },
  { id: "cyberpunk", label: "⚡ Cyberpunk" },
  { id: "nature", label: "🌿 Nature" },
  { id: "ocean", label: "🌊 Ocean" }
];

const COLOR_PAIRINGS = [
  { themeId: "sapphire", primary: "#10b981", bg: "#060d1f", surface: "#0f1d3d" },
  { themeId: "cyberpunk", primary: "#00e5ff", bg: "#070814", surface: "#12152b" },
  { themeId: "matrix", primary: "#10b981", bg: "#040d09", surface: "#0b2218" },
  { themeId: "amethyst", primary: "#10b981", bg: "#090514", surface: "#170d2b" },
  { themeId: "amber", primary: "#f59e0b", bg: "#110903", surface: "#241407" }
];

export default function WikipediaThemeModal({ onClose, onApplied, conversationId = null }) {
  const [activeCategory, setActiveCategory] = useState("all");
  const [queryText, setQueryText] = useState("");
  const [searching, setSearching] = useState(false);
  const [wikiResults, setWikiResults] = useState([]);
  const [statusNote, setStatusNote] = useState("");

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    const q = queryText.trim();
    if (!q) {
      setWikiResults([]);
      setStatusNote("");
      return;
    }

    setSearching(true);
    setStatusNote("");
    try {
      const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=pageimages|extracts&exintro=1&explaintext=1&exchars=110&piprop=thumbnail&pithumbsize=900&format=json&origin=*`;
      const res = await fetch(url);
      const data = await res.json();
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      const withImages = pages
        .filter((p) => p?.thumbnail?.source)
        .map((p, idx) => {
          const palette = COLOR_PAIRINGS[idx % COLOR_PAIRINGS.length];
          return {
            title: p.title,
            category: "search",
            extract: p.extract || `Wikipedia visual theme for ${p.title}`,
            image: p.thumbnail.source,
            ...palette
          };
        });

      if (withImages.length > 0) {
        setWikiResults(withImages);
      } else {
        const localMatches = WIKI_THEMES.filter((t) =>
          t.title.toLowerCase().includes(q.toLowerCase()) ||
          t.extract.toLowerCase().includes(q.toLowerCase())
        );
        setWikiResults(localMatches.length > 0 ? localMatches : WIKI_THEMES);
        setStatusNote(`Showing curated themes matching "${q}".`);
      }
    } catch {
      setWikiResults(WIKI_THEMES);
      setStatusNote("Loaded curated themes.");
    } finally {
      setSearching(false);
    }
  };

  const handleOneClickApply = (item) => {
    applyCustomWikiTheme(item, conversationId);
    if (onApplied) onApplied(item);
    onClose();
  };

  const handleResetDefault = () => {
    applyTheme("obsidian");
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("silentKeyWallpaper");
      if (conversationId) {
        localStorage.removeItem(`silentKeyWallpaper_${conversationId}`);
        localStorage.removeItem(`silentKeyChatWallpaper_${conversationId}`);
      }
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", {
        detail: { url: "", chatId: conversationId, conversationId }
      }));
    }
    if (onApplied) onApplied({ title: "Obsidian Dark (Default)" });
    onClose();
  };

  const displayItems = wikiResults.length > 0
    ? wikiResults
    : activeCategory === "all"
      ? WIKI_THEMES
      : WIKI_THEMES.filter((t) => t.category === activeCategory);

  return (
    _jsx("div", {
      className: "modal-overlay",
      onClick: onClose,
      children: _jsxs("div", {
        className: "modal wikipedia-theme-modal",
        style: { maxWidth: "660px", width: "94vw", padding: "20px" },
        onClick: (e) => e.stopPropagation(),
        children: [
          _jsxs("div", {
            style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" },
            children: [
              _jsx("div", { className: "modal-title", style: { margin: 0 }, children: "🎨 1-Tap Theme & Wallpaper Studio" }),
              _jsx("button", { type: "button", className: "icon-btn", onClick: onClose, children: "✕" })
            ]
          }),
          _jsx("p", {
            style: { margin: "0 0 12px 0", fontSize: "0.84rem", color: "var(--text-muted)" },
            children: "Tap any theme below to instantly apply its color palette and chat wallpaper."
          }),

          _jsxs("form", {
            onSubmit: handleSearch,
            style: { display: "flex", gap: "8px", marginBottom: "10px" },
            children: [
              _jsx("input", {
                type: "search",
                value: queryText,
                onChange: (e) => setQueryText(e.target.value),
                placeholder: "Search Wikipedia topic (e.g. Galaxy, Tokyo, Cyberpunk, Ocean)…",
                style: { flex: 1, padding: "9px 12px", borderRadius: "8px", background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)", fontSize: "0.86rem" }
              }),
              _jsx("button", {
                type: "submit",
                disabled: searching,
                style: { padding: "9px 14px", whiteSpace: "nowrap" },
                children: searching ? "…" : "Search"
              })
            ]
          }),

          _jsx("div", {
            style: { display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "12px" },
            children: QUICK_CATEGORIES.map((cat) => (
              _jsx("button", {
                key: cat.id,
                type: "button",
                className: activeCategory === cat.id && wikiResults.length === 0 ? "sm" : "ghost sm",
                style: { fontSize: "0.76rem", padding: "5px 10px", borderRadius: "999px" },
                onClick: () => {
                  setWikiResults([]);
                  setQueryText("");
                  setActiveCategory(cat.id);
                },
                children: cat.label
              })
            ))
          }),

          statusNote && _jsx("div", { style: { fontSize: "0.78rem", color: "#34d399", marginBottom: "8px" }, children: statusNote }),

          _jsx("div", {
            style: {
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
              gap: "10px",
              maxHeight: "340px",
              overflowY: "auto",
              paddingRight: "4px"
            },
            children: displayItems.map((item, idx) => (
              _jsxs("div", {
                key: item.title + idx,
                onClick: () => handleOneClickApply(item),
                style: {
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  overflow: "hidden",
                  background: item.surface || "var(--surface)",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  transition: "transform 0.15s ease, border-color 0.15s ease"
                },
                children: [
                  _jsx("img", {
                    src: item.image,
                    alt: item.title,
                    loading: "lazy",
                    referrerPolicy: "no-referrer",
                    onError: (e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = SVG_FALLBACK;
                    },
                    style: {
                      width: "100%",
                      height: "96px",
                      objectFit: "cover",
                      display: "block",
                      background: "#000"
                    }
                  }),
                  _jsxs("div", {
                    style: { padding: "10px", display: "flex", flexDirection: "column", gap: "4px", flex: 1 },
                    children: [
                      _jsxs("div", {
                        style: { display: "flex", alignItems: "center", gap: "6px" },
                        children: [
                          _jsx("span", { style: { width: "10px", height: "10px", borderRadius: "50%", background: item.primary || "#10b981", flexShrink: 0 } }),
                          _jsx("strong", { style: { fontSize: "0.84rem", color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: item.title })
                        ]
                      }),
                      _jsx("div", { style: { fontSize: "0.73rem", color: "#94a3b8", lineHeight: 1.35, flex: 1 }, children: (item.extract || "").slice(0, 68) }),
                      _jsx("button", {
                        type: "button",
                        className: "sm",
                        style: { marginTop: "6px", width: "100%", background: item.primary || "var(--primary)", color: "#fff", border: "none", fontWeight: 700, fontSize: "0.75rem", padding: "6px" },
                        onClick: (e) => {
                          e.stopPropagation();
                          handleOneClickApply(item);
                        },
                        children: "✓ Apply in 1 Tap"
                      })
                    ]
                  })
                ]
              })
            ))
          }),

          _jsxs("div", {
            className: "modal-actions",
            style: { marginTop: "14px", display: "flex", justifyContent: "space-between", alignItems: "center" },
            children: [
              _jsx("button", { type: "button", className: "ghost sm", onClick: handleResetDefault, children: "↺ Reset to Default Dark" }),
              _jsx("button", { type: "button", className: "ghost", onClick: onClose, children: "Close" })
            ]
          })
        ]
      })
    })
  );
}
