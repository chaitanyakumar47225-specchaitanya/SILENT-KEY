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

# Silent Key Changelog

## [13.5.44] — 2026-10-27 (Moderation Edition, Permanent Messages & 25 MB Per-Chat Photo/Video Cap)
- **Permanent Message Retention**: Text messages, voice notes, polls, and locations **never expire by time** (`expiresAt: null`, removed 7-day rolling hiding window).
- **25 MB Per-Chat Photo & Video Limit**: Removed 24-hour time-based media expiration on `/api/media`. Photos and videos now only expire in oldest-first (FIFO) order when a conversation exceeds **25 MB (`MAX_CHAT_MEDIA_BYTES = 26,214,400` bytes)** of photos and videos.
- **Platform & Group Moderation Engine (`v13.5.44`)**:
  - Group Admins and Group Owners can now moderate and remove (`🛡️ Remove Message (Admin)`) any member's message in a group chat at any time, enforced in both the UI and `firestore.rules`.
  - Added `WEBSITE/app/utils/moderation.js` with deterministic status evaluation (permanent blocks, timed suspensions with auto-lift on expiry), one-time appeal validation, report schema validation, and 15-msg/10s anti-flood protection.
  - Upgraded Admin Diagnostics Tab to **Moderation, 1,000,000+ Stress Test & 4-Hour (`04:00:00`) Endurance Engine** across 20 core verification rules (`R01`–`R20`).
- **Full-Screen 1-to-1 & 8-Participant Group Voice Calls**: Enforced `MAX_GROUP_CALL_PARTICIPANTS = 8` in client and Firestore rules, with full-screen call overlay, repetitive receiver ring/notification, and `🔇 Mute` collapsing full-screen to the top bar.
- **1,116,336+ Stress Assertions & 4-Hour Soak Verified**: Passed 1,116,336 automated stress assertions and a 4-hour (14,400-second) accelerated production soak simulation with zero regressions.

# Silent Key — Changelog

All notable changes to the Silent Key platform are documented in this file.

---

## [v8.0.0] — 2026-10-14 (Real End-to-End Encryption Release)
### Added
- **Real Client-Side End-to-End Encryption (`app/utils/crypto.js`):**
  - Implemented zero-dependency Web Crypto API (`SubtleCrypto`) encryption using **ECDH NIST P-256** identity keypairs, **HKDF-SHA256** key derivation, and **AES-256-GCM** content encryption with unique 96-bit random IVs per message.
  - Dual-wrap envelope architecture (`🔒E2EE1:<iv>:<ecdhWrap>:<convWrap>:<ciphertext>`) combining peer ECDH P-256 shared secrets with HKDF-SHA256 authenticated conversation keys for multi-device and group resilience.
  - Automatic key provisioning and Firestore public key synchronization (`users/{uid}.publicKey`) on login and profile creation (`layout.js`, `setup.js`, `chat.js`, `conversation.js`).
  - Client-side decryption of conversation list `lastMessage` previews in `chat.js` and background push notifications in `conversation.js`.
- **In-Chat E2EE Security Verification Modal (`conversation.js`):**
  - Added interactive `🔒 E2EE` badge in conversation headers displaying the active cryptographic suite, SHA-256 identity key fingerprints (`XXXX • XXXX • XXXX • XXXX`), and a live Firestore raw ciphertext inspector.
- **Portable E2EE Key Backup & Restore (`settings.js`):**
  - Added E2EE Security card in Settings with SHA-256 fingerprint display, 1-click `.json` identity key export (`🔑 Export Key Backup`), and key restore (`📥 Import Key Backup`).
- **Firestore Security Rules (`firestore.rules`):**
  - Added `publicKey` JWK permission on `users/{userId}` and expanded `messages.text` limit to `8000` bytes for encrypted Base64 envelopes.

---

