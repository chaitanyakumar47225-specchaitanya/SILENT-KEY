<!-- Updated for Silent Key v14.9.788 -->
## Release v14.9.788 (November 2, 2026) — Complete Handover & Video/Voice/Notification Polish
- **Unobstructed Full-Screen Video Calls**:
  - In active video calls (`callState === "connected"`), the central avatar circle and large participant grid are collapsed into a sleek, semi-transparent floating top pill (`[📹 Live Video • Contact Name • 02:15]`), giving remote video 100% unobstructed screen real estate.
  - Floating draggable/corner Picture-in-Picture (PiP) window for local camera preview.
- **HD Video Camera Clarity & Resolution**:
  - Upgraded media constraints to request high-definition 1080p/720p capture: `{ width: { ideal: 1920, min: 1280 }, height: { ideal: 1080, min: 720 }, frameRate: { ideal: 30, min: 24 } }`.
  - Configured WebRTC video sender parameters with `maxBitrate = 2500000` (2.5 Mbps HD stream), `maxFramerate = 30`, and `degradationPreference = 'maintain-resolution'`.
- **Eliminated Black Camera Mount Race Condition**:
  - Replaced synchronous element assignment with a reactive DOM mount hook inside `useVoiceCall` that binds `localStreamRef` and `remoteStreamRef` to `<video>` elements as soon as they mount in the DOM.
- **HD Voice Call Audio & FEC Optimization**:
  - Studio 48 kHz Opus audio constraints (`sampleRate: 48000`, `channelCount: 1`, `sampleSize: 16`).
  - SDP Opus optimization: `maxaveragebitrate=64000`, `useinbandfec=1`, `usedtx=0` to prevent voice-clipping on packet loss.
  - Center avatar circle on voice calls pulses with an active breathing green ring when sound is transmitted.
- **Audible Continuous Ringtone & Pre-Unlocked Audio**:
  - Replaced the faint 7% volume beep with a loud (0.60 gain) dual-tone telephone alert pattern repeating continuously every 2 seconds.
  - AudioContext is pre-unlocked on user touch anywhere on the page to prevent browser autoplay blocking.
- **Global Incoming Call Listener (`WEBSITE/app/components/layout.js`)**:
  - Incoming calls are detected globally whether the user is on the chat list, in settings, or has the tab in the background.
  - Shows a persistent incoming call card and triggers high-priority Service Worker notifications with vibration `[500, 250, 500, 250, 500]` and `🟢 Answer` / `🔴 Decline` action buttons.
- **Frequent Notification Onboarding Prompt (`WEBSITE/app/components/notificationprompt.js`)**:
  - Never auto-enabled (default is off!).
  - If notifications are off or permission is not granted, gracefully prompts the user with `[Turn On]` or `[Later]` (with a recurring 45-minute reminder cooldown).

---

<!-- Updated for Silent Key v14.2.23 -->
## Release v14.2.23 (October 31, 2026) — Complete Architectural & Feature Handover
- **Interactive Voice Note Waveforms & Multi-Speed Audio Controls**:
  - Voice notes (`🎤VOICE1:`) now sample 32 normalized audio amplitude peaks (`peaks: [...]`) during microphone capture using Web Audio API (`AudioContext` + `AnalyserNode`).
  - Upgraded `VoiceNotePlayer` (`WEBSITE/app/pages/conversation.js`) with an interactive 32-bar visualizer, touch/click scrub-to-seek, and instant `1× / 1.5× / 2×` playback speed cycling.
  - Full backward compatibility: older voice notes without stored peaks automatically compute an aesthetic sine/decay speech waveform.
- **Peer-to-Peer Encrypted Video Calling**:
  - Fully replaced the "Video Calls — Coming Soon" placeholder with active WebRTC video calling in `WEBSITE/app/utils/voicecall.js` and `WEBSITE/app/pages/conversation.js`.
  - Captures dual audio/video streams (`getUserMedia({ audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } })`).
  - Full-Screen Video Call overlay with full remote video rendering, floating Picture-in-Picture (PiP) local camera preview, camera toggle on/off, mobile front/rear camera flip (`🔄 Flip`), and screen sharing (`🖥️ Share Screen`).
  - Updated `/calls/{convId}` in `firestore.rules` and `WEBSITE/firestore.rules` to permit `callMedium: "video" | "voice"`.
  - Integrated in-chat Call Log cards (`📞CALL1:`) with `📹 Video Call` badge and exact duration, arrival, and end timestamps.
