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

# Silent Key — System Architecture & Technical Specifications

## 1. System Overview
Silent Key is a client-side single-page application (SPA) built with React 18 using standard JavaScript ES Modules (ESM). It integrates directly with Firebase services (Authentication, Cloud Firestore) and is deployed statically via Netlify with custom PWA service worker caching.

```
┌─────────────────────────────────────────────────────────────┐
│                       Client Browser                        │
│  ┌───────────────────────┐       ┌───────────────────────┐  │
│  │   React UI Components │ <---> │ Local State & Storage │  │
│  └───────────────────────┘       └───────────────────────┘  │
│             │                                │              │
│             ▼                                ▼              │
│  ┌───────────────────────┐       ┌───────────────────────┐  │
│  │  Crypto & Key Store   │       │ PWA Service Worker    │  │
│  │  (Web Crypto API/IDB) │       │ (sw.js - Cache/Fetch) │  │
│  └───────────────────────┘       └───────────────────────┘  │
└─────────────┬────────────────────────────────┬──────────────┘
              │ WebSockets (TLS)               │ HTTPS
              ▼                                ▼
┌───────────────────────────┐      ┌──────────────────────────┐
│     Firebase Firestore    │      │ Netlify Static Hosting   │
│ - /users                  │      │ - index.html / app.html  │
│ - /conversations          │      │ - /app/* (ESM scripts)   │
│ - /messages               │      │ - /assets/* (creatives)  │
│ - /advertisements         │      │ - _redirects             │
│ - /adApplications         │      └──────────────────────────┘
└───────────────────────────┘
```

---

## 2. Directory Structure
```
WEBSITE/
├── index.html                  # Public landing page
├── app.html                    # SPA application entry point
├── sw.js                       # PWA Service Worker
├── _redirects                  # Netlify SPA routing rules
├── netlify.toml                # Build & header security headers
├── firestore.rules             # Comprehensive Firestore Security Rules
├── firestore.indexes.json      # Firestore composite indexes
├── assets/                     # Static media & ad creatives
│   └── advertisements/
│       └── twincraft/          # TwinCraft studio banner & product assets
└── app/
    ├── main.js                 # React root hydration
    ├── app.js                  # React Router (SPA routes)
    ├── firebase.js             # Firebase SDK client initialization
    ├── components/             # Reusable UI components
    │   ├── avatar.js           # Avatar renderer with online indicator
    │   ├── chatwallpapermodal.js # Wallpaper & Wikipedia search modal
    │   ├── confirmmodal.js     # Accessible confirmation dialog
    │   ├── layout.js           # Navigation bar & presence heartbeat
    │   ├── sidebar.js          # Chat navigation list & partner ad card
    │   ├── timedad.js          # 15-minute usage timed sponsor overlay
    │   ├── toast.js            # Notification toast alerts
    │   └── wikipediathememodal.js # Wikipedia theme creator
    ├── pages/                  # Page-level route views
    │   ├── admin.js            # Admin dashboard (Users, Ads, Reports)
    │   ├── avatarpage.js       # Profile photo compressor & uploader
    │   ├── chat.js             # Conversations list & search
    │   ├── conversation.js     # Real-time chat messaging view
    │   ├── login.js            # Google Auth & Anonymous sign-in
    │   ├── settings.js         # User preferences & account settings
    │   └── setup.js            # Profile setup (SK-ID generator)
    └── utils/                  # Core helpers & business logic
        ├── avatarimage.js      # Client-side 128x128 WebP compression
        ├── crypto.js           # Web Crypto API key management
        ├── notifications.js    # Web Notifications API bridge
        ├── skid.js             # SK-ID validation and formatting
        ├── time.js             # Timestamp conversions & formatting
        └── withtimeout.js      # Promise timeout wrapper
```

---

## 3. Core Technical Decisions

### 3.1 Firebase Initialization & Transport
- **Path:** `WEBSITE/app/firebase.js`
- **Transport Strategy:** Uses `experimentalAutoDetectLongPolling: true`. This instructs the Firebase SDK to connect via WebSockets first, avoiding HTTP/1.1 connection pool limits while preserving corporate firewall fallback.

### 3.2 Ephemeral Message Retention & Seen-Based Purge
- Messages default to a 7-day retention period (`MESSAGE_RETENTION_MS`).
- Messages are query-bounded and timestamped using `serverTimestamp()`.
- Deleted messages utilize soft-tombstoning (`deletedFor: [uid]`) and unsend capabilities within Firestore security rule constraints.

### 3.3 Admin Privileges & Enforcement
- Administrator authentication is enforced both in client code (`isAdminUser`) and server-side in `firestore.rules`:
  - Primary Owner UID: `RWkRVggx3tSQhnk7FNNwnuOo2lv1`
  - Owner Email: `silent.key.msg@gmail.com`
  - Custom Claims: `request.auth.token.admin == true`
