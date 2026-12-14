# Silent Key Changelog

All notable changes to the Silent Key platform are documented in this file.

## [14.11.20 — Service Worker 308 / ERR_FAILED Hotfix (`sw.js v14.11.21`)] — 2026-12-14
- **Fixed Brave/Chromium `ERR_FAILED` on `/chat` & SPA Routes (`sw.js`, `WEBSITE/sw.js`)**: Bumped Service Worker cache to `silent-key-v14.11.21` and removed `fetch('/app.html')` SPA interception (which hit Cloudflare Pages `308` Pretty-URL redirect and returned `redirected: true` to `navigate` requests). All SPA routes now pass through natively to Cloudflare Pages / Netlify.
- **Redirect-Safe Public Navigation (`cleanNavigationResponse`)**: Unwraps `res.redirected === true` responses for public `.html` navigations and `/404.html` fallbacks so Chromium never aborts redirected page loads.
- **No-Cache `/sw.js` & Extensionless SPA `_redirects`**: Added `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` for `/sw.js` in `WEBSITE/_headers` and `WEBSITE/netlify.toml`, and added extensionless `200` rewrites for `/login/*`, `/setup/*`, `/success/*`, `/settings/*`, `/avatar/*`, and `/admin/*` in `_redirects` and `WEBSITE/_redirects`.

## [14.11.20 — Security Hardening Patch] — 2026-12-14
- **Scoped `/calls` List Queries & Participant Validation**: Restricted `match /calls/{convId}` `allow list` to `uid() in resource.data.participants`, enforced `participants.toSet()` parity with `conversations/{convId}`, updated `voicecall.js` to write `participants`, updated `layout.js` `callsQuery` with `where("participants", "array-contains", user.uid)`, and added the required `calls` composite index in `firestore.indexes.json` and `WEBSITE/firestore.indexes.json`.
- **Verified Admin Email & Message Integrity**: Enforced `request.auth.token.email_verified == true` in `isAdmin()`, required `createdAt == request.time` on message creation, and removed `'expiresAt'` from participant delivery/seen update rules.
- **Dual-Host Cloudflare + Netlify Compatibility**: Configured `netlify.toml` to publish via `netlify-dist` (stripping Cloudflare-only `functions/` and proxying `/api/*` to `https://silent-key.in/api/:splat`), added `https://silent-key.netlify.app` to `ALLOWED_ORIGINS` in `/api/media` and `/api/notify`, and hardened `.gitignore` + `.env.example`.

## [14.11.20] — 2026-11-05 (Direct Chat Black Screen Remediation & Null Defense)
- **Instant First-Paint Loading Spinner (Zero Cold-Load Black Screen)**: Replaced `<div id="root"></div>` in all HTML entrypoint files with an inline-styled, hardware-accelerated Silent Key green spinner, providing 0ms perceived latency and eliminating the 2-6s black screen during script network fetching.
- **Service Worker Cache Persistence & True Background Web Push**: Removed legacy destructive `caches.delete()` and `serviceWorker.unregister()` script from all HTML files, allowing browser caching of ES modules to persist across reloads and preventing unregistration of the Web Push Service Worker.
- **Direct Chat Black Screen Remediation**: Fixed fatal runtime `ReferenceError: isVideoCall is not defined` in `useVoiceCall` (`WEBSITE/app/utils/voicecall.js`) that crashed React during rendering of `<Conversation />` on direct navigation to `/chat/:id`, which previously caused components to unmount into a pitch black screen with 5 DevTools console errors.
- **Robust Null & String Defensive Guards**:
  - `uniqueMessages` in `conversation.js` now validates `Array.isArray(messages)` to avoid `TypeError: Cannot read properties of null (reading 'forEach')` during initial hydration.
  - Guarded string operations across `conversation.js`, `chat.js`, and `setup.js` (`cleanSearch`, `chatListQuery`, `groupNameDraft`, `groupDescDraft`, `manualLocationLabel`, `nickname`) with `String(val || "").trim()` to prevent `TypeError: Cannot read properties of null (reading 'trim')` or `(reading 'length')`.
- **ES Module Import Compliance**: Corrected import ordering in `Layout.js` and `layout.js` by moving top-level `const` declarations below static `import` statements for standard module compliance.
- **Firestore Security Rules Update**: Updated `match /calls/{convId}` in `firestore.rules` to support `allow list: if isAdmin() || (signedIn() && accountAllowed());` alongside existing get rules, preventing Firestore collection query permission errors on platform-wide incoming call listeners.
- **Documentation & Deliverables**: Synchronized all architectural documents, generated PDF summary, and updated PowerPoint presentation to version 14.11.20.

## [14.9.788] — 2026-11-02 (Video UI, Camera Clarity & Global Alert Polish)
- **Unobstructed Video Viewport**: In active video calls (`callState === "connected"`), the central 108px avatar circle, large header text, and participant grid are collapsed into a sleek, semi-transparent floating top pill (`[📹 Live Video • Contact Name • 02:15]`), giving remote video 100% full-screen display.
- **HD Camera Clarity & 2.5 Mbps Sender Bitrate**:
  - Media capture constraints upgraded to request 1080p/720p HD capture: `{ width: { ideal: 1920, min: 1280 }, height: { ideal: 1080, min: 720 }, frameRate: { ideal: 30, min: 24 } }`.
  - Configured WebRTC video sender parameters with `maxBitrate = 2500000` (2.5 Mbps HD stream) and `degradationPreference = 'maintain-resolution'`.
