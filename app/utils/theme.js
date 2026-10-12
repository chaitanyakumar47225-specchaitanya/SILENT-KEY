/**
 * Silent Key — App Appearance & Dynamic Theme Engine
 * Manages multiple aesthetic themes with instant CSS token switching & persistence.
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

export function getStoredTheme() {
  if (typeof localStorage === "undefined") return "obsidian";
  return localStorage.getItem(THEME_STORAGE_KEY) || "obsidian";
}

export function applyTheme(themeId) {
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

export function cycleNextTheme() {
  const current = getStoredTheme();
  const idx = AVAILABLE_THEMES.findIndex(t => t.id === current);
  const next = AVAILABLE_THEMES[(idx + 1) % AVAILABLE_THEMES.length];
  return applyTheme(next.id);
}

export default {
  AVAILABLE_THEMES,
  getStoredTheme,
  applyTheme,
  cycleNextTheme
};
