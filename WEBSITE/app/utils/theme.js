/**
 * Silent Key — App Appearance & Figma-Inspired Theme Engine (v11.0.0)
 * 12 Curated Professional Design Systems — Zero purple gradients, non-vibe-coded.
 */

export const AVAILABLE_THEMES = [
  {
    id: "obsidian",
    name: "Carbon Emerald",
    description: "Default WhatsApp/Supabase matte carbon & signal emerald",
    primary: "#10b981",
    bg: "#0b0e0d",
    surface: "#161c19"
  },
  {
    id: "whatsapp",
    name: "WhatsApp Dark",
    description: "Authentic WhatsApp Desktop dark slate & teal green",
    primary: "#00a884",
    bg: "#111b21",
    surface: "#202c33"
  },
  {
    id: "linear",
    name: "Linear Graphite",
    description: "Precision monochrome zinc & crisp steel blue",
    primary: "#38bdf8",
    bg: "#090a0b",
    surface: "#141619"
  },
  {
    id: "vercel",
    name: "Geist Monochrome",
    description: "High-contrast architectural pitch carbon & crisp teal",
    primary: "#14b8a6",
    bg: "#0a0a0a",
    surface: "#171717"
  },
  {
    id: "nord",
    name: "Nordic Frost",
    description: "Calm Scandinavian polar slate & arctic frost cyan",
    primary: "#88c0d0",
    bg: "#1e222a",
    surface: "#2e3440"
  },
  {
    id: "raycast",
    name: "Crimson Studio",
    description: "Dark editorial studio carbon with warm coral red",
    primary: "#f43f5e",
    bg: "#0d0b0c",
    surface: "#191517"
  },
  {
    id: "tokyonight",
    name: "Tokyo Night Slate",
    description: "Deep Japanese twilight slate with sky blue highlights",
    primary: "#0ea5e9",
    bg: "#0f141c",
    surface: "#1a2230"
  },
  {
    id: "catppuccin",
    name: "Espresso Sand",
    description: "Warm roast espresso with soft golden peach accents",
    primary: "#fb923c",
    bg: "#120f0d",
    surface: "#1e1916"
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
    description: "Warm industrial carbon and high-visibility amber",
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

const THEME_STORAGE_KEY = "silentKeyTheme_v11";
const CUSTOM_PALETTE_KEY = "silentKeyCustomPalette_v11";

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

function applyThemeCssVariables(themeObj) {
  if (typeof document === "undefined" || !themeObj) return;
  const root = document.documentElement;
  root.style.setProperty("--primary", themeObj.primary);
  root.style.setProperty("--primary-hover", themeObj.primary);
  root.style.setProperty("--bg", themeObj.bg);
  root.style.setProperty("--bg2", themeObj.bg);
  root.style.setProperty("--surface", themeObj.surface);
  root.style.setProperty("--surface2", themeObj.surface);
}

try {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    localStorage.removeItem("silentKeyTheme");
    localStorage.removeItem("silentKeyCustomPalette");
  }
} catch {}

export function getStoredTheme() {
  if (typeof localStorage === "undefined") return "obsidian";
  const stored = localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem("silentKeyTheme_v9");
  return AVAILABLE_THEMES.some((t) => t.id === stored) ? stored : "obsidian";
}

export function applyTheme(themeId) {
  if (typeof localStorage !== "undefined" && themeId !== "custom") {
    localStorage.removeItem(CUSTOM_PALETTE_KEY);
  }
  clearInlineThemeTokens();

  const found = AVAILABLE_THEMES.find((t) => t.id === themeId) || AVAILABLE_THEMES[0];
  if (typeof document !== "undefined") {
    if (found.id === "obsidian") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", found.id);
      applyThemeCssVariables(found);
    }
  }
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(THEME_STORAGE_KEY, found.id);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("silentkey:theme-changed", { detail: { theme: found.id } }));
  }
  return found.id;
}

export function applyCustomWikiTheme(item, conversationId = null) {
  if (!item) return;
  const baseThemeId = item.themeId && AVAILABLE_THEMES.some((t) => t.id === item.themeId) ? item.themeId : "obsidian";
  applyTheme(baseThemeId);

  if (typeof document !== "undefined" && item.primary && item.bg && item.surface) {
    applyThemeCssVariables(item);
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

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("silentkey:wallpaper-changed", {
      detail: { url: item.image, chatId: conversationId, conversationId, opacity: 0.28, blur: 2 }
    }));
  }
}

export function cycleNextTheme() {
  const current = getStoredTheme();
  const idx = AVAILABLE_THEMES.findIndex((t) => t.id === current);
  const next = AVAILABLE_THEMES[(idx + 1) % AVAILABLE_THEMES.length];
  return applyTheme(next.id);
}

try {
  if (typeof window !== "undefined" && typeof localStorage !== "undefined") {
    const initial = getStoredTheme();
    applyTheme(initial);
    const raw = localStorage.getItem(CUSTOM_PALETTE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved?.primary && saved?.bg && saved?.surface) {
        applyThemeCssVariables(saved);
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
