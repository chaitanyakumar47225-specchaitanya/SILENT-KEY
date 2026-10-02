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
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/69/NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg/1024px-NASA-HS201427a-HubbleUltraDeepField2014-20140603.jpg",
    primary: "#60a5fa",
    bg: "#04060c",
    surface: "#0c1222"
  },
  {
    title: "Tokyo Cyberpunk Neon",
    query: "Shinjuku",
    extract: "Vibrant neon-lit urban metropolis with futuristic night aesthetics.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Shinjuku_night_view.jpg/1024px-Shinjuku_night_view.jpg",
    primary: "#00e5ff",
    bg: "#070814",
    surface: "#121429"
  },
  {
    title: "Aurora Borealis",
    query: "Aurora",
    extract: "Natural light display in Earth's sky, predominantly emerald green and violet.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/Polarlicht_2.jpg/1024px-Polarlicht_2.jpg",
    primary: "#10b981",
    bg: "#030c08",
    surface: "#0a2218"
  },
  {
    title: "Kyoto Bamboo Forest",
    query: "Arashiyama",
    extract: "Serene towering natural bamboo groves of Sagano in western Kyoto.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1b/Sagano_Bamboo_Forest_Kyoto.jpg/1024px-Sagano_Bamboo_Forest_Kyoto.jpg",
    primary: "#22c55e",
    bg: "#060f08",
    surface: "#102315"
  },
  {
    title: "The Great Wave off Kanagawa",
    query: "The Great Wave off Kanagawa",
    extract: "Iconic woodblock print by Japanese ukiyo-e artist Hokusai.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Great_Wave_off_Kanagawa2.jpg/1024px-Great_Wave_off_Kanagawa2.jpg",
    primary: "#38bdf8",
    bg: "#070d17",
    surface: "#101d30"
  },
  {
    title: "Deep Oceanic Abyss",
    query: "Abyssal zone",
    extract: "Layer of the pelagic ocean from 4,000 to 6,000 meters in complete darkness.",
    image: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/14/Abyssal_plain.jpg/1024px-Abyssal_plain.jpg",
    primary: "#3b82f6",
    bg: "#030712",
    surface: "#091427"
  }
];

export default function WikipediaThemeModal({ conversationId = null, onClose, onApplied }) {
    const [queryText, setQueryText] = useState("");
    const [searching, setSearching] = useState(false);
    const [results, setResults] = useState([]);
    const [selectedTheme, setSelectedTheme] = useState(null);
    const [toast, setToast] = useState("");

    const handleSearch = async (e) => {
        if (e) e.preventDefault();
        const q = queryText.trim();
        if (!q) return;

        setSearching(true);
        setToast("");
        try {
            const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=8&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail|original&pithumbsize=1000&format=json&origin=*`;
            const res = await fetch(url);
            const data = await res.json();

            if (data?.query?.pages) {
                const list = Object.values(data.query.pages).map(p => ({
                    title: p.title,
                    extract: p.extract || "",
                    image: p.thumbnail?.source || p.original?.source || "",
                    pageid: p.pageid
                })).filter(p => Boolean(p.image));

                if (list.length === 0) {
                    setToast("Found articles, but no high-resolution images. Try topics like 'Space', 'Anime', 'Tokyo', 'Nature'.");
                }
                setResults(list);
            } else {
                setResults([]);
                setToast("No Wikipedia visual topics found. Try another keyword.");
            }
        } catch (err) {
            console.error("Wikipedia search failed:", err);
            setToast("Could not connect to Wikipedia API. Check connection.");
        } finally {
            setSearching(false);
        }
    };

    const applyAsAppTheme = (item) => {
        // Derive custom CSS variables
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
                        children: "Search millions of topics on Wikipedia to generate customized dynamic themes and backgrounds for the app or specific chats."
                    }),

                    _jsxs("form", {
                        onSubmit: handleSearch,
                        style: { display: "flex", gap: "8px", marginBottom: "16px" },
                        children: [
                            _jsx("input", {
                                type: "search",
                                value: queryText,
                                onChange: (e) => setQueryText(e.target.value),
                                placeholder: "Search Wikipedia (e.g. Nebula, Cyberpunk, Tokyo, Oceans, Renaissance)...",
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
                        children: results.length > 0 ? `Wikipedia Results (${results.length})` : "Curated Wikipedia Master Themes"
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
                        children: (results.length > 0 ? results : CURATED_WIKIPEDIA_THEMES).map((item, idx) => (
                            _jsxs("div", {
                                key: idx,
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
                                    _jsx("div", {
                                        style: {
                                            width: "100%",
                                            height: "110px",
                                            background: `url("${item.image}") center/cover no-repeat`,
                                            backgroundColor: "#000"
                                        }
                                    }),
                                    _jsxs("div", {
                                        style: { padding: "10px", flex: 1, display: "flex", flexDirection: "column" },
                                        children: [
                                            _jsx("div", { style: { fontWeight: 700, fontSize: "0.88rem", color: "var(--text)", marginBottom: "4px" }, children: item.title }),
                                            _jsx("div", { style: { fontSize: "0.75rem", color: "var(--text-muted)", lineHeight: 1.4, flex: 1 }, children: item.extract?.slice(0, 80) + "..." }),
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