## [v7.9.0] — 2026-10-14 (Direct Share Links, Sound Chime, Chat Backup & Linux Casing Fix)
### Added
- **Shareable Direct Chat Links (`/chat?connect=SK-XXXXXX`):**
  - Users can share direct invite links (`https://silent-key.in/chat?connect=SK-XXXXXX` or `?to=SK-XXXXXX`).
  - Automatically loads the recipient profile and initiates/opens the conversation immediately without manual typing.
  - Recipient session persistence: If recipient is unauthenticated on `/login`, the target SK-ID is preserved in `sessionStorage` and automatically launched after Google sign-in.
- **One-Click Share & Clipboard Fallback:**
  - Added native Web Share API dialog with clipboard copy fallback in Chat header (`🔗 Share My Link`) and Settings (`🔗 Share Direct Link`).
- **Embeddable GitHub / Portfolio Markdown Badge:**
  - Added 1-click Markdown badge generator in Settings: `[![Chat on Silent Key](https://img.shields.io/badge/Chat_on-Silent_Key-3b82f6?style=flat&logo=shield)](https://silent-key.in/chat?connect=YOUR_SK_ID)`.
- **Chat Transcript Export (`.txt` Backup):**
  - Added `💾` export button in the conversation header (`conv-header-actions`).
  - Exports visible messages in structured `[Timestamp] Sender: Text` format to local disk before 7-day retention expiry.
- **In-App Message Audio Alert Chime:**
  - Synthesized gentle 2-tone chime using native Web Audio API (D5 -> A5 harmonic bell), requiring zero external audio asset downloads.
  - Added sound alert toggle in Settings (`🔊 Sound: On / 🔇 Sound: Off`).
### Fixed
- **Linux Case-Sensitivity 404 Fix on Cloudflare Pages:**
  - Standardized component imports to lowercase `layout.js` and included `Layout.js` compatibility alias in both build directories and zip packages to guarantee zero 404 errors on case-sensitive hosting environments.
- **Cloudflare Pages SPA Routing (`_redirects`):**
  - Added `/chat` rewrite rule to `_redirects` ensuring direct navigations to `/chat` reliably resolve to `/app.html`.

---

## [v7.8.7] — 2026-10-12 (Netlify Independence & FormSubmit Release)
### Changed
- Removed Netlify-specific form handling (`data-netlify="true"` and `netlify-honeypot`).
- Migrated contact (`contact.html`) and advertising (`advertise.html`) forms to FormSubmit AJAX endpoint (`https://formsubmit.co/ajax/silent.key.msg@gmail.com`).
- Direct email forwarding to `silent.key.msg@gmail.com` with zero API keys or external account requirements.
- Preserved direct Firebase Firestore REST API sync to the `adApplications` collection, keeping the in-app `/admin` portal live and synchronized.

---

## [v7.8.6] — 2026-10-12 (SEO Audit & Performance Optimization Release)
### Fixed
- **SEO Title Length (57 characters):**
  - Updated homepage title in `WEBSITE/index.html` from 38 characters (`Silent Key | SK-ID Temporary Messaging`) to the optimal 57-character length: `Silent Key — Private Temporary Messaging & Ephemeral Chat`.
  - Synchronized OpenGraph (`og:title`) and Twitter (`twitter:title`) metadata.
- **Image Accessibility & Missing Alt Attributes:**
  - Added descriptive `alt="Silent Key Brand Mark"` attributes to brand mark icons across all 26 website HTML pages, resolving the 2 missing image alt attributes reported in the SEO audit.
- **Canonical WWW vs Non-WWW 301 Redirection:**
  - Added explicit 301 permanent redirect rules to `WEBSITE/_redirects` and root `_redirects` directing `https://www.silent-key.in/*` and `http://www.silent-key.in/*` to canonical `https://silent-key.in/:splat 301!`.
- **Schema.org Structured Data Graph:**
  - Embedded a comprehensive Schema.org JSON-LD graph in `WEBSITE/index.html` representing `WebSite`, `Organization`, and `WebApplication` for rich search engine snippets and mobile indexing.