- **True Background Web Push Notifications (`sw.js` & `WEBSITE/app/utils/notifications.js`)**:
  - Upgraded `sw.js` and `WEBSITE/sw.js` with native `push` and `notificationclick` event listeners, vibration patterns, and action buttons (`🟢 Answer` & `🔴 Decline` for calls; `💬 Open Chat` for messages).
  - Background dispatch and registration helper (`registerServiceWorkerPush` & `showNativeBackgroundNotification` in `notifications.js` + Cloudflare Pages Function `/api/notify`).
- **Retained & Tested Core Protections**:
  - Permanent message retention (text messages, voice notes, polls, locations never expire by time).
  - 25 MB per-chat photo/video FIFO eviction limit (`MAX_CHAT_MEDIA_BYTES = 26,214,400` bytes).
  - Platform & Group Moderation Engine (`WEBSITE/app/utils/moderation.js`) with Group Admin message removal (`🛡️ Remove Message (Admin)`).
  - Security-hardened `/api/media` (RS256 JWT validation, magic-byte inspection, strict CORS, and CSP headers).

---

<!-- Updated for Silent Key v13.8.0 -->
## Release v13.8.0 (October 28, 2026) — Complete Architectural & Feature Handover
- **In-Chat Voice Call History Logging (`📞CALL1:`)**: Every 1-to-1 and Group voice call automatically logs an E2EE encrypted Call Details Message card directly inside the chat stream (`WEBSITE/app/utils/voicecall.js`, `WEBSITE/app/pages/conversation.js`, `WEBSITE/app/components/chatcard.js`), recording:
  1. **Who started the call** (`callerName` & `callerId`)
  2. **How much time the call lasted** (`durationSeconds` & `durationFormatted`, e.g. `02m 15s`)
  3. **When the call arrived / started** (`arrivedAtMs` & `arrivedAtFormatted`)
  4. **When the call ended** (`endedAtMs` & `endedAtFormatted`)
  5. Call status (`Completed`, `Missed / No Answer`, or `Declined`) + one-tap `📞 Call Again` button.
- **Full-Screen 1-to-1 & 8-Participant Group Voice Calls (`MAX_GROUP_CALL_PARTICIPANTS = 8`)**:
  - Full-screen overlay (`sk-fullscreen-call-overlay`) when calling, receiving an incoming call, or connected.
  - Receiver gets a repetitive WebAudio ringtone + browser notification every 2.4 seconds and a full-screen incoming screen with `🔇 Mute` (silences ring and collapses full-screen to the top bar while keeping Answer/Hang Up active), `🟢 Answer`, and `🔴 Hang Up`.
  - Strict 8-participant cap enforced in both `voicecall.js` and `firestore.rules` (`request.resource.data.activeParticipants.size() <= 8`).
- **Permanent Message Retention & 25 MB Per-Chat Photo/Video Limit**:
  - Text messages, voice notes, polls, and location shares **never expire by time** (`expiresAt: null`, no 7-day cutoff hiding).
  - Removed 24-hour time-based media expiration from `/api/media`. Only photos and videos expire in oldest-first (FIFO) order when a conversation exceeds its **25 MB per-chat media limit** (`MAX_CHAT_MEDIA_BYTES = 26,214,400` bytes), tracked via exact `&sz=` byte sizes in `evaluateChatMediaQuota`.
- **Platform & Group Moderation Engine (`WEBSITE/app/utils/moderation.js`)**:
  - Group Admins and Group Owners can remove (`🛡️ Remove Message (Admin)`) any member's message for everyone at any time, enforced in UI and `firestore.rules`.
  - Includes permanent blocks, timed suspensions with auto-lift, one-time moderation appeals, live report context (last 5 messages), and a 15-msg/10s flood guard.
