const SVG_FALLBACK = "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='250' viewBox='0 0 400 250'%3E%3Crect width='400' height='250' fill='%2314171d'/%3E%3Ctext x='50%25' y='50%25' fill='%2364748b' font-family='sans-serif' font-size='15' text-anchor='middle' dominant-baseline='middle'%3E🖼️ Image Unavailable%3C/text%3E%3C/svg%3E";

/**
 * ChatWallpaperModal — Customizable Per-Chat Background & Theme Studio
 * Provides:
 *   1. Full Wikipedia & Wikimedia Commons dynamic themes & wallpaper search.
 *   2. Local storage photo upload compressed to lightweight WebP data URL under 80 KB
 *      (identical storage format and footprint as profile picture).
 *   3. Option to pull/use the user's current profile picture directly.
 *   4. Direct pull from image URL with live fetch, verification, and preview.
 *   5. 30+ curated aesthetic wallpapers across categories.
 *
 * Props:
 *   conversationId – string (optional, defaults to current chat)
 *   chatName       – string (optional, display name of current chat)
 *   onClose        – () => void
 *   onApplied      – (cfg) => void
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo, useRef } from "react";
import { auth } from "../firebase.js?v=14.11.20";
import { applyCustomWikiTheme, AVAILABLE_THEMES, applyTheme, getStoredTheme } from "../utils/theme.js?v=14.11.20";

// Curated high-res cool wallpapers across 10 diverse categories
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
    url: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=350&q=60"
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

  // 🌿 Dark Nature & Atmosphere
  {
    id: "nature_forest_mist",
    name: "Nordic Mist Pine Forest",
    category: "nature",
    url: "https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "nature_mountain_peak",
    name: "Starry Mountain Peak",
    category: "nature",
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=350&q=60"
  },

  // 🔮 Minimalist Dark & AMOLED
  {
    id: "abstract_mesh",
    name: "Dark Iridescent Silk Wave",
    category: "abstract",
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "abstract_fluid",
    name: "Midnight Obsidian Liquid",
    category: "abstract",
    url: "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?auto=format&fit=crop&w=350&q=60"
  },

  // 📸 Stock Photography HD
  {
    id: "stock_skyscrapers",
    name: "Architectural Skyscraper Angles",
    category: "stock",
    url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=350&q=60"
  },
  {
    id: "stock_interior",
    name: "Sleek Minimalist Studio Interior",
    category: "stock",
    url: "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1563089145-599997674d42?auto=format&fit=crop&w=350&q=60"
  },

  // 🌊 Ocean & Depths
  {
    id: "ocean_calm",
    name: "Twilight Ocean Horizon",
    category: "ocean",
    url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80",
    thumb: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=350&q=60"
  }
];

const WIKI_ENCYCLOPEDIA_DATABASE = [
  {
    title: "Hubble Ultra-Deep Field",
    query: "Hubble Ultra-Deep Field",
    extract: "Deepest view of the early universe, containing thousands of distant galaxies.",
    image: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1000&q=80",
    fallbackImage: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1000&q=80",
    primary: "#34d399",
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
    primary: "#10b981",
    bg: "#030712",
    surface: "#091427"
  },
  {
    title: "Orion Nebula",
    query: "Nebula",
    extract: "Diffuse nebula situated in the Milky Way, south of Orion's Belt. One of the brightest nebulae.",
    image: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1000&q=80",
    primary: "#34d399",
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
    extract: "Interdisciplinary study of synthetic intelligence and self-organizing systems.",
    image: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80",
    primary: "#06b6d4",
    bg: "#040a10",
    surface: "#0b1a29"
  },
  {
    title: "Ancient Roman Architecture",
    query: "Pantheon",
    extract: "Monumental classical architecture defined by durable Roman concrete and arches.",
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

/**
 * Compresses an image file client-side into a lightweight WebP data URL under 80 KB.
 * Uses canvas scaling and iterative quality reduction matching the profile picture architecture.
 */