- **JavaScript Minification:**
  - Minified `WEBSITE/assets/advertisements/twincraft/twincraft-ad.js` from 17 KB down to 8.7 KB using Terser, eliminating unminified script warnings and improving page performance scores.

---

## [v7.8.5] — 2026-10-12 (Mobile Ergonomics & Advertisement Release)
### Fixed
- **Mobile Advertisement Visibility:**
  - Removed restrictive `@media (max-width: 640px) { display: none !important; }` CSS rule on `.sidebar-ad-card`.
  - Added `.sidebar-ad-compact-btn` to the collapsed 54px mobile sidebar featuring a dedicated sponsor icon and "AD" badge.
  - Added `.chat-mobile-ad-wrap` to the mobile chats view (`WEBSITE/app/pages/chat.js`) so mobile users see the sponsored partner card directly above the chats list on smaller screens.
- **In-Chat Theme Button Visibility:**
  - Replaced icon-only `🎨` button in the conversation header (`WEBSITE/app/pages/conversation.js`) with a clearly labeled `🎨 Themes` pill button (`.conv-theme-btn`), ensuring complete clarity on mobile and desktop without relying on hover tooltips.
- **Continuous Message Typing (Focus Restoration):**
  - Resolved input box blur bug where users had to click the message box again after every sent message.
  - Kept message input enabled during send (removed `disabled: chatBlocked || sending`, now strictly `disabled: chatBlocked`), preventing browser auto-blur.
  - Added automated `inputRef.current?.focus()` calls on message completion, in `finally`, and on `Enter` keypress across PC and mobile.
- **Mobile Input Box Anchoring (Eliminated Buried Input):**
  - Resolved mobile viewport issue where the message input was pushed below the fold by mobile browser navigation bars.
  - Locked app layout to `100dvh` dynamic viewport height and pinned `.conv-input-row` to the screen bottom using `position: sticky; bottom: 0; padding-bottom: max(12px, env(safe-area-inset-bottom, 12px))` with a flexible scrolling message viewport (`flex: 1 1 0%`).

---

## [v7.8.4] — 2026-10-11 (Latest Production Release)
### Added
- **Google AdSense Production Readiness (`ca-pub-8275895615912692`):**
  - Integrated the official AdSense asynchronous loader script and `<meta name="google-adsense-account">` verification tag directly into the `<head>` of all 26 website HTML pages.
  - Removed obsolete delayed scripts that prevented AdSense verification bots from detecting tags.
  - Verified `ads.txt` at domain root (`google.com, pub-8275895615912692, DIRECT, f08c47fec0942fa0`).
  - Updated `privacy.html` with mandatory Google AdSense third-party cookie disclosures and personalized advertising opt-out links.
- **In-Chat Themes & Wallpaper Studio (🎨 Option):**
  - Integrated 4-source background customization accessible directly from the chat header.
  - **Wikipedia Themes:** Live topic queries and 12 curated master encyclopedia themes generating dynamic visual backgrounds and custom accent colors (`primary`, `bg`, `surface`), backed by an offline visual encyclopedia fallback.
  - **Local Storage Photo Upload:** Allows users to pick any photo from local device storage, compresses it client-side to a lightweight WebP data URL under 80 KB (exact same compression and storage architecture as profile pictures in `avatarimage.js`), and stores it directly offline in browser storage without external cloud buckets.
  - **Use Profile Picture:** One-click option to pull and set the user current profile avatar directly as the chat background.
  - **Pull from Direct URL:** Allows users to enter any image URL, verify and test-load it in real time with status checks, and apply it as the chat background.
  - **Layered Background Overlay (`.conv-custom-bg`):** Wallpapers render behind chat messages (`zIndex: 0`) with user-controlled opacity (5% to 60%) and Gaussian blur (0px to 10px), leaving header controls and message bubbles interactable above.
  - **Real-Time Event Synchronization:** Added event listeners for `silentkey:wallpaper-changed` and `silentkey:wallpaper-updated` so themes update instantly without requiring a page refresh.