- **Security Hardening & Fixes**:
  - Fixed the `v12.5.43` photo/video upload black-screen crash (`payloadToSend` -> `rawPayload` in `conversation.js`), removed the `#/ai` route, hardened `/api/media` with RS256 Firebase JWT verification + binary magic-byte inspection + strict CORS + `nosniff`/CSP headers, and synchronized root `firestore.rules` with `WEBSITE/firestore.rules`.

---

# Silent Key — Primary Architectural Handover & Specification Guide
**Version:** v7.8.3 (Production Ready)  
**Last Updated:** October 2026  
**Status:** Cleaned Production Repository | Core Feature Set Active

---

## 1. Executive Overview

Silent Key is a privacy-centric, temporary messaging web platform centered around anonymous handles rather than personal phone numbers or sensitive credentials. The platform enables secure, ephemeral communication for individuals and groups without requiring invasive tracking, personal identifiers, or persistent database footprints.

---

## 2. Complete Website Feature Set

### 2.1 Anonymous Identity & Discovery (SK-ID System)
- **Unique Alphanumeric Identifiers:** Every user is assigned a deterministic SK-ID formatted as `SK-XXX000` (e.g., `SK-ADM999` for system administration, or `SK-XXXXXX` generated from user cryptographic keys).
- **Zero Phone Number Requirement:** No phone numbers, email addresses, or government credentials are required to sign up, discover contacts, or exchange messages.
- **Native SVG QR Code Sharing:** Built-in dynamic SVG QR code generation modal enables frictionless profile and SK-ID sharing across devices.
- **Search-by-SK-ID Index:** Fast-lookup discovery index allowing users to start private chats by exact SK-ID, with automated input sanitization, prefix normalization (`SK-`), and repair utilities.

### 2.2 Real-Time Direct & Group Messaging
- **Instant Firestore Synchronization:** Real-time bi-directional messaging with Firestore `onSnapshot` streaming, optimized with local IndexedDB cache recovery for instant initial renders.
- **Ephemeral / Disappearing Messages:** Message expiration countdown strictly begins when the recipient opens and sees the message (`seenAt`), ensuring recipients always have the intended retention window (default: 7 days) regardless of when the message was originally sent.
- **Message Reactions:** Real-time emoji reaction picker supporting standard emoji reactions (👍, ❤️, 😂, 😮, 😢) with instant badge counts.
- **Threaded Replies & References:** Quote-reply functionality attaching original sender identifiers and message text snippets to outgoing replies.
- **Real-Time Typing Indicators:** Sub-collection typing presence (`/typing/{convoId}/users/{uid}`) with automated 2.5s idle timeouts and unmount deletion.
- **Message Editing & Unsend (Grace Period):** 15-minute window for message authors to edit message content or trigger soft unsend operations.
- **Multi-User Group Chats:** Full group creation workflow supporting up to 30 members, customizable group names, custom group avatar photos, creator and administrator roles, member additions via SK-ID, and participant moderation.
- **Conversation Management:** Clear conversation history locally, hide conversations from active lists, and real-time unread badge counts.

### 2.3 Privacy Controls, Moderation & Safety
- **Bi-Directional User Blocking:** Instant user blocking and unblocking with bi-directional messaging prevention enforced both in UI state and Firestore security rules (`blockedBy` array).
- **In-App Abuse & Content Reporting:** Integrated reporting dialog enabling users to flag abusive messages, hate speech, spam, or harassment with direct dispatch to the moderation queue.
- **Moderation Actions & User Appeals:** Comprehensive account status tracking (active, suspended, blocked), visual suspension countdown screens, and formal in-app appeal submission pipelines.
- **Privacy Preferences:** Configurable read receipt broadcasting toggles and presence status controls.