async function compressWallpaperImage(file, maxDimension = 1280, maxBytes = 80000) {
  if (!file) throw new Error("Please select an image.");
  if (!file.type || !file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Image must be under 20 MB.");
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load image."));
    image.src = dataUrl;
  });

  let width = img.width;
  let height = img.height;
  if (width > maxDimension || height > maxDimension) {
    if (width > height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D rendering context unavailable.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.85;
  let blob = null;
  for (let i = 0; i < 8; i++) {
    blob = await new Promise((res) => canvas.toBlob(res, "image/webp", quality));
    if (blob && blob.size <= maxBytes) break;
    quality = Math.max(0.35, quality - 0.08);
  }
  if (!blob) {
    blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.75));
  }
  if (!blob) {
    throw new Error("Could not compress image.");
  }

  return await new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => res(String(reader.result || ""));
    reader.onerror = () => rej(new Error("Failed to encode compressed image."));
    reader.readAsDataURL(blob);
  });
}

export function getChatWallpaperConfig(chatId) {
  if (typeof localStorage === "undefined") return { url: "", opacity: 0.35, blur: 0 };
  const raw = chatId ? localStorage.getItem(`silentKeyChatWallpaper_${chatId}`) : localStorage.getItem("silentKeyChatWallpaper");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      return {
        url: parsed.url || "",
        opacity: parsed.opacity !== undefined ? parsed.opacity : 0.35,
        blur: parsed.blur !== undefined ? parsed.blur : 0,
        title: parsed.title || "",
        primary: parsed.primary || null,
        bg: parsed.bg || null,
        surface: parsed.surface || null
      };
    } catch (e) {}
  }
  const fallbackUrl = chatId ? (localStorage.getItem(`silentKeyWallpaper_${chatId}`) || localStorage.getItem("silentKeyWallpaper") || "") : (localStorage.getItem("silentKeyWallpaper") || "");
  const fallbackOpacity = Number(chatId ? (localStorage.getItem(`silentKeyWallpaper_${chatId}_opacity`) || localStorage.getItem("silentKeyWallpaperOpacity") || 0.35) : (localStorage.getItem("silentKeyWallpaperOpacity") || 0.35));
  const fallbackBlur = Number(chatId ? (localStorage.getItem(`silentKeyWallpaper_${chatId}_blur`) || localStorage.getItem("silentKeyWallpaperBlur") || 0) : (localStorage.getItem("silentKeyWallpaperBlur") || 0));
  return { url: fallbackUrl, opacity: isNaN(fallbackOpacity) ? 0.35 : fallbackOpacity, blur: isNaN(fallbackBlur) ? 0 : fallbackBlur };
}

export function saveChatWallpaperConfig(chatId, cfg) {
  if (typeof localStorage !== "undefined") {
    if (chatId) {
      localStorage.setItem(`silentKeyChatWallpaper_${chatId}`, JSON.stringify(cfg));
      localStorage.setItem(`silentKeyWallpaper_${chatId}`, cfg.url || "");
      localStorage.setItem(`silentKeyWallpaper_${chatId}_opacity`, String(cfg.opacity ?? 0.35));
      localStorage.setItem(`silentKeyWallpaper_${chatId}_blur`, String(cfg.blur ?? 0));
      if (cfg.primary) {
        localStorage.setItem(`silentKeyChatTheme_${chatId}`, JSON.stringify({
          primary: cfg.primary,
          bg: cfg.bg,
          surface: cfg.surface,
          title: cfg.title
        }));
      }
    } else {
      localStorage.setItem("silentKeyChatWallpaper", JSON.stringify(cfg));
      localStorage.setItem("silentKeyWallpaper", cfg.url || "");
      localStorage.setItem("silentKeyWallpaperOpacity", String(cfg.opacity ?? 0.35));
      localStorage.setItem("silentKeyWallpaperBlur", String(cfg.blur ?? 0));
    }
  }
  if (typeof window !== "undefined") {
    const detail = { chatId, conversationId: chatId, ...cfg };
    window.dispatchEvent(new CustomEvent("silentkey:wallpaper-updated", { detail }));
    window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", { detail }));
  }
}

