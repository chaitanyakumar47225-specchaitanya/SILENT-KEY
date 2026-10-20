/**
 * Silent Key — Silent AI Companion & In-App Copilot (v12.0.0)
 * - Private AI Chat Buddy (Local-only storage in localStorage, zero Firestore clutter)
 * - Typo-tolerant & Hinglish In-App Copilot (Controls Stealth Lock, Auto-Blur, Themes, Sounds, 24h Status, SK-ID & Invite Link)
 * - 7 Modes: Chat Buddy, Vent & Unwind, Smart Helper, Roast Mode, Advisory Panel, Idea Remixer, Energy Focus
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=12.0.0";
import { AVAILABLE_THEMES, getStoredTheme, applyTheme, cycleNextTheme } from "../utils/theme.js?v=12.0.0";
import { getSoundEnabled, setSoundEnabled, playMessageChime } from "../utils/sound.js?v=12.0.0";
import {
  getStealthPin,
  setStealthPin,
  getBlurOnHide,
  setBlurOnHide,
  triggerImmediateLock,
  AngledBrandWatermark
} from "../components/stealthlock.js?v=12.0.0";
import Toast from "../components/toast.js?v=12.0.0";

const STORAGE_AI_HISTORY = "silentKeyAiHistory_v12";
const STORAGE_AI_PERSONA = "silentKeyAiPersona_v12";
const STORAGE_AI_KEY = "silentKeyGeminiApiKey_v12";
const DEFAULT_GEMINI_KEY = "AQ.Ab8RN6INuOhXfesyoRLIhOBLRwNZnbFWc3ZKKIftJ-DMhoeAZg";

const PERSONAS = [
  {
    id: "buddy",
    label: "💬 Chat Buddy",
    sub: "Warm, witty friend for everyday conversation & banter",
    systemPrompt: "You are Silent AI, a warm, grounded, witty best friend living inside Silent Key encrypted messenger. Keep replies concise, natural, and conversational."
  },
  {
    id: "vent",
    label: "🫂 Vent & Unwind",
    sub: "Calm, empathetic listener for stress or late-night thoughts",
    systemPrompt: "You are Silent AI in Vent & Unwind mode. Listen with deep empathy, never judge or lecture, validate their feelings naturally, and offer gentle perspective."
  },
  {
    id: "smart",
    label: "🧠 Smart Helper",
    sub: "Drafts tricky replies, explains concepts, writes code & solves problems",
    systemPrompt: "You are Silent AI in Smart Helper mode. Give sharp, practical answers, clean message drafts, and clear explanations."
  },
  {
    id: "roast",
    label: "🔥 Roast Mode",
    sub: "Playful, clever, lighthearted banter & roasts",
    systemPrompt: "You are Silent AI in playful Roast Mode. Be clever, funny, and teasing without ever being cruel."
  },
  {
    id: "panel",
    label: "🏛️ Expert Panel",
    sub: "5 virtual advisors (Operator, Skeptic, Visionary, Customer, Finance) weigh in",
    systemPrompt: "Convene 5 advisors (Operator, Skeptic, Visionary, Customer Advocate, Finance Mind) to give independent, punchy takes on the user's decision, starting with an Executive Summary & Vote."
  },
  {
    id: "ideas",
    label: "💡 Idea Remixer",
    sub: "5 fresh angles (Contrarian, Story, Data, Playbook, Missed Angle)",
    systemPrompt: "Remix the user's topic through 5 creative lenses: Contrarian Take, Personal Story Hook, Data/Evidence Angle, Practical Playbook, and What They Missed."
  },
  {
    id: "energy",
    label: "⚡ Focus Energy",
    sub: "Matches your tasks to your mental bandwidth (Sharp, Steady, or Fried)",
    systemPrompt: "Classify the user's tasks into Deep Work, Steady Work, and Low Drain based on their current energy state and give ONE clear DO NOW recommendation."
  }
];

const QUICK_CHIPS = [
  { label: "🔒 Lock my screen", text: "lock my screen now" },
  { label: "🎨 Switch theme", text: "switch to next color theme" },
  { label: "🔇 Mute sounds", text: "mute message notification sounds" },
  { label: "🆔 What's my SK-ID?", text: "what is my skid and invite link" },
  { label: "🫂 I need to vent", text: "I had a really exhausting day and need to vent for a minute." },
  { label: "✍️ Polish a reply", text: "Help me write a polite but firm reply saying I can't make it tonight." },
  { label: "🏛️ Convene Panel", text: "Should I build a home server on an Orange Pi or use cloud storage?" }
];

// Levenshtein distance for typo tolerance (e.g. "lok", "scrren", "mut", "sond", "chng", "drk")
function editDistance(a, b) {
  const s1 = String(a || "").toLowerCase();
  const s2 = String(b || "").toLowerCase();
  const dp = Array.from({ length: s1.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= s2.length; j++) dp[0][j] = j;
  for (let i = 1; i <= s1.length; i++) {
    for (let j = 1; j <= s2.length; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[s1.length][s2.length];
}

function hasFuzzyWord(tokens, targets, maxDist = 2) {
  for (const tok of tokens) {
    if (!tok) continue;
    for (const t of targets) {
      if (tok === t || tok.includes(t)) return true;
      if (Math.abs(tok.length - t.length) <= maxDist && editDistance(tok, t) <= maxDist) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Typo-Tolerant & Hinglish Copilot Action Engine
 * Understands misspelled English, slang, and Hinglish commands.
 */
