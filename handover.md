# Silent Key — Primary Architectural Handover & Specification Guide
**Version:** `v14.11.20` (Production Ready)  
**Last Updated:** December 14, 2026  
**Status:** Cleaned Production Repository | Complete Feature Set Active  
**Domain:** https://silent-key.in | **Firebase Project:** `silent-key-a92a9`  

---

## 1. Executive Summary & Philosophy
Silent Key is a privacy-centric, temporary and permanent messaging web platform centered around anonymous handles rather than personal phone numbers or sensitive credentials. The platform enables secure, encrypted communication for individuals and groups without requiring invasive tracking, personal identifiers, or persistent database footprints.

---

## 2. Complete Architectural Specification (v14.11.20)

### 2.1 WebRTC Video & Voice Calling Pipeline
- **Dual Stream WebRTC Mesh**: Supports 1-to-1 private calls and group calls capped at `MAX_GROUP_CALL_PARTICIPANTS = 8`.
- **Unobstructed Video Viewport**: Connected video calls collapse caller details into a sleek floating top badge (`[📹 Live Video • Contact • 02:15]`), giving remote video 100% full-screen display with corner floating PiP local camera preview.
- **HD Video 2.5 Mbps Bitrate**: Requests 1080p/720p constraints + 2.5 Mbps video sender bitrate with `maintain-resolution`.
- **Eliminated Black Camera Mount Race**: Reactive DOM mount hook in `useVoiceCall` binds streams to `<video>` elements as soon as they mount into the DOM.
- **Studio 48 kHz Voice Quality**: 48 kHz sampling with hardware echo cancellation, noise suppression, and SDP Opus optimization (`maxaveragebitrate=64000; useinbandfec=1; usedtx=0`).
- **Loud Continuous Ringtone**: 0.60 gain dual-tone telephone alert repeating every 2s, pre-unlocked on user touch.
- **Global Call Listener (`WEBSITE/app/components/layout.js`)**: Monitors calls platform-wide across all chats and background tabs, displaying alert banners and firing high-priority Service Worker alerts.
- **In-Chat Call Logs (📞CALL1:)**: E2EE messages recording caller identity, duration, arrival, and end timestamps directly in chat.

### 2.2 Interactive Voice Note Waveforms & Multi-Speed Audio
- **32-Bar Web Audio Analyser**: Samples 32 normalized amplitude peaks (0.12 to 1.0) during recording packed into `🎤VOICE1:`.
- **Interactive Scrubbing**: Tap or drag across 32 waveform bars to seek to any position.
- **Multi-Speed Cycling**: `1×`, `1.5×`, and `2×` speed toggles without pitch distortion.

### 2.3 Notification Policy & Background Web Push
- **Strict Opt-In (Never Default On)**: Notifications are strictly opt-in and require explicit user consent.
- **Notification Prompting Banner (`notificationprompt.js`)**: Frequently prompts users if notifications are off with a 45-minute reminder cooldown.
- **Service Worker Engine (`sw.js`)**: Background `push` and `notificationclick` listeners with call actions (`🟢 Answer` & `🔴 Decline`) and vibration.
- **Edge Push Dispatcher (`/api/notify`)**: Cloudflare Pages Function accepting authenticated dispatch events with strict Origin CORS guards.

### 2.4 Message Retention & 25 MB Media Cap
- **Permanent Text Messages**: Text messages, voice notes, polls, and locations never expire by time (`expiresAt: null`).
- **25 MB Per-Chat Photo/Video Cap**: Photos and videos expire in FIFO order when a conversation exceeds 25 MB (`MAX_CHAT_MEDIA_BYTES = 26,214,400` bytes).
- **Exact Byte Tracking**: Media URLs carry `&sz=<bytes>` so quota calculations track real binary footprint, not short URL length.
- **10s Burn-on-Read (🔥BURN1:)**: Self-destructing messages destroy 10 seconds after being revealed.

### 2.5 Platform & Group Moderation Engine
- **Group Admin Message Removal**: Group Admins and Owners can remove (`🛡️ Remove Message (Admin)`) any member's message for everyone at any time.
- **Deterministic Status**: Automatic expiration for suspensions (`suspendedUntil`).
- **One-Time Appeals**: One appeal (20-1000 chars) per moderation action ID.
- **15-Msg Anti-Flood Guard**: Blocks spam bursts exceeding 15 messages in 10 seconds.


---

## December 2026 Security Hardening & Dual-Host Deployment Addendum
- **Firestore Rules (`firestore.rules` & `WEBSITE/firestore.rules`)**:
  - `isAdmin()` requires `request.auth.token.email_verified == true`.
  - `messages/{msgId}` enforces `createdAt == request.time` on create and removes `expiresAt` from delivery/seen update keys.
  - `calls/{convId}` restricts `allow list` to `uid() in resource.data.participants` and enforces `participants.toSet()` parity with `conversations/{convId}`.
- **Firestore Indexes (`firestore.indexes.json` & `WEBSITE/firestore.indexes.json`)**:
  - Added composite index on `calls`: `participants` (`CONTAINS`) + `status` (`ASCENDING`). Deploy via `firebase deploy --only firestore:rules,firestore:indexes`.
- **Dual-Host Deployment**:
  - **Cloudflare Pages**: Publish directory `WEBSITE` (serves site + `/functions/api/media.js` and `/functions/api/notify.js`).
  - **Netlify**: Uses `netlify.toml` (`publish = "netlify-dist"`, strips `functions/`, proxies `/api/*` to `https://silent-key.in/api/:splat`). Both `media.js` and `notify.js` allow `https://silent-key.netlify.app` in `ALLOWED_ORIGINS`.
- **Repository Hygiene**: Hardened `.gitignore` (blocks `.env`, `not_to share.env`, `.dev.vars`, `netlify-dist/`, keystores, PEMs, Admin SDK JSON) and added `.env.example`.


---

## Service Worker `308` / `ERR_FAILED` Fix (`sw.js v14.11.21` — Dec 14, 2026)
- **Root Cause**: `sw.js:126` intercepted SPA routes with `fetch('/app.html')`, hitting Cloudflare Pages Pretty URL `308 -> /app` and returning a `redirected: true` `Response` that Chromium/Brave rejects with `ERR_FAILED`.
- **Fix Applied**:
  - `sw.js` & `WEBSITE/sw.js`: Bumped `CACHE_NAME` to `silent-key-v14.11.21`, bypassed all SPA routes so Cloudflare/Netlify serve them natively, and added `cleanNavigationResponse(res)` for public HTML navigations & `/404.html`.
  - `WEBSITE/_headers` & `WEBSITE/netlify.toml`: Added `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` on `/sw.js`.
  - `_redirects` & `WEBSITE/_redirects`: Added extensionless `200` rewrites for `/login/*`, `/setup/*`, `/success/*`, `/settings/*`, `/avatar/*`, `/admin/*` alongside `/chat/*` and `/conversation/*`.