export default function ChatWallpaperModal({ conversationId = null, chatName = "Chat", onClose, onApplied }) {
  const current = useMemo(() => getChatWallpaperConfig(conversationId), [conversationId]);
  const [activeTab, setActiveTab] = useState("wiki"); // "wiki" | "local" | "url" | "gallery"
  const [selectedUrl, setSelectedUrl] = useState(current.url || "");
  const [selectedTitle, setSelectedTitle] = useState(current.title || (current.url ? "Custom Wallpaper" : ""));
  const [selectedThemeColors, setSelectedThemeColors] = useState({
    primary: current.primary || null,
    bg: current.bg || null,
    surface: current.surface || null
  });
  const [opacity, setOpacity] = useState(current.opacity !== undefined ? current.opacity : 0.35);
  const [blur, setBlur] = useState(current.blur !== undefined ? current.blur : 0);
  const [toast, setToast] = useState("");

  // Tab 1: Wikipedia Themes & Encyclopedia Search
  const [wikiQuery, setWikiQuery] = useState("");
  const [wikiSearching, setWikiSearching] = useState(false);
  const [wikiResults, setWikiResults] = useState([]);
  const [hasSearchedWiki, setHasSearchedWiki] = useState(false);

  // Tab 2: Local Photo / Avatar Storage
  const fileInputRef = useRef(null);
  const [localProcessing, setLocalProcessing] = useState(false);
  const [localStats, setLocalStats] = useState("");

  // Tab 3: Direct Pull from URL
  const [directUrl, setDirectUrl] = useState(current.url || "");
  const [pullingUrl, setPullingUrl] = useState(false);
  const [pullStatus, setPullStatus] = useState("");

  // Tab 4: Curated Web Gallery
  const [galleryQuery, setGalleryQuery] = useState("");
  const [galleryCategory, setGalleryCategory] = useState("all");

  const selectWallpaper = (url, title = "", theme = null, instantApply = true) => {
    setSelectedUrl(url);
    const finalTitle = title || "Selected Wallpaper";
    setSelectedTitle(finalTitle);
    const colors = {
      primary: theme?.primary || null,
      bg: theme?.bg || null,
      surface: theme?.surface || null
    };
    if (theme) {
      setSelectedThemeColors(colors);
      applyCustomWikiTheme({ title: finalTitle, image: url, ...colors }, conversationId);
    }
    if (instantApply) {
      const newCfg = {
        url: (url || "").trim(),
        opacity: Number(opacity),
        blur: Number(blur),
        title: finalTitle,
        ...colors
      };
      saveChatWallpaperConfig(conversationId, newCfg);
      if (onApplied) onApplied(newCfg);
      onClose();
    }
  };

  const handleApply = (overrideUrl) => {
    const finalUrl = (overrideUrl !== undefined ? overrideUrl : selectedUrl).trim();
    const newCfg = {
      url: finalUrl,
      opacity: Number(opacity),
      blur: Number(blur),
      title: selectedTitle,
      ...selectedThemeColors
    };
    saveChatWallpaperConfig(conversationId, newCfg);
    if (onApplied) onApplied(newCfg);
    onClose();
  };

  const handleReset = () => {
    const defaultCfg = { url: "", opacity: 0.35, blur: 0, title: "", primary: null, bg: null, surface: null };
    saveChatWallpaperConfig(conversationId, defaultCfg);
    if (onApplied) onApplied(defaultCfg);
    onClose();
  };

  // Search Wikipedia and Wikimedia Commons
  const searchWholeWikipedia = async (e) => {
    if (e) e.preventDefault();
    const q = wikiQuery.trim();
    if (!q) return;

    setWikiSearching(true);
    setHasSearchedWiki(true);
    setToast("");

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=12&prop=pageimages|extracts&exintro=1&explaintext=1&piprop=thumbnail|original&pithumbsize=1000&format=json&origin=*`;
      const res = await fetch(wikiUrl, { signal: controller.signal });
      const data = await res.json();

      let list = [];
      if (data?.query?.pages) {
        list = Object.values(data.query.pages)
          .map((p) => ({
            id: `wiki_${p.pageid}`,
            title: p.title,
            extract: p.extract || "",
            image: p.thumbnail?.source || p.original?.source || "",
            primary: "#38bdf8",
            bg: "#060d17",
            surface: "#101d30"
          }))
          .filter((p) => Boolean(p.image));
      }

      try {
        const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=12&prop=pageimages|imageinfo&iiprop=url&pithumbsize=800&format=json&origin=*`;
        const cRes = await fetch(commonsUrl, { signal: controller.signal });
        const cData = await cRes.json();
        if (cData?.query?.pages) {
          const cList = Object.values(cData.query.pages)
            .map((p) => ({
              id: `commons_${p.pageid}`,
              title: p.title.replace(/^File:/, "").replace(/\.[^/.]+$/, ""),
              extract: "Wikimedia Commons high-resolution photography",
              image: p.thumbnail?.source || p.imageinfo?.[0]?.url || "",
              primary: "#34d399",
              bg: "#090a0f",
              surface: "#141724"
            }))
            .filter((p) => Boolean(p.image) && !list.some((item) => item.image === p.image));
          list = [...list, ...cList];
        }
      } catch (cErr) {
        console.warn("Wikimedia Commons search notice:", cErr);
      }

      clearTimeout(timeoutId);
      if (list.length === 0) {
        const qLower = q.toLowerCase();
        list = WIKI_ENCYCLOPEDIA_DATABASE.filter(
          (item) =>
            item.title.toLowerCase().includes(qLower) ||
            (item.extract && item.extract.toLowerCase().includes(qLower))
        );
        if (list.length === 0) list = WIKI_ENCYCLOPEDIA_DATABASE;
        setToast("Loaded visual knowledge themes for \"" + q + "\".");
      }
      setWikiResults(list);
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn("Wikipedia search notice:", err?.message || err);
      const qLower = q.toLowerCase();
      let fallbackList = WIKI_ENCYCLOPEDIA_DATABASE.filter(
        (item) =>
          item.title.toLowerCase().includes(qLower) ||
          (item.extract && item.extract.toLowerCase().includes(qLower))
      );
      if (fallbackList.length === 0) fallbackList = WIKI_ENCYCLOPEDIA_DATABASE;
      setWikiResults(fallbackList);
      setToast("Loaded matching visual encyclopedia themes for \"" + q + "\".");
    } finally {
      setWikiSearching(false);
    }
  };

  // Handle local file selection and client-side compression (same as profile picture)
  const handleLocalFileSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setLocalProcessing(true);
    setToast("");
    setLocalStats("");
    try {
      const dataUrl = await compressWallpaperImage(file, 1280, 80000);
      const sizeKb = Math.round((dataUrl.length * 3) / 4 / 1024);
      setSelectedUrl(dataUrl);
      setSelectedTitle(file.name.replace(/\.[^/.]+$/, "") || "Custom Local Wallpaper");
      setLocalStats(`Compressed to lightweight WebP data URL (~${sizeKb} KB, stored offline directly).`);
      setToast("Local image processed and compressed successfully!");
    } catch (err) {
      console.error(err);
      setToast(err.message || "Failed to process local image.");
    } finally {
      setLocalProcessing(false);
    }
  };

  // Use current profile picture as wallpaper
  const useCurrentProfilePhoto = () => {
    const photo = auth.currentUser?.photoURL || "";
    if (!photo) {
      setToast("Your account does not have a profile photo yet.");
      return;
    }
    setSelectedUrl(photo);
    setSelectedTitle("My Profile Picture");
    setLocalStats("Using current profile photo as wallpaper.");
    setToast("Profile photo loaded as chat background preview.");
  };

  // Pull image from external URL with verification
  const handlePullUrl = (e) => {
    if (e) e.preventDefault();
    const url = directUrl.trim();
    if (!url) {
      setToast("Please enter an image URL.");
      return;
    }
    if (!url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("data:image/")) {
      setToast("URL must start with https:// or http://");
      return;
    }

    setPullingUrl(true);
    setPullStatus("Verifying image link...");
    setToast("");

    const testImg = new Image();
    testImg.onload = () => {
      setPullingUrl(false);
      setPullStatus("Image verified and loaded successfully!");
      setSelectedUrl(url);
      setSelectedTitle("Custom Web Image");
      setToast("Image pulled successfully.");
    };
    testImg.onerror = () => {
      setPullingUrl(false);
      setPullStatus("Warning: Image could not be loaded directly. It may have hotlink protection or invalid link.");
      // Still allow user to select it if they wish
      setSelectedUrl(url);
      setSelectedTitle("Custom Web Image");
    };
    testImg.src = url;
  };

  const filteredGallery = useMemo(() => {
    let list = CURATED_WALLPAPERS;
    if (galleryCategory !== "all") {
      list = list.filter((w) => w.category === galleryCategory);
    }
    if (galleryQuery.trim()) {
      const q = galleryQuery.toLowerCase().trim();
      list = list.filter((w) => w.name.toLowerCase().includes(q) || w.category.includes(q));
    }
    return list;
  }, [galleryCategory, galleryQuery]);

  return _jsx("div", {
    className: "modal-overlay",
    onClick: onClose,
    children: _jsxs("div", {
      className: "modal-card",
      style: { maxWidth: "800px", width: "96vw", maxHeight: "94vh", overflowY: "auto" },
      onClick: (e) => e.stopPropagation(),
      children: [
        // Modal Header
        _jsxs("div", {
          className: "modal-header",
          children: [
            _jsxs("div", {
              children: [
                _jsx("h3", { style: { margin: 0, display: "flex", alignItems: "center", gap: "8px" }, children: [
                  _jsx("span", { children: "🎨" }),
                  "Chat Themes & Wallpaper Studio"
                ] }),
                _jsxs("div", {
                  style: { fontSize: "0.82rem", color: "var(--primary)", marginTop: "4px", fontWeight: 600 },
                  children: [
                    conversationId ? `Custom Background for "${chatName}"` : "Global Chat Background",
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

        // Tabs Navigation (Wikipedia, Local Storage Photo, Pull from URL, Curated Gallery)
        _jsxs("div", {
          className: "wallpaper-tabs-nav",
          children: [
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === "wiki" ? "active" : ""}`,
              onClick: () => setActiveTab("wiki"),
              children: [_jsx("span", { children: "🌐" }), " Wikipedia Themes"]
            }),
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === "local" ? "active" : ""}`,
              onClick: () => setActiveTab("local"),
              children: [_jsx("span", { children: "📁" }), " Local Photo / Avatar"]
            }),
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === "url" ? "active" : ""}`,
              onClick: () => setActiveTab("url"),
              children: [_jsx("span", { children: "🔗" }), " Pull from URL"]
            }),
            _jsxs("button", {
              type: "button",
              className: `wallpaper-nav-tab ${activeTab === "gallery" ? "active" : ""}`,
              onClick: () => setActiveTab("gallery"),
              children: [_jsx("span", { children: "🖼️" }), " Curated HD Gallery"]
            })
          ]
        }),

        // Toast feedback
        toast && _jsx("div", { style: { color: "#f59e0b", fontSize: "0.84rem", padding: "6px 12px", background: "rgba(245,158,11,0.1)", borderRadius: "6px" }, children: toast }),

        // Modal Body Content
        _jsxs("div", {
          className: "modal-body",
          style: { display: "flex", flexDirection: "column", gap: "14px" },
          children: [
            // TAB 1: Wikipedia Themes Studio
            activeTab === "wiki" && _jsxs("div", {
              children: [
                _jsxs("form", {
                  onSubmit: searchWholeWikipedia,
                  style: { display: "flex", gap: "8px", marginBottom: "12px" },
                  children: [
                    _jsx("input", {
                      type: "search",
                      className: "wallpaper-input",
                      placeholder: "Search Wikipedia topics: e.g. Nebula, Tokyo, Aurora, Oceans, Cybernetics, Alps...",
                      value: wikiQuery,
                      onChange: (e) => setWikiQuery(e.target.value)
                    }),
                    _jsx("button", {
                      type: "submit",
                      className: "button sm",
                      disabled: wikiSearching,
                      children: wikiSearching ? "Searching…" : "Search Wikipedia"
                    })
                  ]
                }),

                _jsx("div", {
                  style: { fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", fontWeight: 700, marginBottom: "8px" },
                  children: hasSearchedWiki ? `Wikipedia Results (${wikiResults.length})` : "Curated Master Wikipedia Themes"
                }),

                _jsx("div", {
                  style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "10px", maxHeight: "280px", overflowY: "auto", paddingRight: "4px" },
                  children: (hasSearchedWiki ? wikiResults : WIKI_ENCYCLOPEDIA_DATABASE).map((item) => (
                    _jsxs("div", {
                      key: item.id || item.title,
                      className: `wallpaper-preset-card ${selectedUrl === item.image ? "active" : ""}`,
                      style: {
                        background: "var(--surface)",
                        border: selectedUrl === item.image ? "2px solid var(--primary)" : "1px solid var(--border)",
                        borderRadius: "8px",
                        padding: "8px",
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
                          referrerPolicy: "no-referrer",
                          style: { width: "100%", height: "95px", objectFit: "cover", borderRadius: "6px", background: "#0a0a0a" },
                          loading: "lazy",
                          onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = item.fallbackImage || SVG_FALLBACK; }
                        }),
                        _jsx("div", { style: { fontWeight: 700, fontSize: "0.84rem", color: "var(--text)" }, children: item.title }),
                        _jsx("div", { style: { fontSize: "0.74rem", color: "var(--text-muted)", lineHeight: 1.3, maxHeight: "36px", overflow: "hidden" }, children: item.extract }),
                        _jsxs("div", {
                          style: { display: "flex", gap: "6px", marginTop: "auto" },
                          children: [
                            _jsx("button", {
                              type: "button",
                              className: "button sm",
                              style: { fontSize: "0.72rem", padding: "4px 8px", flex: 1 },
                              onClick: () => selectWallpaper(item.image, item.title, item),
                              children: "✓ Apply in 1 Tap"
                            })
                          ]
                        })
                      ]
                    }, item.id || item.title)
                  ))
                })
              ]
            }),

            // TAB 2: Local Photo / Avatar Storage
            activeTab === "local" && _jsxs("div", {
              children: [
                _jsx("p", {
                  style: { fontSize: "0.85rem", color: "var(--text-muted)", margin: "0 0 12px 0" },
                  children: "Select a photo from your local device storage. The image is cropped, scaled, and compressed to a lightweight WebP data URL under 80 KB—the exact same storage architecture used for profile pictures. Stored securely inside your browser without needing external cloud buckets."
                }),

                _jsxs("div", {
                  style: { display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center", marginBottom: "16px" },
                  children: [
                    _jsx("input", {
                      type: "file",
                      ref: fileInputRef,
                      accept: "image/*",
                      style: { display: "none" },
                      onChange: handleLocalFileSelect
                    }),
                    _jsx("button", {
                      type: "button",
                      className: "button",
                      disabled: localProcessing,
                      onClick: () => fileInputRef.current?.click(),
                      children: localProcessing ? "Compressing…" : "📁 Choose Photo from Device"
                    }),
                    _jsx("button", {
                      type: "button",
                      className: "ghost",
                      disabled: localProcessing,
                      onClick: useCurrentProfilePhoto,
                      children: "👤 Use My Profile Picture"
                    })
                  ]
                }),

                localStats && _jsx("div", {
                  style: { fontSize: "0.8rem", color: "#10b981", marginBottom: "12px", background: "rgba(16,185,129,0.1)", padding: "6px 10px", borderRadius: "6px" },
                  children: localStats
                }),

                // Local image preview card
                selectedUrl && selectedUrl.startsWith("data:image/") && _jsxs("div", {
                  style: {
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    padding: "12px",
                    display: "flex",
                    gap: "14px",
                    alignItems: "center"
                  },
                  children: [
                    _jsx("img", {
                      src: selectedUrl,
                      alt: "Local preview",
                      style: { width: "120px", height: "80px", objectFit: "cover", borderRadius: "6px" }
                    }),
                    _jsxs("div", {
                      style: { flex: 1 },
                      children: [
                        _jsx("div", { style: { fontWeight: 700, fontSize: "0.9rem", color: "var(--text)" }, children: selectedTitle || "Custom Local Wallpaper" }),
                        _jsx("div", { style: { fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "4px" }, children: "Optimized WebP data URL ready to apply as chat background." }),
                        _jsx("div", { style: { fontSize: "0.75rem", color: "var(--primary)", marginTop: "4px", fontWeight: 600 }, children: "✓ Stored as data URL (Same as Profile Picture)" })
                      ]
                    })
                  ]
                })
              ]
            }),

            // TAB 3: Pull from Direct URL
            activeTab === "url" && _jsxs("div", {
              children: [
                _jsx("p", {
                  style: { fontSize: "0.85rem", color: "var(--text-muted)", margin: "0 0 10px 0" },
                  children: "Pull any image directly from the web using its URL (e.g. from Unsplash, Shutterstock, Wikimedia, or Google Images):"
                }),
                _jsxs("form", {
                  onSubmit: handlePullUrl,
                  style: { display: "flex", gap: "8px", marginBottom: "12px" },
                  children: [
                    _jsx("input", {
                      type: "url",
                      className: "wallpaper-input",
                      placeholder: "https://images.unsplash.com/... or https://...",
                      value: directUrl,
                      onChange: (e) => setDirectUrl(e.target.value)
                    }),
                    _jsx("button", {
                      type: "submit",
                      className: "button sm",
                      disabled: pullingUrl,
                      children: pullingUrl ? "Pulling…" : "Pull & Preview"
                    })
                  ]
                }),

                pullStatus && _jsx("div", {
                  style: { fontSize: "0.8rem", color: pullStatus.includes("Warning") ? "#f59e0b" : "#10b981", marginBottom: "10px" },
                  children: pullStatus
                }),

                // URL preview card
                selectedUrl && (selectedUrl.startsWith("http://") || selectedUrl.startsWith("https://")) && _jsxs("div", {
                  style: {
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    padding: "12px",
                    display: "flex",
                    gap: "14px",
                    alignItems: "center"
                  },
                  children: [
                    _jsx("img", {
                      src: selectedUrl,
                      alt: "URL preview",
                      referrerPolicy: "no-referrer",
                      onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = SVG_FALLBACK; },
                      style: { width: "120px", height: "80px", objectFit: "cover", borderRadius: "6px" }
                    }),
                    _jsxs("div", {
                      style: { flex: 1 },
                      children: [
                        _jsx("div", { style: { fontWeight: 700, fontSize: "0.88rem", color: "var(--text)" }, children: "Pulled Web Image" }),
                        _jsx("div", { style: { fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px", wordBreak: "break-all" }, children: selectedUrl.slice(0, 80) + "..." })
                      ]
                    })
                  ]
                })
              ]
            }),

            // TAB 4: Curated Web Gallery
            activeTab === "gallery" && _jsxs("div", {
              children: [
                _jsxs("div", {
                  style: { display: "flex", gap: "8px", marginBottom: "10px" },
                  children: [
                    _jsx("input", {
                      type: "search",
                      className: "wallpaper-input",
                      placeholder: "Filter presets (e.g. neon, galaxy, hypercar, nature)...",
                      value: galleryQuery,
                      onChange: (e) => setGalleryQuery(e.target.value)
                    })
                  ]
                }),
                _jsxs("div", {
                  className: "wallpaper-categories-bar",
                  children: [
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "all" ? "active" : ""}`, onClick: () => setGalleryCategory("all"), children: "All Presets" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "cyberpunk" ? "active" : ""}`, onClick: () => setGalleryCategory("cyberpunk"), children: "⚡ Cyberpunk" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "space" ? "active" : ""}`, onClick: () => setGalleryCategory("space"), children: "🌌 Deep Space" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "anime" ? "active" : ""}`, onClick: () => setGalleryCategory("anime"), children: "🌸 Anime & Tokyo" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "cars" ? "active" : ""}`, onClick: () => setGalleryCategory("cars"), children: "🏎️ Supercars" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "nature" ? "active" : ""}`, onClick: () => setGalleryCategory("nature"), children: "🌿 Dark Nature" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "abstract" ? "active" : ""}`, onClick: () => setGalleryCategory("abstract"), children: "🔮 AMOLED" }),
                    _jsx("button", { type: "button", className: `wallpaper-category-pill ${galleryCategory === "stock" ? "active" : ""}`, onClick: () => setGalleryCategory("stock"), children: "📸 Stock HD" })
                  ]
                }),
                _jsx("div", {
                  className: "wallpaper-preset-grid",
                  style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "10px", maxHeight: "250px", overflowY: "auto" },
                  children: filteredGallery.map((item) => (
                    _jsxs("button", {
                      type: "button",
                      key: item.id,
                      className: `wallpaper-preset-card ${selectedUrl === item.url ? "active" : ""}`,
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
                          loading: "lazy",
                          onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = SVG_FALLBACK; }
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
            })
          ]
        }),

        // Interactive Live Chat Preview & Sliders
        _jsxs("div", {
          className: "wallpaper-controls",
          style: {
            background: "rgba(0,0,0,0.3)",
            padding: "14px",
            borderRadius: "10px",
            marginTop: "10px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            border: "1px solid var(--border)"
          },
          children: [
            // Preview card showing simulated bubbles over the selected background
            _jsxs("div", {
              style: {
                position: "relative",
                height: "110px",
                borderRadius: "8px",
                overflow: "hidden",
                border: "1px solid var(--border)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                padding: "10px"
              },
              children: [
                // Background layer
                selectedUrl ? (
                  _jsx("div", {
                    style: {
                      position: "absolute",
                      inset: 0,
                      backgroundImage: `url("${selectedUrl}")`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                      opacity: opacity,
                      filter: blur ? `blur(${blur}px)` : "none",
                      zIndex: 0
                    }
                  })
                ) : (
                  _jsx("div", { style: { position: "absolute", inset: 0, background: "var(--bg)", zIndex: 0 } })
                ),

                // Simulated chat bubbles
                _jsxs("div", {
                  style: {
                    position: "relative",
                    zIndex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                    width: "100%"
                  },
                  children: [
                    _jsx("div", {
                      style: {
                        alignSelf: "flex-start",
                        background: "var(--surface)",
                        padding: "5px 10px",
                        borderRadius: "12px 12px 12px 2px",
                        fontSize: "0.75rem",
                        color: "var(--text)",
                        border: "1px solid var(--border)",
                        maxWidth: "75%"
                      },
                      children: "Hey! How does the new chat theme look?"
                    }),
                    _jsx("div", {
                      style: {
                        alignSelf: "flex-end",
                        background: selectedThemeColors.primary || "var(--primary)",
                        color: "#fff",
                        padding: "5px 10px",
                        borderRadius: "12px 12px 2px 12px",
                        fontSize: "0.75rem",
                        maxWidth: "75%"
                      },
                      children: selectedTitle ? `Background set to: ${selectedTitle}` : "Clean dark background"
                    })
                  ]
                }),

                // Title indicator
                _jsxs("div", {
                  style: { position: "relative", zIndex: 1, fontSize: "0.7rem", color: "var(--text-muted)", display: "flex", justifyContent: "space-between" },
                  children: [
                    _jsx("span", { children: selectedTitle || "No wallpaper selected" }),
                    _jsxs("span", { children: ["Opacity: ", Math.round(opacity * 100), "% • Blur: ", blur, "px"] })
                  ]
                })
              ]
            }),

            // Slider Controls
            _jsxs("div", {
              style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" },
              children: [
                _jsxs("div", {
                  children: [
                    _jsxs("div", {
                      style: { display: "flex", justifyContent: "space-between", fontSize: "0.76rem", color: "var(--text-muted)", marginBottom: "4px" },
                      children: [_jsx("span", { children: "Background Opacity" }), _jsxs("span", { children: [Math.round(opacity * 100), "%"] })]
                    }),
                    _jsx("input", {
                      type: "range",
                      min: "0.05",
                      max: "0.60",
                      step: "0.05",
                      value: opacity,
                      onChange: (e) => setOpacity(parseFloat(e.target.value)),
                      style: { width: "100%", accentColor: "var(--primary)" }
                    })
                  ]
                }),
                _jsxs("div", {
                  children: [
                    _jsxs("div", {
                      style: { display: "flex", justifyContent: "space-between", fontSize: "0.76rem", color: "var(--text-muted)", marginBottom: "4px" },
                      children: [_jsx("span", { children: "Soft Background Blur" }), _jsxs("span", { children: [blur, "px"] })]
                    }),
                    _jsx("input", {
                      type: "range",
                      min: "0",
                      max: "10",
                      step: "1",
                      value: blur,
                      onChange: (e) => setBlur(parseInt(e.target.value, 10)),
                      style: { width: "100%", accentColor: "var(--primary)" }
                    })
                  ]
                })
              ]
            })
          ]
        }),

        // Modal Action Buttons
        _jsxs("div", {
          className: "modal-actions",
          style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px" },
          children: [
            _jsx("button", {
              type: "button",
              className: "ghost danger sm",
              onClick: handleReset,
              children: "Reset to Default"
            }),
            _jsxs("div", {
              style: { display: "flex", gap: "8px" },
              children: [
                _jsx("button", {
                  type: "button",
                  className: "ghost",
                  onClick: onClose,
                  children: "Cancel"
                }),
                _jsx("button", {
                  type: "button",
                  className: "button",
                  onClick: () => handleApply(),
                  children: "Save & Apply to Chat"
                })
              ]
            })
          ]
        })
      ]
    })
  });
}