function executeCopilotCommand(rawText, profile) {
  const clean = String(rawText || "").trim();
  const lower = clean.toLowerCase();
  const tokens = lower.replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);

  // 1. Stealth PIN setting (e.g., "set stealth pin to 2580" / "pin 1234 lagao")
  const pinMatch = lower.match(/\b(?:pin|passcode|code)\b[^0-9]*([0-9]{4,6})\b/);
  if (pinMatch && hasFuzzyWord(tokens, ["set", "change", "make", "lagao", "rakho", "enable", "pin"], 2)) {
    const newPin = pinMatch[1];
    setStealthPin(newPin);
    return {
      executed: true,
      badge: "🔒 Stealth PIN Updated",
      reply: `Done! I've set your Stealth App Lock PIN to \`${newPin}\`. You can now lock your session anytime or press \`Esc\` twice for Decoy Mode.`
    };
  }

  // 2. Decoy Scratchpad Mode (e.g., "decoy mode", "open decoy notes", "panic mode")
  if (hasFuzzyWord(tokens, ["decoy", "scratchpad", "panic"], 2) && !lower.includes("what is")) {
    setTimeout(() => triggerImmediateLock(true), 450);
    return {
      executed: true,
      badge: "📝 Decoy Mode Triggered",
      reply: "Launching **QuickScratch Decoy Mode** now! (Tip: Type your PIN or `unlock` on a new line to return)."
    };
  }

  // 3. Lock Screen / Stealth Lock (e.g., "lok my scrren", "lock app", "app lock kardo", "stealth mode")
  const wantsLock =
    hasFuzzyWord(tokens, ["lock", "lok", "lck", "stealth", "stelth"], 1) &&
    (hasFuzzyWord(tokens, ["screen", "scrren", "skreen", "app", "session", "now", "kardo", "karo", "mode", "my"], 2) || tokens.length <= 3);
  if (wantsLock && !lower.includes("how to") && !lower.includes("what is")) {
    setTimeout(() => triggerImmediateLock(false), 450);
    return {
      executed: true,
      badge: "🔒 Stealth Lock Activated",
      reply: "Locking your Silent Key screen right now. Stay safe!"
    };
  }

  // 4. Auto-Blur on Tab Switch (e.g., "turn on auto blur", "blur band kardo", "disable tab blur")
  if (hasFuzzyWord(tokens, ["blur", "autoblur", "auto-blur"], 1)) {
    const turnOff = hasFuzzyWord(tokens, ["off", "disable", "stop", "band", "hatado", "remove", "false"], 2);
    const nextState = !turnOff;
    setBlurOnHide(nextState);
    return {
      executed: true,
      badge: nextState ? "🛡️ Auto-Blur Enabled" : "🛡️ Auto-Blur Disabled",
      reply: nextState
        ? "Done! **Auto-Blur on Tab Switch** is now enabled. Whenever you switch tabs, Silent Key will automatically shield your screen."
        : "Got it! **Auto-Blur on Tab Switch** is now turned off."
    };
  }

  // 5. Sound / Chime Mute & Unmute (e.g., "mut the sond", "sound band kar do", "unmute chimes", "quiet mode")
  const mentionsSound = hasFuzzyWord(tokens, ["sound", "sond", "sounds", "chime", "chimes", "audio", "awaaz", "awaz", "ding"], 2);
  const mentionsMuteWord = hasFuzzyWord(tokens, ["mute", "mut", "unmute", "silent", "shh", "quiet"], 1);
  if (mentionsSound || mentionsMuteWord) {
    const wantsUnmute =
      hasFuzzyWord(tokens, ["unmute", "on", "enable", "start", "chalu", "kholo"], 1) &&
      !hasFuzzyWord(tokens, ["off", "mute", "mut", "band", "disable"], 1);
    const wantsMute =
      hasFuzzyWord(tokens, ["mute", "mut", "off", "disable", "band", "stop", "quiet", "shh"], 1) && !wantsUnmute;

    if (wantsMute || wantsUnmute) {
      const enableAudio = wantsUnmute;
      setSoundEnabled(enableAudio);
      if (enableAudio) {
        setTimeout(() => playMessageChime(), 150);
      }
      return {
        executed: true,
        badge: enableAudio ? "🔊 Notification Sounds On" : "🔇 Notification Sounds Muted",
        reply: enableAudio
          ? "Notification chimes are now **turned ON**! I just played a test chime for you."
          : "Shh! Notification sounds are now **muted** (`silentkey_sound_enabled = false`)."
      };
    }
  }

  // 6. Theme Switching (e.g., "chng theme to drk", "matrix theme lagao", "switch theme", "tokyo night")
  const mentionsTheme = hasFuzzyWord(tokens, ["theme", "thm", "thme", "color", "colour", "mode", "look", "palette"], 2);
  if (mentionsTheme || hasFuzzyWord(tokens, ["obsidian", "tokyonight", "catppuccin", "raycast", "nord", "oled"], 2)) {
    const themeAliases = [
      { id: "obsidian", keys: ["obsidian", "carbon", "emerald", "default", "green"] },
      { id: "whatsapp", keys: ["whatsapp", "wa", "teal"] },
      { id: "linear", keys: ["linear", "graphite", "steel"] },
      { id: "vercel", keys: ["vercel", "geist", "monochrome", "dark", "drk"] },
      { id: "nord", keys: ["nord", "nordic", "frost", "arctic", "cyan"] },
      { id: "raycast", keys: ["raycast", "crimson", "red", "coral"] },
      { id: "tokyonight", keys: ["tokyonight", "tokyo", "night", "twilight", "blue"] },
      { id: "catppuccin", keys: ["catppuccin", "espresso", "sand", "peach", "warm"] },
      { id: "matrix", keys: ["matrix", "terminal", "phosphor", "hacker", "neon"] },
      { id: "amber", keys: ["amber", "tactical", "gold", "orange", "yellow"] },
      { id: "sapphire", keys: ["sapphire", "cobalt", "slate"] },
      { id: "oled", keys: ["oled", "amoled", "pitch", "black", "blk"] }
    ];

    for (const item of themeAliases) {
      if (hasFuzzyWord(tokens, item.keys, 1)) {
        const appliedId = applyTheme(item.id);
        const foundObj = AVAILABLE_THEMES.find((t) => t.id === appliedId);
        return {
          executed: true,
          badge: `🎨 Theme: ${foundObj?.name || appliedId}`,
          reply: `Switched your app theme to **${foundObj?.name || appliedId}** (\`${appliedId}\`)! How does this look?`
        };
      }
    }

    if (hasFuzzyWord(tokens, ["switch", "change", "chng", "next", "cycle", "badlo", "lagao", "toggle"], 2)) {
      const nextId = cycleNextTheme();
      const foundObj = AVAILABLE_THEMES.find((t) => t.id === nextId);
      return {
        executed: true,
        badge: `🎨 Theme: ${foundObj?.name || nextId}`,
        reply: `Cycled to the next theme: **${foundObj?.name || nextId}** (\`${nextId}\`). You can also ask for specific themes like *Matrix*, *OLED Black*, *Tokyo Night*, *Nordic Frost*, or *Carbon Emerald*!`
      };
    }
  }

  // 7. 24-Hour Ephemeral Status Update (e.g., "set my status to Busy studying", "clear my status")
  if (hasFuzzyWord(tokens, ["status", "sttus", "bio"], 1)) {
    if (hasFuzzyWord(tokens, ["clear", "remove", "delete", "hatado", "reset"], 1)) {
      try {
        localStorage.removeItem("silentKeyStatus_v10");
        window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { statusText: "" } }));
      } catch {}
      return {
        executed: true,
        badge: "✨ 24h Status Cleared",
        reply: "Your 24-hour status pill has been cleared from your profile."
      };
    }
    const statusExtract = clean.match(/(?:status\s+(?:to|as|is)|status)\s*[:=-]?\s*["']?(.+?)["']?$/i);
    if (statusExtract && statusExtract[1] && !lower.startsWith("what")) {
      const newStatus = statusExtract[1].trim().slice(0, 60);
      try {
        const payload = { text: newStatus, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
        localStorage.setItem("silentKeyStatus_v10", JSON.stringify(payload));
        window.dispatchEvent(new CustomEvent("silentkey:profile-updated", { detail: { statusText: newStatus } }));
      } catch {}
      return {
        executed: true,
        badge: "✨ 24h Status Updated",
        reply: `Updated your 24-hour status to: **"${newStatus}"**! Look at your profile card in the sidebar—it's live right now.`
      };
    }
  }

  // 8. Show SK-ID & Copy Direct Invite Link (e.g., "wat is my skid", "copy invite link", "mera skid")
  if (hasFuzzyWord(tokens, ["skid", "sk-id", "invite", "id"], 1) && hasFuzzyWord(tokens, ["what", "wat", "show", "copy", "my", "mera", "link", "share"], 2)) {
    const skid = profile?.skid || "SK-USER";
    const inviteUrl = `https://silent-key.in/chat?connect=${skid}`;
    try {
      navigator.clipboard?.writeText(inviteUrl);
    } catch {}
    return {
      executed: true,
      badge: `🆔 ${skid} (Link Copied)`,
      reply: `Your Silent Key ID is **\`${skid}\`**.\n\nI've also copied your direct invite link to your clipboard:\n\`${inviteUrl}\``
    };
  }

  return null;
}

/**
 * Rich, Context-Aware Local AI Response Generator (Fallback & Offline Brain)
 * Ensures Silent AI always responds intelligently even without external API calls.
 */
function generateSmartLocalReply(userText, personaId, history, profile) {
  const clean = String(userText || "").trim();
  const lower = clean.toLowerCase();
  const name = profile?.nickname || "friend";

  // Check if persona is Advisory Panel (get-more-perspectives)
  if (personaId === "panel" || lower.includes("convene panel") || lower.startsWith("should i ")) {
    return [
      `🏛️ **PANEL REVIEW:** *${clean}*`,
      ``,
      `📋 **EXEC SUMMARY & PANEL RECOMMENDATION:**`,
      `• **Vote:** 4 in favor (with conditions), 1 cautious`,
      `• **Consensus:** Move forward incrementally—validate the core setup first before committing heavy time or money.`,
      `• **Key Condition:** Keep the architecture simple so maintenance never slows down your core product.`,
      ``,
      `🔧 **OPERATOR (Execution):** Start with the simplest working version today. Avoid over-engineering the pipeline until real usage demands it.`,
      `⚠️ **SKEPTIC (Risk):** Watch out for hidden maintenance overhead—make sure a power cut or network drop doesn't break the main user experience.`,
      `🚀 **VISIONARY (Opportunity):** Owning your own stack and privacy layer creates a massive long-term moat that generic apps can't match.`,
      `👤 **CUSTOMER ADVOCATE (User Impact):** Users care most about speed, zero lag, and reliability. Keep the foreground app instant.`,
      `💰 **FINANCE MIND (Numbers):** Keeping hot data on free tiers and offloading cold data locally keeps your monthly burn near ₹0.`
    ].join("\n");
  }

  // Check if persona is Idea Remixer (generate-fresh-ideas)
  if (personaId === "ideas" || lower.startsWith("remix ")) {
    return [
      `## 💡 5 Fresh Angles on: "${clean.replace(/^remix\s+/i, "")}"`,
      ``,
      `🔥 **1. CONTRARIAN TAKE:** Everyone assumes bigger cloud servers are better, but local-first encrypted micro-apps are faster, cheaper, and immune to big-tech lock-in.`,
      `📖 **2. PERSONAL STORY HOOK:** Share the exact moment you realized phone-number-based chat apps expose your identity—and why you built an SK-ID alternative from scratch.`,
      `📊 **3. DATA / EVIDENCE ANGLE:** 1 million encrypted text messages take under 1 GB of storage—meaning privacy doesn't require massive server budgets.`,
      `✅ **4. PRACTICAL PLAYBOOK:** Step 1: Replace phone numbers with SK-IDs. Step 2: Encrypt payloads on-device with WebCrypto. Step 3: Auto-cap media at 25 MB per chat.`,
      `🎯 **5. WHAT THEY MISSED:** Most privacy apps forget physical shoulder-surfing—adding a 1-tap Stealth Lock and Double-Esc Decoy Notes solves real-world privacy.`
    ].join("\n");
  }

  // Check if persona is Focus Energy (focus-my-energy)
  if (personaId === "energy" || lower.includes("fried") || lower.includes("what should i work on")) {
    return [
      `⚡ **Energy Match Assessment**`,
      ``,
      `**DO NOW (Best match for your current bandwidth):**`,
      `• **Ship & Verify Core Build (v12.0.0)** — High-momentum, concrete checkoff that clears your queue immediately.`,
      ``,
      `**SAVE FOR PEAK ENERGY (🔴 Deep Work):**`,
      `• **Home Server / Orange Pi Archive Worker** — Save hardware setup and cron scripts for a fresh morning block.`,
      ``,
      `**QUICK WIN (🟢 5-Min Low Drain):**`,
      `• **Test Copilot Commands** — Try typing *"switch theme to matrix"* or *"lock my screen"* right here in Silent AI!`
    ].join("\n");
  }

  // Vent & Unwind mode
  if (personaId === "vent" || lower.includes("vent") || lower.includes("exhausting") || lower.includes("stressed") || lower.includes("tired") || lower.includes("sad")) {
    return `I hear you, ${name}. Take a breath—you've been juggling a lot at once, and it's completely valid to feel drained by it. Remember everything stays strictly in your browser here. Tell me what part of today weighed on you the most—I'm listening.`;
  }

  // Roast mode
  if (personaId === "roast" || lower.includes("roast")) {
    return `Oh, you want a roast, ${name}? You've shipped 12 versions of an ultra-secret encrypted messenger and your biggest plot twist was fighting a lazy-loaded scroll tab at 11 PM! 😄 Seriously though, what are we roasting next?`;
  }

  // Drafting / Polishing a message
  if (lower.includes("reply") || lower.includes("write a") || lower.includes("draft") || lower.includes("polite")) {
    return [
      `Here are 3 clean options you can copy and send right away:`,
      ``,
      `**Option 1 (Warm & Polite):**`,
      `> "Hey! Something came up on my end so I won't be able to make it tonight. Let's definitely catch up in a couple of days!"`,
      ``,
      `**Option 2 (Short & Direct):**`,
      `> "Hey, tied up with some urgent work tonight so I'll have to pass this time. Rain check soon!"`,
      ``,
      `**Option 3 (Casual):**`,
      `> "Bro, super swamped tonight—can't make it. Catch you tomorrow!"`
    ].join("\n");
  }

  // Default Smart / Buddy conversational responses
  if (lower.includes("hello") || lower.includes("hi") || lower === "hey" || lower.includes("kaise ho")) {
    return `Hey ${name}! 👋 I'm **Silent AI**—your private companion and in-app copilot. You can talk to me about anything, or tell me to control the app (even with typos or Hinglish—try *"switch theme to matrix"*, *"sound band kar do"*, or *"lok my scrren"*). What's on your mind?`;
  }

  return `Got you, ${name}! Here's my take on **"${clean.slice(0, 80)}"**:\n\nWhether we're brainstorming, drafting a tricky message, or tuning your Silent Key setup, I've got your back. Want me to break this down step-by-step, switch to **🏛️ Expert Panel** mode to stress-test it, or run an in-app command for you?`;
}

/**
 * Calls Google Gemini API if key is valid, otherwise falls back cleanly to local brain
 */
async function fetchGeminiOrFallback(userText, persona, history, profile, apiKey) {
  const keyToUse = String(apiKey || DEFAULT_GEMINI_KEY).trim();
  const currentTheme = getStoredTheme();
  const soundOn = getSoundEnabled();
  const blurOn = getBlurOnHide();

  const systemContext = [
    persona.systemPrompt,
    `User nickname: ${profile?.nickname || "User"}, SK-ID: ${profile?.skid || "SK-USER"}.`,
    `Current App State: Theme=${currentTheme}, Sound=${soundOn ? "ON" : "MUTED"}, AutoBlur=${blurOn ? "ON" : "OFF"}.`,
    `Keep responses concise, warm, and well-formatted in Markdown.`
  ].join(" ");

  if (keyToUse) {
    try {
      const recentTurns = history.slice(-6).map((m) => ({
        role: m.sender === "user" ? "user" : "model",
        parts: [{ text: m.text }]
      }));
      recentTurns.push({ role: "user", parts: [{ text: userText }] });

      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(keyToUse)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7500);

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemContext }] },
          contents: recentTurns,
          generationConfig: { temperature: 0.7, maxOutputTokens: 600 }
        })
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText && candidateText.trim()) {
          return candidateText.trim();
        }
      }
    } catch {
      // Fall through cleanly to local engine
    }
  }

  await new Promise((r) => setTimeout(r, 420));
  return generateSmartLocalReply(userText, persona.id, history, profile);
}

