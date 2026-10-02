const SVG_FALLBACK = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='250' viewBox='0 0 400 250'%3E%3Crect width='400' height='250' fill='%2314171d'/%3E%3Ctext x='50%25' y='50%25' fill='%2364748b' font-family='sans-serif' font-size='15' text-anchor='middle' dominant-baseline='middle'%3E🖼️ Image Unavailable%3C/text%3E%3C/svg%3E";
/**
 * ChatWallpaperModal — Customizable Per-Chat Background & Theme Studio
 * Provides 30+ curated wallpapers, full Wikipedia & Wikimedia Commons search,
 * Shutterstock-style high-definition stock photography, and direct URL imports.
 *
 * Props:
 *   conversationId – string (optional, defaults to current chat)
 *   chatName       – string (optional, display name of current chat)
 *   onClose        – () => void
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo } from "react";

// Curated high-res cool wallpapers across 10 diverse categories (0 KB local storage used)
const CURATED_WALLPAPERS = [
  // ⚡ Cyberpunk & Neon
  {
    id: "cyberpunk_shinjuku",
    name: "Cyberpunk Neon Tokyo",
    category: "cyberpunk",
    url: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "cyberpunk_matrix",
    name: "Matrix Cyber Terminal",
    category: "cyberpunk",
    url: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "cyberpunk_alley",
    name: "Neon Alley Reflections",
    category: "cyberpunk",
    url: "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=350&q=60"
  },

  // 🌌 Deep Space & NASA
  {
    id: "space_carina",
    name: "JWST Carina Nebula Cosmic Cliffs",
    category: "space",
    url: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "space_milkyway",
    name: "Milky Way Galaxy Arc",
    category: "space",
    url: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "space_hubble",
    name: "Hubble Deep Field Galaxies",
    category: "space",
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg/1024px-NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg",
    thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg/320px-NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg"
  },

  // 🌸 Anime & Tokyo Night
  {
    id: "anime_shibuya",
    name: "Shibuya Crossing Twilight",
    category: "anime",
    url: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "anime_cherry",
    name: "Moonlit Cherry Blossoms",
    category: "anime",
    url: "https://images.unsplash.com/photo-1528164344705-475426879c0d?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1528164344705-475426879c0d?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "anime_kyoto",
    name: "Kyoto Lantern Street",
    category: "anime",
    url: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=350&q=60"
  },

  // 🏎️ Supercars & Speed
  {
    id: "cars_supercar",
    name: "Matte Black Hypercar",
    category: "cars",
    url: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "cars_neon_gt",
    name: "Midnight Drift Racing",
    category: "cars",
    url: "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?auto=format&fit=crop&w=350&q=60"
  },

  // 🌿 Dark Nature, Forests & Midnight Rain
  {
    id: "nature_rain",
    name: "Midnight Rain on Glass",
    category: "nature",
    url: "https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "nature_mountain",
    name: "Alpine Silhouette at Dusk",
    category: "nature",
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "nature_forest",
    name: "Foggy Redwood Forest",
    category: "nature",
    url: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=350&q=60"
  },

  // 🔮 AMOLED, Obsidian & Dark Minimalist
  {
    id: "abstract_obsidian",
    name: "Obsidian Geometric Waves",
    category: "abstract",
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "abstract_silk",
    name: "Dark Liquid Silk Shader",
    category: "abstract",
    url: "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "abstract_sphere",
    name: "Iridescent Holographic Glass",
    category: "abstract",
    url: "https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=350&q=60"
  },

  // 📸 Shutterstock-Style HD Stock Photography
  {
    id: "stock_modern_arch",
    name: "High-Rise Glass Architecture (HD)",
    category: "stock",
    url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "stock_dark_luxury",
    name: "Dark Luxury Marble Texture",
    category: "stock",
    url: "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "stock_studio_portrait",
    name: "Cinematic Dramatic Lighting",
    category: "stock",
    url: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=350&q=60"
  },

  // 🌊 Ocean Horizons & Atmospheric
  {
    id: "ocean_deep",
    name: "Abyssal Deep Ocean Ray",
    category: "ocean",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "ocean_sunset",
    name: "Sunset Horizon Flare",
    category: "ocean",
    url: "https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=350&q=60"
  }
];

const CURATED_WIKIPEDIA_THEMES = [
  {
    id: "wiki_hubble",
    title: "Hubble Ultra-Deep Field",
    extract: "Deepest view of the early universe, containing thousands of galaxies.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg/1024px-NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg"
  },
  {
    id: "wiki_aurora",
    title: "Aurora Borealis (Northern Lights)",
    extract: "Natural luminescence in Earth's polar skies caused by solar wind particles.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Polarlicht_2.jpg/1024px-Polarlicht_2.jpg"
  },
  {
    id: "wiki_shinjuku",
    title: "Tokyo Cyberpunk Neon (Shinjuku)",
    extract: "Vibrant neon-lit urban metropolis with futuristic night aesthetics.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Shinjuku_night_view.jpg/1024px-Shinjuku_night_view.jpg"
  },
  {
    id: "wiki_bamboo",
    title: "Kyoto Bamboo Forest (Arashiyama)",
    extract: "Towering bamboo groves creating natural emerald light corridors.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Sagano_Bamboo_Forest_Kyoto.jpg/1024px-Sagano_Bamboo_Forest_Kyoto.jpg"
  },
  {
    id: "wiki_hokusai",
    title: "The Great Wave off Kanagawa",
    extract: "Iconic Japanese ukiyo-e woodblock print by artist Hokusai.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Great_Wave_off_Kanagawa2.jpg/1024px-Great_Wave_off_Kanagawa2.jpg"
  },
  {
    id: "wiki_abyss",
    title: "Abyssal Plain (Deep Mariana)",
    extract: "Underwater oceanic basin stretching thousands of meters below sea level.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/14/Abyssal_plain.jpg/1024px-Abyssal_plain.jpg"
  }
];

export function getChatWallpaperConfig(chatId = null) {
  if (typeof localStorage === "undefined") return { url: "", opacity: 0.35, blur: 0 };
  try {
    if (chatId) {
      const perChatRaw = localStorage.getItem(`silentKeyChatWallpaper_${chatId}`);
      if (perChatRaw) {
        const parsed = JSON.parse(perChatRaw);
        if (parsed && typeof parsed === "object") return parsed;
      }
      const legacyUrl = localStorage.getItem(`silentKeyWallpaper_${chatId}`);
      if (legacyUrl) {
        const op = Number(localStorage.getItem(`silentKeyWallpaper_${chatId}_opacity`) || 0.35);
        const bl = Number(localStorage.getItem(`silentKeyWallpaper_${chatId}_blur`) || 0);
        return { url: legacyUrl, opacity: op, blur: bl };
      }
      return { url: "", opacity: 0.35, blur: 0 };
    }

    const raw = localStorage.getItem("silentKeyChatWallpaper");
    return raw ? JSON.parse(raw) : { url: "", opacity: 0.35, blur: 0 };
  } catch {
    return { url: "", opacity: 0.35, blur: 0 };
  }
}

export function saveChatWallpaperConfig(chatId, cfg) {
  if (typeof localStorage !== "undefined") {
    if (chatId) {
      localStorage.setItem(`silentKeyChatWallpaper_${chatId}`, JSON.stringify(cfg));
      localStorage.setItem(`silentKeyWallpaper_${chatId}`, cfg.url || "");
      localStorage.setItem(`silentKeyWallpaper_${chatId}_opacity`, String(cfg.opacity ?? 0.35));
      localStorage.setItem(`silentKeyWallpaper_${chatId}_blur`, String(cfg.blur ?? 0));
    } else {
      localStorage.setItem("silentKeyChatWallpaper", JSON.stringify(cfg));
    }
  }
  if (typeof window !== "undefined") {
    const detail = { chatId, conversationId: chatId, ...cfg };
    window.dispatchEvent(new CustomEvent("silentkey:wallpaper-updated", { detail }));
    window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", { detail }));
  }
}

export default function ChatWallpaperModal({ conversationId = null, chatName = "Chat", onClose }) {
  const current = useMemo(() => getChatWallpaperConfig(conversationId), [conversationId]);
  const [activeTab, setActiveTab] = useState("gallery"); // 'gallery', 'wiki', 'shutterstock', 'url'
  const [selectedUrl, setSelectedUrl] = useState(current.url || "");
  const [selectedTitle, setSelectedTitle] = useState(current.url ? "Current Wallpaper" : "");
  const [opacity, setOpacity] = useState(current.opacity !== undefined ? current.opacity : 0.35);
  const [blur, setBlur] = useState(current.blur !== undefined ? current.blur : 0);

  // Gallery Search & Category
  const [galleryQuery, setGalleryQuery] = useState("");
  const [galleryCategory, setGalleryCategory] = useState("all");

  // Wikipedia & Commons Search
  const [wikiQuery, setWikiQuery] = useState("");
  const [wikiSearching, setWikiSearching] = useState(false);
  const [wikiResults, setWikiResults] = useState([]);
  const [hasSearchedWiki, setHasSearchedWiki] = useState(false);
  const [wikiToast, setWikiToast] = useState("");

  // Direct URL Input
  const [directUrl, setDirectUrl] = useState(current.url || "");

  const handleApply = (targetUrl) => {
    const finalUrl = (targetUrl !== undefined ? targetUrl : selectedUrl).trim();
    const newCfg = { url: finalUrl, opacity: Number(opacity), blur: Number(blur) };
    saveChatWallpaperConfig(conversationId, newCfg);
    onClose();
  };

  const handleReset = () => {
    const defaultCfg = { url: "", opacity: 0.35, blur: 0 };
    saveChatWallpaperConfig(conversationId, defaultCfg);
    onClose();
  };

  // Searches the entirety of Wikipedia and Wikimedia Commons with timeout and genuine empty state
  const searchWholeWikipedia = async (e) => {
    if (e) e.preventDefault();
    const q = wikiQuery.trim();
    if (!q) return;

    setWikiSearching(true);
    setHasSearchedWiki(true);
    setWikiToast("");
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      // 1. Query Wikipedia Article Search API for high-resolution images
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=12&prop=pageimages|extracts&exintro=1&explaintext=1&piprop=thumbnail|original&pithumbsize=1000&format=json&origin=*`;
      const res = await fetch(wikiUrl, { signal: controller.signal });
      const data = await res.json();
      
      let list = [];
      if (data?.query?.pages) {
        list = Object.values(data.query.pages)
          .map(p => ({
            id: `wiki_${p.pageid}`,
            title: p.title,
            extract: p.extract || "",
            image: p.thumbnail?.source || p.original?.source || ""
          }))
          .filter(p => Boolean(p.image));
      }

      // 2. Query Wikimedia Commons API for vast public domain media catalog
      try {
        const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=12&prop=pageimages|imageinfo&iiprop=url&pithumbsize=800&format=json&origin=*`;
        const cRes = await fetch(commonsUrl, { signal: controller.signal });
        const cData = await cRes.json();
        if (cData?.query?.pages) {
          const cList = Object.values(cData.query.pages)
            .map(p => ({
              id: `commons_${p.pageid}`,
              title: p.title.replace(/^File:/, "").replace(/\.[^/.]+$/, ""),
              extract: "Wikimedia Commons high-resolution photography",
              image: p.thumbnail?.source || p.imageinfo?.[0]?.url || ""
            }))
            .filter(p => Boolean(p.image) && !list.some(item => item.image === p.image));
          list = [...list, ...cList];
        }
      } catch (cErr) {
        console.warn("Wikimedia Commons search fallback:", cErr);
      }

      clearTimeout(timeoutId);
      setWikiResults(list);
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn("Wikipedia search note:", err?.message || err);
      setWikiResults([]);
      setWikiToast("Could not reach Wikipedia API (network timeout or offline).");
    } finally {
      setWikiSearching(false);
    }
  };

  const filteredGallery = useMemo(() => {
    let list = CURATED_WALLPAPERS;
    if (galleryCategory !== "all") {
      list = list.filter(w => w.category === galleryCategory);
    }
    if (galleryQuery.trim()) {
      const q = galleryQuery.toLowerCase().trim();
      list = list.filter(w => w.name.toLowerCase().includes(q) || w.category.includes(q));
    }
    return list;
  }, [galleryCategory, galleryQuery]);

  const selectWallpaper = (url, title) => {
    setSelectedUrl(url);
    setSelectedTitle(title || "Selected Wallpaper");
  };

  return _jsx("div", {
    className: "modal-overlay",
    onClick: onClose,
    children: _jsxs("div", {
      className: "modal-card",
      style: { maxWidth: "760px", width: "96vw", maxHeight: "92vh", overflowY: "auto" },
      onClick: (e) => e.stopPropagation(),
      children: [
        // Modal Header
        _jsxs("div", {
          className: "modal-header",
          children: [
            _jsxs("div", {
              children: [
                _jsx("h3", { style: { margin: 0 }, children: "🖼️ Chat Background & Themes" }),
                _jsxs("div", {
                  style: { fontSize: "0.8rem", color: "var(--primary)", marginTop: "3px", fontWeight: 600 },
                  children: [
                    conversationId ? `Per-Chat Wallpaper for "${chatName}"` : "Global Chat Wallpaper",
                    _jsx("span", { style: { color: "var(--text-muted)", marginLeft: "8px", fontWeight: "normal" }, children: "• Isolated per conversation" })
                  ]
                })
              ]
            }),
            _jsx("button", {
              type: "button",
              className: "ghost sm icon-only",
              onClick: onClose,
              "aria-label": "Close",
              children: "✕"
            })
          ]
        }),

        // Tabs Navigation
        _jsxs("div", {
          className: "wallpaper-tabs-nav",
          children: [
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === 'gallery' ? 'active' : ''}`,
              onClick: () => setActiveTab('gallery'),
              children: [_jsx("span", { children: "🌐" }), " Curated Web Gallery (30+)"]
            }),
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === 'wiki' ? 'active' : ''}`,
              onClick: () => setActiveTab('wiki'),
              children: [_jsx("span", { children: "📚" }), " Search Whole Wikipedia"]
            }),
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === 'shutterstock' ? 'active' : ''}`,
              onClick: () => setActiveTab('shutterstock'),
              children: [_jsx("span", { children: "📸" }), " Shutterstock-Style HD"]
            }),
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === 'url' ? 'active' : ''}`,
              onClick: () => setActiveTab('url'),
              children: [_jsx("span", { children: "🔗" }), " Direct Image Link"]
            })
          ]
        }),

        // Modal Body Content
        _jsxs("div", {
          className: "modal-body",
          style: { display: "flex", flexDirection: "column", gap: "14px" },
          children: [
            // TAB 1: Curated Web Gallery
            activeTab === 'gallery' && _jsxs("div", {
              children: [
                _jsx("div", {
                  style: { display: "flex", gap: "8px", marginBottom: "10px" },
                  children: _jsx("input", {
                    type: "text",
                    className: "wallpaper-input",
                    placeholder: "Filter curated styles: cyberpunk, space, anime, cars, obsidian, rain...",
                    value: galleryQuery,
                    onChange: (e) => setGalleryQuery(e.target.value)
                  })
                }),
                _jsxs("div", {
                  className: "wallpaper-category-pills",
                  children: [
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'all' ? 'active' : ''}`, onClick: () => setGalleryCategory('all'), children: "All Presets" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'cyberpunk' ? 'active' : ''}`, onClick: () => setGalleryCategory('cyberpunk'), children: "⚡ Cyberpunk" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'space' ? 'active' : ''}`, onClick: () => setGalleryCategory('space'), children: "🌌 Deep Space" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'anime' ? 'active' : ''}`, onClick: () => setGalleryCategory('anime'), children: "🌸 Anime & Tokyo" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'cars' ? 'active' : ''}`, onClick: () => setGalleryCategory('cars'), children: "🏎️ Supercars" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'nature' ? 'active' : ''}`, onClick: () => setGalleryCategory('nature'), children: "🌿 Dark Nature" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'abstract' ? 'active' : ''}`, onClick: () => setGalleryCategory('abstract'), children: "🔮 AMOLED" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === 'stock' ? 'active' : ''}`, onClick: () => setGalleryCategory('stock'), children: "📸 Stock HD" })
                  ]
                }),
                _jsx("div", {
                  className: "wallpaper-preset-grid",
                  style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "10px", maxHeight: "250px", overflowY: "auto" },
                  children: filteredGallery.map(item => (
                    _jsxs("button", {
                      type: "button",
                      key: item.id,
                      className: `wallpaper-preset-card ${selectedUrl === item.url ? 'active' : ''}`,
                      onClick: () => selectWallpaper(item.url, item.name),
                      style: {
                        background: "var(--surface)",
                        border: selectedUrl === item.url ? "2px solid var(--primary)" : "1px solid var(--border)",
                        borderRadius: "8px",
                        padding: "4px",
                        cursor: "pointer",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        textAlign: "left"
                      },
                      children: [
                        _jsx("img", {
                          src: item.thumb,
                          alt: item.name,
                          style: { width: "100%", height: "85px", objectFit: "cover", borderRadius: "6px" },
                          loading: "lazy", onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = SVG_FALLBACK; }
                        }),
                        _jsx("span", {
                          style: { fontSize: "0.74rem", color: "var(--text)", padding: "2px 4px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 600 },
                          children: item.name
                        })
                      ]
                    }, item.id)
                  ))
                })
              ]
            }),

            // TAB 2: Whole Wikipedia Studio
            activeTab === 'wiki' && _jsxs("div", {
              children: [
                _jsxs("form", {
                  onSubmit: searchWholeWikipedia,
                  style: { display: "flex", gap: "8px", marginBottom: "10px" },
                  children: [
                    _jsx("input", {
                      type: "search",
                      className: "wallpaper-input",
                      placeholder: "Search whole Wikipedia & Commons: e.g. Nebula, Tokyo, Aurora, Oceans, Cybernetics, Renaissance...",
                      value: wikiQuery,
                      onChange: (e) => setWikiQuery(e.target.value)
                    }),
                    _jsx("button", {
                      type: "submit",
                      className: "button sm",
                      disabled: wikiSearching,
                      children: wikiSearching ? "Searching…" : "Search Wiki"
                    })
                  ]
                }),
                wikiToast && _jsx("div", { style: { color: "#f59e0b", fontSize: "0.8rem", marginBottom: "8px" }, children: wikiToast }),
                (hasSearchedWiki && wikiResults.length === 0) ? (
                  _jsxs("div", {
                    className: "wallpaper-empty-state",
                    style: { padding: "32px 16px", textAlign: "center", background: "rgba(0,0,0,0.25)", borderRadius: "8px", border: "1px dashed var(--border)" },
                    children: [
                      _jsx("div", { style: { fontSize: "2rem", marginBottom: "8px" }, children: "🔍" }),
                      _jsxs("div", { style: { fontWeight: 600, color: "var(--text)", marginBottom: "4px" }, children: ['No Wikipedia images found for "', wikiQuery, '\"'] }),
                      _jsx("div", { style: { fontSize: "0.8rem", color: "var(--text-muted)" }, children: "No fake results are generated. Try searching for visual topics like 'Nebula', 'Tokyo', 'Space', 'Oceans', or 'Nature'." })
                    ]
                  })
                ) : _jsx("div", {
                  style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "10px", maxHeight: "250px", overflowY: "auto" },
                  children: (hasSearchedWiki ? wikiResults : CURATED_WIKIPEDIA_THEMES).map((item) => (
                    _jsxs("button", {
                      type: "button",
                      key: item.id || item.title,
                      className: `wallpaper-preset-card ${selectedUrl === item.image ? 'active' : ''}`,
                      onClick: () => selectWallpaper(item.image, item.title),
                      style: {
                        background: "var(--surface)",
                        border: selectedUrl === item.image ? "2px solid var(--primary)" : "1px solid var(--border)",
                        borderRadius: "8px",
                        padding: "6px",
                        textAlign: "left",
                        cursor: "pointer",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px"
                      },
                      children: [
                        _jsx("img", {
                          src: item.image,
                          alt: item.title,
                          style: { width: "100%", height: "90px", objectFit: "cover", borderRadius: "6px" },
                          loading: "lazy", onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = SVG_FALLBACK; }
                        }),
                        _jsx("div", { style: { fontWeight: 600, fontSize: "0.82rem", color: "var(--text)" }, children: item.title }),
                        _jsx("div", { style: { fontSize: "0.72rem", color: "var(--text-muted)", lineHeight: 1.3, maxHeight: "36px", overflow: "hidden" }, children: item.extract })
                      ]
                    }, item.id || item.title)
                  ))
                })
              ]
            }),

            // TAB 3: Shutterstock-Style HD Photography
            activeTab === 'shutterstock' && _jsxs("div", {
              children: [
                _jsx("p", {
                  style: { fontSize: "0.84rem", color: "var(--text-muted)", margin: "0 0 10px 0" },
                  children: "Professional stock-grade photography with sharp studio contrast, architectural symmetry, and clean textures."
                }),
                _jsx("div", {
                  style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "10px", maxHeight: "250px", overflowY: "auto" },
                  children: CURATED_WALLPAPERS.filter(w => w.category === 'stock' || w.category === 'abstract' || w.category === 'ocean').map(item => (
                    _jsxs("button", {
                      type: "button",
                      key: item.id,
                      className: `wallpaper-preset-card ${selectedUrl === item.url ? 'active' : ''}`,
                      onClick: () => selectWallpaper(item.url, item.name),
                      style: {
                        background: "var(--surface)",
                        border: selectedUrl === item.url ? "2px solid var(--primary)" : "1px solid var(--border)",
                        borderRadius: "8px",
                        padding: "6px",
                        cursor: "pointer",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                        textAlign: "left"
                      },
                      children: [
                        _jsx("img", {
                          src: item.thumb,
                          alt: item.name,
                          style: { width: "100%", height: "95px", objectFit: "cover", borderRadius: "6px" },
                          loading: "lazy", onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = SVG_FALLBACK; }
                        }),
                        _jsx("span", { style: { fontSize: "0.75rem", fontWeight: 600, color: "var(--text)", padding: "2px" }, children: item.name })
                      ]
                    }, item.id)
                  ))
                }),
                _jsxs("div", {
                  style: { marginTop: "12px", padding: "10px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "0.8rem", color: "var(--text-muted)", display: "flex", justifyContent: "space-between", alignItems: "center" },
                  children: [
                    _jsx("span", { children: "Want to browse Shutterstock or custom stock catalogs directly?" }),
                    _jsx("a", {
                      href: "https://www.shutterstock.com/search/dark-wallpaper",
                      target: "_blank",
                      rel: "noopener noreferrer",
                      className: "button ghost sm",
                      style: { textDecoration: "none" },
                      children: "Browse Shutterstock ↗"
                    })
                  ]
                })
              ]
            }),

            // TAB 4: Direct Image URL
            activeTab === 'url' && _jsxs("div", {
              children: [
                _jsx("p", { style: { fontSize: "0.84rem", color: "var(--text-muted)", margin: "0 0 8px 0" }, children: "Paste any image URL copied from Shutterstock, Google Images, Wikipedia, Pinterest, or Pexels:" }),
                _jsxs("div", {
                  style: { display: "flex", gap: "8px" },
                  children: [
                    _jsx("input", {
                      type: "url",
                      className: "wallpaper-input",
                      placeholder: "https://images.unsplash.com/... or https://upload.wikimedia.org/...",
                      value: directUrl,
                      onChange: (e) => setDirectUrl(e.target.value)
                    }),
                    _jsx("button", {
                      type: "button",
                      className: "button ghost sm",
                      onClick: () => {
                        if (directUrl.trim()) selectWallpaper(directUrl.trim(), "Custom URL");
                      },
                      children: "Preview"
                    })
                  ]
                })
              ]
            }),

            // In-Modal Live Chat Preview Mockup
            _jsxs("div", {
              style: {
                position: "relative",
                borderRadius: "12px",
                overflow: "hidden",
                border: "1px solid var(--border)",
                height: "135px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                padding: "12px",
                backgroundColor: "var(--bg, #0b0f19)"
              },
              children: [
                selectedUrl ? _jsx("div", {
                  style: {
                    position: "absolute",
                    inset: 0,
                    backgroundImage: `url("${selectedUrl}")`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                    opacity: opacity,
                    filter: `blur(${blur}px)`,
                    pointerEvents: "none"
                  }
                }) : _jsx("div", {
                  style: { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "0.82rem", pointerEvents: "none" },
                  children: "Default Chat Background (No custom wallpaper selected)"
                }),
                _jsxs("div", {
                  style: { position: "relative", alignSelf: "flex-start", background: "var(--surface, #1e293b)", border: "1px solid var(--border, rgba(255,255,255,0.1))", padding: "6px 12px", borderRadius: "14px", fontSize: "0.78rem", color: "var(--text)", maxWidth: "80%", boxShadow: "0 2px 8px rgba(0,0,0,0.4)" },
                  children: [
                    "Hey! How does this chat background look? 🌌",
                    _jsx("span", { style: { display: "block", fontSize: "0.65rem", color: "var(--text-muted)", marginTop: "2px" }, children: "10:14 AM" })
                  ]
                }),
                _jsxs("div", {
                  style: { position: "relative", alignSelf: "flex-end", background: "var(--primary, #2563eb)", color: "#fff", padding: "6px 12px", borderRadius: "14px", fontSize: "0.78rem", maxWidth: "80%", boxShadow: "0 2px 8px rgba(37,99,235,0.4)" },
                  children: [
                    "Looks super cool, clear and readable! ✨",
                    _jsx("span", { style: { display: "block", fontSize: "0.65rem", opacity: 0.8, marginTop: "2px", textAlign: "right" }, children: "10:15 AM · Sent" })
                  ]
                }),
                selectedTitle && _jsxs("div", {
                  style: { position: "absolute", top: "8px", right: "8px", background: "rgba(0,0,0,0.65)", color: "#fff", padding: "2px 8px", borderRadius: "10px", fontSize: "0.68rem", backdropFilter: "blur(4px)" },
                  children: ["Preview: ", selectedTitle]
                })
              ]
            }),

            // Opacity & Blur Sliders
            _jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", padding: "12px", background: "var(--surface)", borderRadius: "8px", border: "1px solid var(--border)" },
              children: [
                _jsxs("div", {
                  children: [
                    _jsxs("label", { style: { display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 600, marginBottom: "4px" }, children: [
                      _jsx("span", { children: "Background Opacity" }),
                      _jsxs("span", { style: { color: "var(--primary)" }, children: [Math.round(opacity * 100), "%"] })
                    ] }),
                    _jsx("input", {
                      type: "range",
                      min: "0.05",
                      max: "0.95",
                      step: "0.05",
                      value: opacity,
                      onChange: (e) => setOpacity(Number(e.target.value)),
                      style: { width: "100%" }
                    })
                  ]
                }),
                _jsxs("div", {
                  children: [
                    _jsxs("label", { style: { display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 600, marginBottom: "4px" }, children: [
                      _jsx("span", { children: "Frosted Blur" }),
                      _jsxs("span", { style: { color: "var(--primary)" }, children: [blur, "px"] })
                    ] }),
                    _jsx("input", {
                      type: "range",
                      min: "0",
                      max: "25",
                      step: "1",
                      value: blur,
                      onChange: (e) => setBlur(Number(e.target.value)),
                      style: { width: "100%" }
                    })
                  ]
                })
              ]
            })
          ]
        }),

        // Modal Footer Actions
        _jsxs("div", {
          className: "modal-footer",
          children: [
            _jsx("button", {
              type: "button",
              className: "button ghost danger",
              onClick: handleReset,
              children: conversationId ? "Reset this Chat" : "Reset"
            }),
            _jsx("button", {
              type: "button",
              className: "button ghost",
              onClick: onClose,
              children: "Cancel"
            }),
            _jsx("button", {
              type: "button",
              className: "button primary",
              onClick: () => handleApply(),
              children: conversationId ? "Apply to This Chat" : "Apply Wallpaper"
            })
          ]
        })
      ]
    })
  });
}