### 2.4 Dynamic Theme Engine & Wikipedia Wallpaper Studio
- **7 Curated Visual Palettes:** One-click application theme switching between Midnight (default dark), Emerald, Cyberpunk, Rose, Ocean, Obsidian, and Amethyst.
- **In-Chat Themes & Wallpaper Studio (🎨 Option):** Accessible directly from the chat header, providing four integrated sources:
  1. **Wikipedia Themes:** Live Wikipedia topic queries and 12 curated master encyclopedia themes generating dynamic visual backgrounds and custom accent colors (`primary`, `bg`, `surface`), backed by an offline visual encyclopedia fallback.
  2. **Local Storage Photo Upload:** Allows users to pick any photo from local device storage, compresses it client-side to a lightweight WebP data URL under 80 KB (exact same compression and storage architecture as profile pictures in `avatarimage.js`), and stores it directly offline in browser storage without external cloud buckets.
  3. **Use Profile Picture:** One-click option to pull and set the user current profile avatar directly as the chat background.
  4. **Pull from Direct URL:** Allows users to enter any image URL, verify and test-load it in real time with status checks, and apply it as the chat background.
- **Interactive Background Controls:** Real-time opacity slider (5% to 60%), Gaussian blur slider (0 to 10px), and live chat bubble simulation preview.
- **Custom Per-User Nicknames:** Local client nickname overrides stored securely in browser storage, allowing users to rename contacts without altering remote profiles.

### 2.5 Profile & Avatar Management
- **Client-Side Avatar Image Compression:** Automated client-side canvas compressor cropping images square, resizing to 128x128 pixels, and compressing to lightweight WebP data URLs under 80 KB for direct storage in Firestore user documents without third-party file buckets.
- **Google Profile Photo Import:** Direct import of Google account avatars with one-click removal options.
- **Partner Ad Synchronization:** Strict pre-save verification checking whether partner advertisements are disabled by administrators, completely skipping promotional countdown overlays when ads are inactive.

### 2.6 Administrative Control Panel
- **User Management & Lookup:** Search user accounts by SK-ID, inspect profile details, suspend malicious users with timestamp limits, and review moderation history.
- **Server-Side Message Retention Cleanup:** Administrator-triggered batch deletion utility to purge expired messages across collections and manage Firestore storage quotas.
- **Partner Advertisement Management:** Dedicated advertisement panel allowing administrators to configure brand campaigns, set rotation intervals, preview banners live, toggle campaign active states, and permanently delete campaigns.
- **Inquiries & Sponsor Applications:** Review inbound advertiser sponsorship inquiries submitted through the public website (`adApplications`), inspect proposed budgets, update application review statuses, and launch campaigns.
- **Global Announcement Banner:** Site-wide broadcast banner system supporting four alert levels (info, warning, success, alert) with real-time toggle controls.

### 2.7 PWA & Production Web Infrastructure
- **Progressive Web App (PWA):** Web manifest (`site.webmanifest`) supporting standalone fullscreen installation on iOS, Android, macOS, and Windows.
- **Service Worker Architecture (`sw.js`):** Offline shell pre-caching, network-first caching for application scripts, runtime bypass for local development, and automatic cache invalidation for updated releases.
- **Standalone Informational Pages:** Complete static landing, educational, and legal page ecosystem:
  - `index.html`: Main landing page introducing the SK-ID concept and features.
  - `how-it-works.html`: Detailed architectural explanation of ephemeral messaging.
  - `security.html`: Client security policies, local data handling, and Firestore rules overview.
  - `privacy.html`: Data minimization commitments, zero tracker policy, and privacy guarantees.
  - `contact.html` & `contact-success.html`: Inbound user feedback and support channels.
  - `advertise.html`: Public sponsor partner application form for brand features.
  - `features.html`, `safety.html`, `help.html`, `guides.html`, `terms.html`, and `account-deletion.html`.

---

## 3. Directory Layout (Post-Cleanup)