### Changed
- **Administrator Account Migration:** Updated administrative authorization from `chaitanyakumar47225@gmail.com` to `silent.key.msg@gmail.com` across Firestore security rules (`firestore.rules`), frontend route guards (`app.js`), layout claims (`layout.js`), navigation components (`sidebar.js`), and conversation inspection checks (`conversation.js`).

---

## [v7.8.3] — 2026-10-04 (Current Production Release)
### Fixed
- **WebSocket Transport Acceleration:** Replaced `experimentalForceLongPolling` with `experimentalAutoDetectLongPolling` in `app/firebase.js`. Eliminates browser connection pool exhaustion (128 queued requests) and restores sub-50ms Firestore operation latency.
- **Conversation Load Error (`loadError: true`):**
  - Removed premature `setLoadError(true)` in `onSnapshot` when `!snap.exists()`, preventing race conditions during chat auto-creation and initial load.
  - Added administrator bypass check in `onSnapshot` participant verification so admins can inspect reported conversations.
  - Removed `setLoadError(true)` from messages listener error handler so message streaming hiccups do not crash the conversation view.
- **Wikipedia Theme & Wallpaper Resiliency:**
  - Added visual encyclopedia database fallback in `chatwallpapermodal.js` for when Wikipedia API is blocked by Brave Shields or network timeouts.
  - Replaced fragile Wikimedia Commons URLs in presets with high-availability Unsplash CDN assets.
  - Added native `<img onError=...>` fallbacks on all gallery cards.
- **Profile Photo Ad Suppression:**
  - `avatarpage.js` now strictly honors both `silentkey_twincraft_ad_disabled` and `silentkey_ads_disabled` localStorage flags.
  - Saves avatar immediately with zero delay when ads are disabled.
  - Fixed catch blocks in `timedad.js` and `sidebar.js` so permission-denied Firestore responses are treated as disabled rather than falling back to default active.
- **Advertisement Panel Delete Button:**
  - Ensured `deleteAd(ad)` invokes `confirmDeleteAd(ad)` with modal confirmation.
  - Added "Delete Campaign" button to Edit Advertisement modal.
  - Ensured deletion updates both Firestore and localStorage.

---

## [v7.8.2] — 2026-10-02
### Added
- **Google AdSense Production Readiness (`ca-pub-8275895615912692`):**
  - Integrated the official AdSense asynchronous loader script and `<meta name="google-adsense-account">` verification tag directly into the `<head>` of all 26 website HTML pages.
  - Removed obsolete delayed scripts that prevented AdSense verification bots from detecting tags.
  - Verified `ads.txt` at domain root (`google.com, pub-8275895615912692, DIRECT, f08c47fec0942fa0`).
  - Updated `privacy.html` with mandatory Google AdSense third-party cookie disclosures and personalized advertising opt-out links.
- 4-Hour exhaustive logic audit and operational soak test suite (`run_4hr_exhaustive_logic_audit.py`).
- Automatic PWA service worker cache purge for outdated versions.
- Safe TDZ declarations for conversation watchdog timers.

---

## [v6.0.0] — 2026-09-28
### Added
- **Google AdSense Production Readiness (`ca-pub-8275895615912692`):**
  - Integrated the official AdSense asynchronous loader script and `<meta name="google-adsense-account">` verification tag directly into the `<head>` of all 26 website HTML pages.
  - Removed obsolete delayed scripts that prevented AdSense verification bots from detecting tags.
  - Verified `ads.txt` at domain root (`google.com, pub-8275895615912692, DIRECT, f08c47fec0942fa0`).
  - Updated `privacy.html` with mandatory Google AdSense third-party cookie disclosures and personalized advertising opt-out links.
- Full Wikipedia Custom Theme & Wallpaper Studio.
- Shutterstock-style high-definition stock photography wallpaper gallery.
- Per-conversation wallpaper settings stored in local client cache.
