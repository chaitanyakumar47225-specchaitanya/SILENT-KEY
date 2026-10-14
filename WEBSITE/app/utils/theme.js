/**
 * Silent Key — App Appearance & Dynamic Theme Engine
 * Manages aesthetic themes and 1-click Wikipedia dynamic color/wallpaper themes.
 */

export const AVAILABLE_THEMES = [
  {
    id: "obsidian",
    name: "Obsidian Dark",
    description: "Default high-contrast cyber-minimalist obsidian & slate",
    primary: "#2563eb",
    bg: "#090a0d",
    surface: "#14171d"
  },
  {
    id: "sapphire",
    name: "Midnight Sapphire",
    description: "Deep oceanic navy with vibrant cobalt sapphire accents",
    primary: "#3b82f6",
    bg: "#060d1f",
    surface: "#0f1d3d"
  },
  {
    id: "matrix",
    name: "Matrix Emerald",
    description: "Dark tactical terminal aesthetic with neon emerald glow",
    primary: "#00e676",
    bg: "#040d07",
    surface: "#0e2417"
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk Neon",
    description: "High-tech synthwave with electric cyan and magenta highlights",
    primary: "#00e5ff",
    bg: "#07080f",
    surface: "#14172a"
  },
  {
    id: "amethyst",
    name: "Amethyst Purple",
    description: "Luxurious royal twilight with deep violet & electric lavender",
    primary: "#a855f7",
    bg: "#0a0614",
    surface: "#1b1133"
  },
  {
    id: "amber",
    name: "Solar Amber",
    description: "Warm golden embers and espresso tones with radiant amber",
    primary: "#f59e0b",
    bg: "#120d06",
    surface: "#271d11"
  },
  {
    id: "oled",
    name: "OLED Pure Black",
    description: "Zero pixel emission pitch black for maximum battery life and contrast",
    primary: "#60a5fa",
    bg: "#000000",
    surface: "#0d0d0d"
  }
];

const THEME_STORAGE_KEY = "silentKeyTheme";
const CUSTOM_PALETTE_KEY = "silentKeyCustomPalette";

export function getStoredTheme() {
  if (typeof localStorage === "undefined") return "obsidian";
  return localStorage.getItem(THEME_STORAGE_KEY) || "obsidian";
}

function clearInlineThemeTokens() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.removeProperty("--primary");
  root.style.removeProperty("--primary-hover");
  root.style.removeProperty("--bg");
  root.style.removeProperty("--bg2");
  root.style.removeProperty("--surface");
  root.style.removeProperty("--surface2");
}

export function applyTheme(themeId) {
  if (typeof localStorage !== "undefined" && themeId !== "custom") {
    localStorage.removeItem(CUSTOM_PALETTE_KEY);
  }
  clearInlineThemeTokens();

  const valid = AVAILABLE_THEMES.find(t => t.id === themeId) ? themeId : "obsidian";
  if (typeof document !== "undefined") {
    if (valid === "obsidian") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", valid);
    }
  }
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(THEME_STORAGE_KEY, valid);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("silentkey:theme-changed", { detail: { theme: valid } }));
  }
  return valid;
}

export function applyCustomWikiTheme(item, conversationId = null) {
  if (!item) return;
  const baseThemeId = item.themeId || "sapphire";
  applyTheme(baseThemeId);

  if (typeof document !== "undefined" && item.primary && item.bg && item.surface) {
    const root = document.documentElement;
    root.style.setProperty("--primary", item.primary);
    root.style.setProperty("--bg", item.bg);
    root.style.setProperty("--bg2", item.bg);
    root.style.setProperty("--surface", item.surface);
    root.style.setProperty("--surface2", item.surface);
  }

  if (typeof localStorage !== "undefined") {
    localStorage.setItem(CUSTOM_PALETTE_KEY, JSON.stringify({
      title: item.title || "Custom Theme",
      primary: item.primary || "#3b82f6",
      bg: item.bg || "#060d1f",
      surface: item.surface || "#0f1d3d",
      themeId: baseThemeId,
      image: item.image || ""
    }));
    if (item.image) {
      localStorage.setItem("silentKeyWallpaper", item.image);
      localStorage.setItem("silentKeyWallpaperOpacity", "0.28");
      localStorage.setItem("silentKeyWallpaperBlur", "2");
      if (conversationId) {
        localStorage.setItem(`silentKeyWallpaper_${conversationId}`, item.image);
        localStorage.setItem(`silentKeyChatWallpaper_${conversationId}`, JSON.stringify({
          url: item.image,
          title: item.title || "Custom Theme",
          opacity: 0.28,
          blur: 2
        }));
      }
    }
  }

  if (typeof window !== "undefined" && item.image) {
    window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", {
      detail: { url: item.image, chatId: conversationId, conversationId, opacity: 0.28, blur: 2 }
    }));
  }
}

export function cycleNextTheme() {
  const current = getStoredTheme();
  const idx = AVAILABLE_THEMES.findIndex(t => t.id === current);
  const next = AVAILABLE_THEMES[(idx + 1) % AVAILABLE_THEMES.length];
  return applyTheme(next.id);
}

// Restore custom palette if present on boot
try {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    const raw = localStorage.getItem(CUSTOM_PALETTE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved?.primary && saved?.bg && saved?.surface) {
        const root = document.documentElement;
        root.style.setProperty("--primary", saved.primary);
        root.style.setProperty("--bg", saved.bg);
        root.style.setProperty("--bg2", saved.bg);
        root.style.setProperty("--surface", saved.surface);
        root.style.setProperty("--surface2", saved.surface);
      }
    }
  }
} catch {}

export default {
  AVAILABLE_THEMES,
  getStoredTheme,
  applyTheme,
  applyCustomWikiTheme,
  cycleNextTheme
};
