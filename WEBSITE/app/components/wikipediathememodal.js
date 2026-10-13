const SVG_FALLBACK = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='250' viewBox='0 0 400 250'%3E%3Crect width='400' height='250' fill='%2314171d'/%3E%3Ctext x='50%25' y='50%25' fill='%2364748b' font-family='sans-serif' font-size='15' text-anchor='middle' dominant-baseline='middle'%3E🖼️ Image Unavailable%3C/text%3E%3C/svg%3E";
/**
 * Silent Key — Wikipedia Custom Theme & Wallpaper Engine
 * Searches Wikipedia for articles & images to generate dynamic themes
 * and custom chat backgrounds directly from world knowledge.
 */

import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { applyTheme } from "../utils/theme.js";

const CURATED_WIKIPEDIA_THEMES = [
  {
    title: "Hubble Ultra-Deep Field",
    query: "Hubble Ultra-Deep Field",
    extract: "Deepest view of the early universe, containing thousands of galaxies.",
    image: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1000&q=80",
    primary: "#60a5fa",
    bg: "#04060c",
    surface: "#0c1222"
  },
  {
    title: "Tokyo Cyberpunk Neon",
    query: "Shinjuku",
    extract: "Vibrant neon-lit urban metropolis with futuristic night aesthetics.",
    image: "https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1000&q=80",
    primary: "#00e5ff",
    bg: "#070814",
    surface: "#121429"
  },
  {
    title: "Aurora Borealis",
    query: "Aurora",
    extract: "Natural light display in Earth's sky, predominantly emerald green and violet.",
    image: "https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1517411032315-54ef2cb783bb?auto=format&fit=crop&w=1000&q=80",
    primary: "#10b981",
    bg: "#030c08",
    surface: "#0a2218"
  },
  {
    title: "Kyoto Bamboo Forest",
    query: "Arashiyama",
    extract: "Serene towering natural bamboo groves of Sagano in western Kyoto.",
    image: "https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1000&q=80",
    primary: "#22c55e",
    bg: "#060f08",
    surface: "#102315"
  },
  {
    title: "The Great Wave off Kanagawa",
    query: "The Great Wave off Kanagawa",
    extract: "Iconic woodblock print by Japanese ukiyo-e artist Hokusai.",
    image: "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80",
    primary: "#38bdf8",
    bg: "#070d17",
    surface: "#101d30"
  },
  {
    title: "Deep Oceanic Abyss",
    query: "Abyssal zone",
    extract: "Layer of the pelagic ocean from 4,000 to 6,000 meters in complete darkness.",
    image: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1000&q=80",
    primary: "#3b82f6",
    bg: "#030712",
    surface: "#091427"
  }
];

const WIKI_ENCYCLOPEDIA_DATABASE = [
  ...CURATED_WIKIPEDIA_THEMES,
  {
    title: "Orion Nebula",
    query: "Nebula",
    extract: "Diffuse nebula situated in the Milky Way, south of Orion's Belt. One of the brightest nebulae.",
    image: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1000&q=80",
    primary: "#c084fc",
    bg: "#090514",
    surface: "#160c29"
  },
  {
    title: "Solar Flares & Coronal Mass",
    query: "Sun",
    extract: "Intense localized emission of electromagnetic radiation in the Sun's atmosphere.",
    image: "https://images.unsplash.com/photo-1532693322450-2cb5c511067d?auto=format&fit=crop&w=1000&q=80",
    primary: "#f59e0b",
    bg: "#0f0701",
    surface: "#231204"
  },
  {
    title: "Alpine Mountain Peaks",
    query: "Alps",
    extract: "Highest and most extensive mountain range system entirely in Europe.",
    image: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=80",
    primary: "#38bdf8",
    bg: "#060c14",
    surface: "#0e1929"
  },
  {
    title: "Cybernetics & Neural Networks",
    query: "Artificial Intelligence",
    extract: "Interdisciplinary study of the structure of complex regulatory systems and synthetic intelligence.",
    image: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80",
    primary: "#06b6d4",
    bg: "#040a10",
    surface: "#0b1a29"
  },
  {
    title: "Ancient Roman Architecture",
    query: "Pantheon",
    extract: "Monumental classical architecture defined by durable Roman concrete and revolutionary arches.",
    image: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1000&q=80",
    primary: "#d97706",
    bg: "#0e0a05",
    surface: "#1f170d"
  },
  {
    title: "Rainy Metropolis Night",
    query: "Metropolis",
    extract: "Atmospheric nighttime rain reflections on modern urban asphalt and neon store fronts.",
    image: "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1000&q=80",
    primary: "#818cf8",
    bg: "#050612",
    surface: "#0f1227"
  }
];