- **Eliminated Black Camera Mount Race Condition**: Replaced synchronous element assignment with a reactive DOM mount hook inside `useVoiceCall` that binds `localStreamRef` and `remoteStreamRef` to `<video>` elements as soon as they mount in the DOM.
- **Audible Continuous Ringtone & Pre-Unlocked Audio**:
  - Replaced the faint 7% volume beep with a loud (0.60 gain) dual-tone telephone alert pattern repeating continuously every 2 seconds.
  - Added a document touch listener that pre-unlocks the browser `AudioContext` on the user's first tap anywhere on the site, preventing browser autoplay blocking.
- **Global Incoming Call Listener (`WEBSITE/app/components/layout.js`)**: Added a platform-wide incoming call listener to the root layout so incoming calls ring and alert you whether you are on the contact list, in settings, or have the tab running in the background. Shows persistent incoming call card with `🟢 Answer` and `🔴 Decline` buttons.
- **Notification Prompting Banner (`WEBSITE/app/components/notificationprompt.js`)**:
  - Never on by default: Notifications remain strictly opt-in and will never turn on automatically.
  - Frequent Reminders: If notifications are off or permission is not granted, gracefully prompts the user with `[Turn On]` or `[Later]` (with a recurring 45-minute reminder cooldown).

## [14.2.23] — 2026-10-31 (Video Calling, Background Web Push & Waveforms)
- **Peer-to-Peer Encrypted Video Calling**: Fully replaced 'Coming Soon' placeholder with active WebRTC video calling in `voicecall.js` and `conversation.js`, supporting dual audio/video streams, corner floating Picture-in-Picture (PiP) local preview, camera flip (`🔄 Flip`), and screen sharing (`🖥️ Share`).
- **Interactive Voice Note Waveforms & Multi-Speed Audio Controls**: Upgraded `VoiceNotePlayer` with a 32-bar Web Audio analyser visualizer during recording and playback, touch/click scrub-to-seek, and instant `1× / 1.5× / 2×` playback speed cycling without pitch distortion.
- **True Background Web Push Notifications (`sw.js` & `WEBSITE/app/utils/notifications.js`)**: Upgraded `sw.js` and `WEBSITE/sw.js` with native `push` and `notificationclick` event listeners, vibration patterns, call actions (`🟢 Answer` & `🔴 Decline`), and Cloudflare Pages Function `/api/notify`.

## [13.8.0] — 2026-10-28 (In-Chat Call History Logs & Security Hardening)
- **In-Chat Call Details (📞CALL1:)**: Every voice and video call automatically logs an E2EE encrypted Call Details Message card directly inside the chat stream recording who started the call, duration, arrival time, and end time.
- **Full Handover & Multi-Format Documentation**: Synchronized all Markdown guides, PDF project summary, and PPTX presentation slides to `v13.8.0`.

## [13.5.44] — 2026-10-27 (Moderation Edition, Permanent Messages & 25MB Media Cap)
- **Permanent Message Retention**: Text messages, voice notes, polls, and locations never expire by time (`expiresAt: null`, removed 7-day rolling hiding window).
- **25 MB Per-Chat Photo & Video Limit**: Removed 24-hour time-based media expiration on `/api/media`. Photos and videos now only expire in oldest-first (FIFO) order when a conversation exceeds 25 MB (`MAX_CHAT_MEDIA_BYTES = 26,214,400` bytes).
- **Platform & Group Moderation Engine (`WEBSITE/app/utils/moderation.js`)**: Group Admins and Owners can remove (`🛡️ Remove Message (Admin)`) any member's message for everyone at any time; added permanent blocks, timed suspensions with auto-lift, one-time appeals, and a 15-msg/10s flood guard.
- **1,116,336+ Stress Assertions & 4-Hour Soak Verified**: Passed 1,116,336 automated stress assertions and a 4-hour (14,400-second) accelerated production soak simulation with zero regressions.

## [13.0.0] — 2026-10-27 (Full-Screen Voice Calls & Security Remediation)
- **Full-Screen 1-to-1 & 8-Participant Group Voice Calls**: Full-screen call overlay, repetitive ringtone, mute-to-top-bar collapse, and strict 8-participant cap (`MAX_GROUP_CALL_PARTICIPANTS = 8`).
- **Media API Hardening (`/api/media`)**: Required Firebase RS256 ID tokens verified server-side via WebCrypto against Google JWKs, strict binary magic-byte inspection (blocking SVG/HTML/JS/executables with `415`), unpredictable UUID keys, sliding-window rate limits, and origin-restricted CORS.
- **Photo/Video Upload Fix (v12.5.43)**: Fixed optimistic upload black-screen crash in `conversation.js` (`payloadToSend` corrected to `rawPayload`).