```
SILENT-KEY/
├── .env                              # Production environment variables
├── .gitignore                        # Git exclusion configuration
├── .gitattributes                   # Git text attribute configuration
├── handover.md                       # This primary architectural handover guide
├── README.md                         # Project overview and entry documentation
├── Silent_Key_Versions_Bugs_Fixes.pptx # Project journey 29-slide presentation
├── Silent_Key_Complete_Project_Summary.pdf # Comprehensive project summary document
├── Silent_Key_Complete_Project_Summary.txt # Plaintext project summary document
├── firestore.indexes.json           # Composite Firestore indexing rules
├── _redirects                       # Cloudflare Pages SPA rewrite and redirect rules
├── _headers                         # Edge security, CSP, and caching headers
├── _redirects                        # Canonical domain and SPA route rewrites
├── package.json                      # Repository metadata (type: module)
└── WEBSITE/                          # Production Web Application Root
    ├── index.html                    # Public landing page
    ├── app.html                      # Single-page application entry point
    ├── sw.js                         # PWA Service worker
    ├── site.webmanifest              # PWA manifest
    ├── firestore.rules               # Cloud Firestore security rules
    ├── assets/                       # Static media, icons, and ad creatives
    └── app/
        ├── main.js                   # Application bootstrap
        ├── app.js                    # Route router & global providers
        ├── firebase.js               # Firebase Client initialization (WebSockets)
        ├── components/               # React components (Avatars, Modals, Banners, Ads)
        ├── pages/                    # SPA Views (Chat, Conversation, Admin, Avatar, Settings)
        ├── styles/                   # CSS themes and global styling
        └── utils/                    # Core utilities (Time, SK-ID, Avatars, Notifications)
```

---

## 4. Key Architectural Decisions & Resolved Deficiencies

1. **Native WebSocket Transport (`app/firebase.js`):**
   - Configured with `experimentalAutoDetectLongPolling: true`. Never use `experimentalForceLongPolling: true`, which exhausts browser connection limits (6 connections per host) and introduces latency spikes.
2. **Conversation Metadata Snapshot Resilience (`app/pages/conversation.js`):**
   - The metadata `onSnapshot` listener never throws fatal errors on `!snap.exists()`, allowing asynchronous document auto-creation (`uidA_uidB`) to complete safely.
   - Includes explicit administrator bypass so system administrators (`RWkRVggx3tSQhnk7FNNwnuOo2lv1`, `silent.key.msg@gmail.com`) can inspect reported user chats without getting rejected by participant arrays.
3. **Resilient Wikipedia Media Fallback (`app/components/chatwallpapermodal.js`):**
   - Uses high-availability Unsplash CDN assets in presets instead of hotlinked Wikimedia Commons URLs.
   - Live Wikipedia search queries fall back to the built-in offline visual encyclopedia database if network requests time out or are blocked by privacy shields.
   - All image elements implement `<img onError=...>` fallbacks to prevent broken image cards.
4. **Partner Advertisement Suppression (`app/pages/avatarpage.js`):**
   - Profile photo uploads verify both `silentkey_twincraft_ad_disabled` and `silentkey_ads_disabled` in `localStorage` alongside Firestore document status.
   - Disabled advertisements bypass promotional countdowns and save immediately.
5. **Campaign Deletion Cascade (`app/pages/admin.js`):**
   - Campaign delete actions invoke `confirmDeleteAd(ad)`, permanently removing documents from Firestore, updating local storage flags, updating component state, and dispatching `silentkey:ad-updated`.

---

## 5. Deployment Instructions

### Cloudflare Pages Deployment (Direct Static Upload)
The entire static frontend is hosted on Cloudflare Pages with zero build dependencies:
- **Upload Package:** `Silent_Key_Cloudflare_Upload.zip` (contains all `WEBSITE/` root files directly at root level).
- **Drag-and-Drop:** In Cloudflare Dashboard -> Workers & Pages -> Create application -> Pages -> Upload assets -> Drag & Drop the zip.
- **Custom Domain:** `silent-key.in` with DNS active on Cloudflare Anycast CDN.
- **Routing & SPA:** Cloudflare Pages natively processes `_redirects` for all clean routes (`/chat/*`, `/conversation/*`, `/settings`, `/admin`, `/login`).