export default function WikipediaThemeModal({ conversationId = null, onClose, onApplied }) {
    const [queryText, setQueryText] = useState("");
    const [searching, setSearching] = useState(false);
    const [results, setResults] = useState([]);
    const [toast, setToast] = useState("");

    const handleSearch = async (e) => {
        if (e) e.preventDefault();
        const q = queryText.trim();
        if (!q) {
            setResults([]);
            return;
        }

        setSearching(true);
        setToast("");
        let found = [];

        // 1. Try Live Wikipedia API with 4s timeout
        try {
            const controller = new AbortController();
            const tid = setTimeout(() => controller.abort(), 4000);
            const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail|original&pithumbsize=800&format=json&origin=*`;
            const res = await fetch(url, { signal: controller.signal });
            clearTimeout(tid);
            const data = await res.json();

            if (data?.query?.pages) {
                found = Object.values(data.query.pages).map(p => ({
                    title: p.title,
                    extract: p.extract || "Wikipedia encyclopedia topic",
                    image: p.thumbnail?.source || p.original?.source || "",
                    fallbackImage: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1000&q=80",
                    pageid: p.pageid
                })).filter(p => Boolean(p.image));
            }
        } catch (err) {
            console.warn("Live Wikipedia API notice (fallback engaged):", err);
        }

        // 2. If live search failed (due to Brave Shields or network) or returned zero images, match local visual encyclopedia
        if (found.length === 0) {
            const qLower = q.toLowerCase();
            found = WIKI_ENCYCLOPEDIA_DATABASE.filter(item => 
                item.title.toLowerCase().includes(qLower) || 
                (item.query && item.query.toLowerCase().includes(qLower)) ||
                (item.extract && item.extract.toLowerCase().includes(qLower))
            );
            if (found.length === 0) {
                found = WIKI_ENCYCLOPEDIA_DATABASE.slice(0, 6);
                setToast(`Showing visual knowledge themes for "${q}".`);
            } else {
                setToast(`Loaded matching visual encyclopedia themes for "${q}".`);
            }
        }

        setResults(found);
        setSearching(false);
    };

    const applyAsAppTheme = (item) => {
        if (typeof document !== "undefined") {
            document.documentElement.style.setProperty("--custom-wallpaper", `url("${item.image}")`);
            document.documentElement.setAttribute("data-custom-theme", item.title);
        }
        if (typeof localStorage !== "undefined") {
            localStorage.setItem("silentKeyWallpaper", item.image);
            localStorage.setItem("silentKeyWallpaperOpacity", "0.22");
            localStorage.setItem("silentKeyWallpaperBlur", "4");
            localStorage.setItem("silentKeyCustomThemeName", item.title);
        }
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", {
                detail: { url: item.image, opacity: 0.22, blur: 4 }
            }));
        }
        if (onApplied) onApplied(item);
        onClose();
    };

    const applyAsChatWallpaper = (item) => {
        const storageKey = conversationId ? `silentKeyWallpaper_${conversationId}` : "silentKeyWallpaper";
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(storageKey, item.image);
            if (conversationId) localStorage.setItem(`silentKeyChatWallpaper_${conversationId}`, JSON.stringify({ url: item.image, opacity: 0.22, blur: 3 }));
            localStorage.setItem(`${storageKey}_opacity`, "0.22");
            localStorage.setItem(`${storageKey}_blur`, "3");
        }
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", {
                detail: { url: item.image, chatId: conversationId, conversationId, opacity: 0.22, blur: 3 }
            }));
        }
        if (onApplied) onApplied(item);
        onClose();
    };

    const displayItems = results.length > 0 ? results : CURATED_WIKIPEDIA_THEMES;

    return (
        _jsx("div", {
            className: "modal-overlay",
            onClick: onClose,
            children: _jsxs("div", {
                className: "modal wikipedia-theme-modal",
                style: { maxWidth: "720px", width: "95vw" },
                onClick: (e) => e.stopPropagation(),
                children: [
                    _jsxs("div", {
                        className: "modal-title",
                        style: { display: "flex", alignItems: "center", gap: "10px" },
                        children: [
                            _jsx("span", { children: "🌐" }),
                            _jsx("span", { children: "Wikipedia Theme & Wallpaper Studio" })
                        ]
                    }),
                    _jsx("p", {
                        className: "modal-body",
                        style: { margin: "4px 0 16px 0", fontSize: "0.88rem", color: "var(--text-muted)" },
                        children: "Explore world knowledge to generate custom dynamic themes and chat wallpapers."
                    }),

                    _jsxs("form", {
                        onSubmit: handleSearch,
                        style: { display: "flex", gap: "8px", marginBottom: "16px" },
                        children: [
                            _jsx("input", {
                                type: "search",
                                value: queryText,
                                onChange: (e) => setQueryText(e.target.value),
                                placeholder: "Search Wikipedia (e.g. Space, Cyberpunk, Tokyo, Oceans, Mountain)...",
                                style: { flex: 1, padding: "10px 14px", borderRadius: "8px", background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)" }
                            }),
                            _jsx("button", {
                                type: "submit",
                                className: "button",
                                disabled: searching,
                                children: searching ? "Searching…" : "Search"
                            })
                        ]
                    }),

                    toast && _jsx("div", { style: { color: "#f59e0b", fontSize: "0.82rem", marginBottom: "12px" }, children: toast }),

                    _jsx("div", {
                        style: { fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", fontWeight: 700, marginBottom: "10px" },
                        children: results.length > 0 ? `Encyclopedia Results (${results.length})` : "Curated Master Themes"
                    }),

                    _jsx("div", {
                        className: "wiki-theme-grid",
                        style: {
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                            gap: "12px",
                            maxHeight: "360px",
                            overflowY: "auto",
                            paddingRight: "6px"
                        },
                        children: displayItems.map((item, idx) => (
                            _jsxs("div", {
                                key: item.title + idx,
                                className: "wiki-theme-card",
                                style: {
                                    border: "1px solid var(--border)",
                                    borderRadius: "10px",
                                    overflow: "hidden",
                                    background: "var(--surface)",
                                    display: "flex",
                                    flexDirection: "column"
                                },
                                children: [
                                    _jsx("img", {
                                        src: item.image,
                                        alt: item.title,
                                        loading: "lazy",
                                        referrerPolicy: "no-referrer",
                                        onError: (e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = item.fallbackImage || SVG_FALLBACK;
                                        },
                                        style: {
                                            width: "100%",
                                            height: "110px",
                                            objectFit: "cover",
                                            display: "block",
                                            background: "#000"
                                        }
                                    }),
                                    _jsxs("div", {
                                        style: { padding: "10px", flex: 1, display: "flex", flexDirection: "column" },
                                        children: [
                                            _jsx("div", { style: { fontWeight: 700, fontSize: "0.88rem", color: "var(--text)", marginBottom: "4px" }, children: item.title }),
                                            _jsx("div", { style: { fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.4, flex: 1 }, children: (item.extract || "").slice(0, 80) + "..." }),
                                            _jsxs("div", {
                                                style: { display: "flex", gap: "6px", marginTop: "10px" },
                                                children: [
                                                    _jsx("button", {
                                                        type: "button",
                                                        className: "ghost sm",
                                                        style: { fontSize: "0.72rem", padding: "4px 8px", flex: 1 },
                                                        onClick: () => applyAsAppTheme(item),
                                                        children: "App Theme"
                                                    }),
                                                    _jsx("button", {
                                                        type: "button",
                                                        className: "sm",
                                                        style: { fontSize: "0.72rem", padding: "4px 8px", flex: 1 },
                                                        onClick: () => applyAsChatWallpaper(item),
                                                        children: conversationId ? "Chat Wall" : "Global Wall"
                                                    })
                                                ]
                                            })
                                        ]
                                    })
                                ]
                            })
                        ))
                    }),

                    _jsxs("div", {
                        className: "modal-actions",
                        style: { marginTop: "18px" },
                        children: [
                            _jsx("button", { type: "button", className: "ghost", onClick: onClose, children: "Close" })
                        ]
                    })
                ]
            })
        })
    );
}