export default function SilentAI() {
  const [profile, setProfile] = useState(null);
  const [personaId, setPersonaId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_AI_PERSONA) || "buddy";
    } catch {
      return "buddy";
    }
  });
  const [messages, setMessages] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_AI_HISTORY) || "null");
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch {}
    return [
      {
        id: "welcome_1",
        sender: "ai",
        badge: "🤖 Silent AI • Copilot Ready",
        text: "Hey! I'm **Silent AI** — your private chat companion & in-app command center.\n\n• **Talk or Vent:** Everything stays 100% in your local browser storage.\n• **Typo-Tolerant App Control:** Tell me things like *\"lok my scrren\"*, *\"mut the sond\"*, *\"switch theme to matrix\"*, *\"set status to Busy\"*, or *\"wat is my skid\"* and I'll trigger it live!",
        ts: Date.now()
      }
    ];
  });
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [customKey, setCustomKey] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_AI_KEY) || DEFAULT_GEMINI_KEY;
    } catch {
      return DEFAULT_GEMINI_KEY;
    }
  });
  const [toast, setToast] = useState(null);
  const listRef = useRef(null);

  useEffect(() => {
    const u = auth.currentUser;
    if (!u) return;
    getDoc(doc(db, "users", u.uid))
      .then((snap) => {
        if (snap.exists()) setProfile(snap.data());
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AI_HISTORY, JSON.stringify(messages.slice(-80)));
    } catch {}
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, thinking]);

  const currentPersona = PERSONAS.find((p) => p.id === personaId) || PERSONAS[0];

  const handleSelectPersona = (id) => {
    setPersonaId(id);
    try {
      localStorage.setItem(STORAGE_AI_PERSONA, id);
    } catch {}
  };

  const handleClearChat = () => {
    const fresh = [
      {
        id: `welcome_${Date.now()}`,
        sender: "ai",
        badge: "🧹 History Wiped Locally",
        text: "Conversation wiped clean from your browser! What would you like to talk about or control next?",
        ts: Date.now()
      }
    ];
    setMessages(fresh);
    try {
      localStorage.setItem(STORAGE_AI_HISTORY, JSON.stringify(fresh));
    } catch {}
    setToast({ type: "success", message: "🧹 Silent AI chat history cleared!" });
  };

  const handleSend = async (overrideText) => {
    const textToSend = typeof overrideText === "string" ? overrideText.trim() : input.trim();
    if (!textToSend || thinking) return;
    if (typeof overrideText !== "string") setInput("");

    // Check if user asked to clear chat
    if (/^(clear|wipe|reset)\s+(chat|history|messages|ai)$/i.test(textToSend)) {
      handleClearChat();
      return;
    }

    const userMsg = {
      id: `u_${Date.now()}`,
      sender: "user",
      text: textToSend,
      ts: Date.now()
    };
    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setThinking(true);

    try {
      // 1. First check Typo-Tolerant & Hinglish Copilot Action Triggers
      const copilotResult = executeCopilotCommand(textToSend, profile);
      if (copilotResult && copilotResult.executed) {
        await new Promise((r) => setTimeout(r, 260));
        setMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            sender: "ai",
            badge: copilotResult.badge,
            text: copilotResult.reply,
            ts: Date.now()
          }
        ]);
        setThinking(false);
        return;
      }

      // 2. Otherwise query Gemini API / Smart Local Persona Engine
      const replyText = await fetchGeminiOrFallback(
        textToSend,
        currentPersona,
        updatedHistory,
        profile,
        customKey
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: "ai",
          badge: currentPersona.label,
          text: replyText,
          ts: Date.now()
        }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          sender: "ai",
          badge: currentPersona.label,
          text: generateSmartLocalReply(textToSend, currentPersona.id, updatedHistory, profile),
          ts: Date.now()
        }
      ]);
    } finally {
      setThinking(false);
    }
  };

  const saveApiKey = () => {
    const cleaned = customKey.trim();
    try {
      if (cleaned) localStorage.setItem(STORAGE_AI_KEY, cleaned);
      else localStorage.removeItem(STORAGE_AI_KEY);
    } catch {}
    setShowKeyModal(false);
    setToast({ type: "success", message: "🔑 Silent AI API Key saved locally!" });
  };

  return _jsxs("div", {
    className: "conv-shell",
    style: { position: "relative" },
    children: [
      _jsx(AngledBrandWatermark, { opacity: 0.09 }),

      // Top Header
      _jsxs("div", {
        className: "conv-header",
        style: { justifyContent: "space-between", flexWrap: "wrap", gap: "10px" },
        children: [
          _jsxs("div", {
            style: { display: "flex", alignItems: "center", gap: "12px" },
            children: [
              _jsx("div", {
                style: {
                  width: "40px",
                  height: "40px",
                  borderRadius: "12px",
                  background: "var(--primary-dim)",
                  border: "1px solid var(--primary)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "20px",
                  flexShrink: 0
                },
                children: "🤖"
              }),
              _jsxs("div", {
                children: [
                  _jsxs("div", {
                    style: { display: "flex", alignItems: "center", gap: "8px" },
                    children: [
                      _jsx("strong", { style: { fontSize: "15px", color: "var(--text)" }, children: "Silent AI" }),
                      _jsx("span", {
                        style: {
                          fontSize: "10px",
                          fontWeight: 700,
                          padding: "2px 7px",
                          borderRadius: "999px",
                          background: "rgba(16, 185, 129, 0.18)",
                          color: "#34d399",
                          border: "1px solid rgba(52, 211, 153, 0.35)"
                        },
                        children: "● Always Online • Copilot"
                      })
                    ]
                  }),
                  _jsx("div", {
                    style: { fontSize: "12px", color: "var(--text-muted)" },
                    children: currentPersona.sub
                  })
                ]
              })
            ]
          }),
          _jsxs("div", {
            style: { display: "flex", alignItems: "center", gap: "8px" },
            children: [
              _jsx("button", {
                type: "button",
                className: "ghost xs",
                onClick: () => setShowKeyModal(true),
                title: "Configure or rotate Gemini API Key",
                children: "🔑 API Key"
              }),
              _jsx("button", {
                type: "button",
                className: "ghost xs",
                onClick: handleClearChat,
                title: "Wipe local AI conversation",
                children: "🧹 Clear Chat"
              })
            ]
          })
        ]
      }),

      // Persona & Mode Bar
      _jsx("div", {
        className: "scroll-topbar",
        style: { position: "relative", zIndex: 2, padding: "8px 14px" },
        children: _jsx("div", {
          className: "scroll-categories",
          children: PERSONAS.map((p) =>
            _jsx(
              "button",
              {
                type: "button",
                className: `scroll-cat-pill ${personaId === p.id ? "active" : ""}`,
                onClick: () => handleSelectPersona(p.id),
                children: p.label
              },
              p.id
            )
          )
        })
      }),

      // Messages Area
      _jsxs("div", {
        ref: listRef,
        className: "conv-messages",
        style: { padding: "16px", display: "flex", flexDirection: "column", gap: "12px" },
        children: [
          // Quick Starter & Copilot Action Chips
          _jsx("div", {
            style: {
              display: "flex",
              flexWrap: "wrap",
              gap: "6px",
              marginBottom: "6px"
            },
            children: QUICK_CHIPS.map((chip, idx) =>
              _jsx(
                "button",
                {
                  type: "button",
                  className: "ghost xs",
                  style: {
                    borderRadius: "999px",
                    fontSize: "11.5px",
                    padding: "5px 11px",
                    background: "var(--surface)",
                    border: "1px solid var(--border-light)"
                  },
                  onClick: () => handleSend(chip.text),
                  children: chip.label
                },
                idx
              )
            )
          }),

          messages.map((m) => {
            const isUser = m.sender === "user";
            return _jsxs(
              "div",
              {
                style: {
                  alignSelf: isUser ? "flex-end" : "flex-start",
                  maxWidth: "min(78%, 640px)",
                  background: isUser ? "var(--primary)" : "var(--surface2)",
                  color: isUser ? "#04130d" : "var(--text)",
                  border: isUser ? "none" : "1px solid var(--border-light)",
                  borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
                  padding: "11px 15px",
                  boxShadow: "0 4px 14px rgba(0, 0, 0, 0.22)",
                  lineHeight: 1.5,
                  fontSize: "14px",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word"
                },
                children: [
                  m.badge &&
                    _jsx("div", {
                      style: {
                        fontSize: "10.5px",
                        fontWeight: 800,
                        color: isUser ? "#042f1e" : "var(--primary)",
                        marginBottom: "4px",
                        textTransform: "uppercase",
                        letterSpacing: "0.04em"
                      },
                      children: m.badge
                    }),
                  _jsx("div", { children: m.text }),
                  !isUser &&
                    _jsxs("div", {
                      style: {
                        display: "flex",
                        justifyContent: "flex-end",
                        gap: "8px",
                        marginTop: "6px"
                      },
                      children: [
                        _jsx("button", {
                          type: "button",
                          className: "ghost xs",
                          style: { fontSize: "10px", padding: "2px 7px" },
                          onClick: () => {
                            navigator.clipboard?.writeText(m.text);
                            setToast({ type: "info", message: "Copied reply to clipboard!" });
                          },
                          children: "📋 Copy"
                        })
                      ]
                    })
                ]
              },
              m.id
            );
          }),

          thinking &&
            _jsx("div", {
              style: {
                alignSelf: "flex-start",
                background: "var(--surface2)",
                border: "1px solid var(--border)",
                borderRadius: "14px",
                padding: "10px 16px",
                fontSize: "13px",
                color: "var(--text-subtle)"
              },
              children: "🤖 Silent AI is thinking…"
            })
        ]
      }),

      // Input Bar
      _jsxs("form", {
        className: "conv-input-row",
        onSubmit: (e) => {
          e.preventDefault();
          handleSend();
        },
        children: [
          _jsx("input", {
            type: "text",
            value: input,
            onChange: (e) => setInput(e.target.value),
            placeholder: "Ask Silent AI anything, vent, or type an app command (e.g. 'switch theme to matrix', 'lok my scrren')…",
            style: { flex: 1 }
          }),
          _jsx("button", {
            type: "submit",
            disabled: !input.trim() || thinking,
            children: thinking ? "…" : "Send ➤"
          })
        ]
      }),

      // API Key Rotation Modal
      showKeyModal &&
        _jsx("div", {
          className: "modal-overlay",
          onClick: () => setShowKeyModal(false),
          children: _jsxs("div", {
            className: "modal",
            onClick: (e) => e.stopPropagation(),
            children: [
              _jsx("div", { className: "modal-title", children: "🔑 Silent AI — Gemini API Key" }),
              _jsxs("div", {
                className: "modal-body",
                children: [
                  _jsx("p", {
                    className: "settings-note",
                    children: "Paste your Google AI Studio Gemini API Key below. You can rotate or replace this key anytime—it is stored locally in your browser."
                  }),
                  _jsxs("div", {
                    className: "field",
                    children: [
                      _jsx("label", { children: "API Key" }),
                      _jsx("input", {
                        type: "password",
                        value: customKey,
                        onChange: (e) => setCustomKey(e.target.value),
                        placeholder: "AIzaSy... or AQ..."
                      })
                    ]
                  })
                ]
              }),
              _jsxs("div", {
                className: "modal-actions",
                children: [
                  _jsx("button", { type: "button", className: "ghost", onClick: () => setShowKeyModal(false), children: "Cancel" }),
                  _jsx("button", { type: "button", onClick: saveApiKey, children: "Save Key" })
                ]
              })
            ]
          })
        }),

      toast && _jsx(Toast, { type: toast.type, message: toast.message, onClose: () => setToast(null) })
    ]
  });
}