### Contact & Advertising Form Notifications (FormSubmit AJAX + Firestore)
All Netlify form dependencies (`data-netlify="true"`) have been completely eliminated:
- **Email Forwarding:** Handled via FormSubmit AJAX (`https://formsubmit.co/ajax/silent.key.msg@gmail.com`). Submissions forward immediately to `silent.key.msg@gmail.com` with zero API keys and zero backend dependencies.
- **One-Time Activation:** The first submission from `silent-key.in` generates an activation confirmation to `silent.key.msg@gmail.com`. Once confirmed, all future submissions deliver seamlessly.
- **In-App Admin Records:** Simultaneously posted directly to Firebase Firestore REST API (`adApplications` collection), ensuring inquiries populate in `/admin` immediately.

### Firestore Security Rules Deployment
Deploy the verified security rules using the Firebase CLI:
```bash
firebase deploy --only firestore:rules
```
The rules file is located at `WEBSITE/firestore.rules`.

---

## 4. Cloudflare Pages & Global Edge Hosting Architecture
- **Static Asset Deployment:** The entire `WEBSITE/` directory functions as an autonomous static frontend requiring zero build commands (`Framework preset: None`, `Build output directory: WEBSITE` or root of upload).
- **Single-Page Application (SPA) Routing:** Cloudflare Pages natively evaluates `_redirects` for all routes (`/chat/*`, `/conversation/*`, `/settings`, `/avatar`, `/admin`, `/login`).
- **Canonical 301 Redirection:** Enforces canonical traffic from `https://www.silent-key.in/*` to `https://silent-key.in/:splat 301!`.
- **Global Anycast CDN & 0ms Cold Starts:** Assets are distributed across Cloudflare's edge network (with 20+ edge locations in India), delivering sub-50ms latency.
- **Continuous Deployment & 1-Click Rollbacks:** Every deployment receives a permanent preview URL and immutable deploy record, allowing instant 1-click rollbacks to any prior version.

---

## 5. SEO & Generative Engine Optimization (GEO) Standards
- **Optimal Title Tag:** `<title>Silent Key — Private Chat App & Temporary Messaging</title>` (51 characters).
- **Keyword Distribution:** 100% keyword consistency across Title, Meta Description (154 characters), H1 (`Private Temporary Messaging and Ephemeral Chat App Without Phone Numbers`), and H2/H3 headings covering: `silent key`, `chat`, `app`, `service`, `sk-id`, `user discovery`, `phone number`, `choose a nickname`.
- **Comprehensive Text Volume:** 1,753 words across structured sections and an interactive FAQ accordion.
- **Machine & AI Grounding (`/llms.txt`):** Standardized `/llms.txt` deployed at `WEBSITE/llms.txt` and root `llms.txt` for AI crawlers (Perplexity, ChatGPT, Claude, Gemini).
- **Structured Schema.org Graph:** Rich JSON-LD `@graph` containing `WebSite`, `Organization` (with `sameAs` social links), `WebApplication`, and `FAQPage`.
- **Asset Optimization:** Zero inline styles in `index.html`; all images compressed (WebP/optimized JPEG/PNG) with descriptive alt text; `twincraft-ad.js` minified to 8.7 KB.
- **Google AdSense Production Readiness:** Official publisher script (`ca-pub-8275895615912692`) and meta tags placed directly inside `<head>`; `ads.txt` at root; privacy policy compliant with third-party cookie opt-out disclosures.
- **Mobile Ergonomics:** `100dvh` viewport lock; docked bottom input bar with safe-area-inset; automated typing focus restoration; responsive mobile sponsor card.

---

## 7. Upcoming Product Roadmap
1. **True End-to-End Encryption (E2EE):**
   - Web Crypto API native ECDH (P-256 / X25519) key exchange with HKDF key derivation.
   - Client-side AES-256-GCM encryption for message text before sending to Firestore.
   - Zero-knowledge server architecture where Firestore holds ciphertexts only.
2. **Ephemeral Media Storage (Photos & Videos):**
   - To be implemented immediately after E2EE rollout.
   - Cloudflare R2 object storage ($0 egress bandwidth, 10 GB free tier).
   - In-browser WebP image downsizing and short video clip compression.
   - Rolling 7-day auto-purge aligned with message expiration timers.
