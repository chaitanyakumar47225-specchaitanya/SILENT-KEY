/**
 * Silent Key — App Appearance & Dynamic Theme Engine (v9.0.0)
 * Default: Tactical Carbon & Signal Emerald (Zero gradients, non-vibe-coded)
 */

export const AVAILABLE_THEMES = [
  {
    id: "obsidian",
    name: "Carbon Emerald",
    description: "Default matte carbon & signal emerald engineering theme",
    primary: "#10b981",
    bg: "#0b0e0d",
    surface: "#161c19"
  },
  {
    id: "matrix",
    name: "Terminal Phosphor",
    description: "High-contrast dark terminal aesthetic with phosphor green",
    primary: "#22c55e",
    bg: "#050a07",
    surface: "#0d1a12"
  },
  {
    id: "amber",
    name: "Tactical Amber",
    description: "Warm industrial espresso and high-visibility amber",
    primary: "#f59e0b",
    bg: "#100c06",
    surface: "#1f170d"
  },
  {
    id: "sapphire",
    name: "Slate Cobalt",
    description: "Restrained architectural slate with crisp cobalt accents",
    primary: "#0284c7",
    bg: "#090d14",
    surface: "#111a27"
  },
  {
    id: "oled",
    name: "OLED Pitch Black",
    description: "Zero pixel emission pitch black with emerald highlights",
    primary: "#10b981",
    bg: "#000000",
    surface: "#0c0f0e"
  }
];

const THEME_STORAGE_KEY = "silentKeyTheme_v9";
const CUSTOM_PALETTE_KEY = "silentKeyCustomPalette_v9";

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

// Automatically purge legacy pre-v9 cached purple/blue/OLED themes on load
try {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    localStorage.removeItem("silentKeyTheme");
    localStorage.removeItem("silentKeyCustomPalette");
    clearInlineThemeTokens();
  }
} catch {}

export function getStoredTheme() {
  if (typeof localStorage === "undefined") return "obsidian";
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return AVAILABLE_THEMES.some(t => t.id === stored) ? stored : "obsidian";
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
  const baseThemeId = item.themeId && AVAILABLE_THEMES.some(t => t.id === item.themeId) ? item.themeId : "obsidian";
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
      primary: item.primary || "#10b981",
      bg: item.bg || "#0b0e0d",
      surface: item.surface || "#161c19",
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

// Initialize stored v9 theme on boot
try {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    const initial = getStoredTheme();
    applyTheme(initial);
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
