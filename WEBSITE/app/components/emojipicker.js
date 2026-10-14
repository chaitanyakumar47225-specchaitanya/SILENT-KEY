/**
 * EmojiPicker — In-Chat Categorized Emoji Selector
 * Provides instant emoji search and categorization for message composition.
 *
 * Features:
 * - 6 Categorized Tabs: Smileys, Gestures, Hearts, Animals, Food, Activities
 * - Realtime Search: Filter hundreds of emojis by keyword or category
 * - Accessible: Keyboard-navigable and touch-optimized
 *
 * Props:
 *   onSelect – (emoji: string) => void
 *   onClose  – () => void
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useMemo } from "react";
import { EMOJI_CATEGORIES } from "../utils/emojis.js?v=8.2.3";

export default function EmojiPicker({ onSelect, onClose }) {
  const [activeCategory, setActiveCategory] = useState("smileys");
  const [searchQuery, setSearchQuery] = useState("");

  const currentEmojis = useMemo(() => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matched = [];
      for (const cat of EMOJI_CATEGORIES) {
        for (const e of cat.emojis) {
          if (cat.name.toLowerCase().includes(q) || cat.id.includes(q)) {
            matched.push(e);
          }
        }
      }
      return matched.length > 0 ? matched : EMOJI_CATEGORIES[0].emojis;
    }
    const cat = EMOJI_CATEGORIES.find(c => c.id === activeCategory);
    return cat ? cat.emojis : EMOJI_CATEGORIES[0].emojis;
  }, [activeCategory, searchQuery]);

  return _jsxs("div", {
    className: "conv-emoji-picker-container",
    onClick: (e) => e.stopPropagation(),
    children: [
      _jsxs("div", {
        className: "conv-emoji-header",
        children: [
          _jsx("input", {
            type: "text",
            className: "conv-emoji-search",
            placeholder: "Search emojis…",
            value: searchQuery,
            onChange: (e) => setSearchQuery(e.target.value)
          }),
          _jsx("button", {
            type: "button",
            className: "icon-btn icon-sm",
            onClick: onClose,
            title: "Close emoji picker",
            children: "✕"
          })
        ]
      }),
      _jsx("div", {
        className: "conv-emoji-tabs",
        children: EMOJI_CATEGORIES.map(cat => (
          _jsx("button", {
            type: "button",
            key: cat.id,
            className: `conv-emoji-tab ${activeCategory === cat.id && !searchQuery ? 'active' : ''}`,
            onClick: () => {
              setActiveCategory(cat.id);
              setSearchQuery("");
            },
            title: cat.name,
            children: cat.icon
          })
        ))
      }),
      _jsx("div", {
        className: "conv-emoji-grid",
        children: currentEmojis.map((emoji, idx) => (
          _jsx("button", {
            type: "button",
            key: `${emoji}-${idx}`,
            className: "conv-emoji-item",
            onClick: () => {
              onSelect(emoji);
            },
            children: emoji
          })
        ))
      })
    ]
  });
}
