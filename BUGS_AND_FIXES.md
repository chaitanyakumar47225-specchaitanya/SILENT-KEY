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

# Silent Key — Bugs Encountered and Code Fixes

This document records the exact issues identified, root cause analyses, failed attempts, and permanent code resolutions across the Silent Key codebase.

---

## Bug 1: Application Slowness and Network Latency

### Symptom
The web application felt unresponsive, took seconds to switch views, and browser developer tools showed 100+ pending HTTP channel requests.

### Root Cause
`WEBSITE/app/firebase.js` was initialized with:
```javascript
firestoreDb = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    experimentalForceLongPolling: true, // BUG
});
```
Forcing long polling caused every listener and heartbeat to open long-lived HTTP POST requests to Google servers. Because HTTP/1.1 limits concurrent connections to 6 per domain, the browser queued all subsequent network traffic.

### Permanent Fix
Changed `experimentalForceLongPolling: true` to `experimentalAutoDetectLongPolling: true` in `WEBSITE/app/firebase.js`. Firestore now uses native WebSockets.

---

## Bug 2: "Couldn't Load This Conversation" (`loadError: true`)

### Symptom
Clicking on any chat card or navigating directly to `/chat/:id` immediately rendered the error screen: *"Couldn't load this conversation. It might have been deleted, or there was a connection issue."*

### Root Cause
In `WEBSITE/app/pages/conversation.js`:
```javascript
const unsub = onSnapshot(doc(db, "conversations", id), (snap) => {
    if (!snap.exists()) {
        if (myUid) {
            setLoadError(true); // BUG: Fired immediately on local cache miss!
            setLoading(false);
        }
        return;
    }
```
`onSnapshot` evaluates the local IndexedDB cache first. For any conversation not yet cached, `snap.exists()` was false on the very first execution tick, prematurely killing the component before `load()` could fetch or create the document.

### Permanent Fix
1. Removed `setLoadError(true)` from the `!snap.exists()` branch in `onSnapshot`.
2. Added administrator bypass so admins inspecting user conversations are not rejected by the participant check.
3. Removed `setLoadError(true)` from the messages snapshot error handler.

---

## Bug 3: Wikipedia Theme & Wallpaper Images Cannot Load

### Symptom
Searching Wikipedia in `chatwallpapermodal.js` showed *"No Wikipedia images found"* or blank cards. Preset cards referencing Wikimedia Commons rendered broken image placeholders.

### Root Cause
1. Wikimedia Commons images were hotlinked directly from `upload.wikimedia.org`, which blocks cross-origin referrers and is intercepted by Brave Shields / privacy extensions.
2. In `chatwallpapermodal.js`, `searchWholeWikipedia` lacked an offline catalog fallback.

### Permanent Fix
1. In `CURATED_WALLPAPERS`, replaced Wikimedia Commons URLs with high-resolution Unsplash CDN links.
2. Added `CURATED_WIKIPEDIA_THEMES` fallback in `searchWholeWikipedia` so that searches always return visual results even when the external API is unreachable.
3. Added native `<img onError=...>` fallbacks on all gallery cards.

---

## Bug 4: Sponsored Ad Appears on Profile Photo Change When Disabled by Admin

### Symptom
When an administrator disabled advertisements in the Admin Panel, changing a profile photo in `avatarpage.js` still triggered the forced 5-second TwinCraft advertisement.

### Root Cause
1. `avatarpage.js` only checked a single localStorage key (`silentkey_twincraft_ad_disabled`) and did not check `silentkey_ads_disabled`.
2. In `timedad.js` and `sidebar.js`, Firestore `getDoc` calls resulted in `permission-denied` errors when ads were disabled (because Firestore rules require `resource.data.enabled == true`). Their `catch` blocks defaulted back to displaying the default ad.

### Permanent Fix
1. In `avatarpage.js`, updated `checkIsAdActive` to check both localStorage flags. If disabled, `commitAvatarSave` is executed immediately without rendering the ad overlay.
2. In `admin.js`, synchronized both localStorage keys upon toggle, edit, and deletion of campaigns.
3. In `timedad.js` and `sidebar.js`, updated catch blocks to treat permission-denied as disabled.

---

## Bug 5: Delete Button in Advertisement Panel Inoperative

### Symptom
Clicking the "Delete" button on an advertisement row in the Admin Panel had no effect.

### Root Cause
In `WEBSITE/app/pages/admin.js`, the JSX button was rendered as:
```javascript
_jsx("button", { onClick: () => deleteAd(ad), children: "🗑 Delete" })
```
However, the function in the component was named `confirmDeleteAd(ad)`, causing a `ReferenceError: deleteAd is not defined`.

### Permanent Fix
1. Added `const deleteAd = (ad) => confirmDeleteAd(ad);`.
2. Added a direct "Delete Campaign" button in the Edit modal.
3. Ensured that deleting an advertisement purges the document from Firestore, clears state, sets disabled flags in localStorage, and broadcasts an update event.
