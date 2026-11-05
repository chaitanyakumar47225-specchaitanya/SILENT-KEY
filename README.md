# Silent Key (v14.11.20)

Silent Key is a privacy-first, zero-phone-number web messaging and peer-to-peer calling platform built on client-side end-to-end encryption (ECDH P-256 + AES-256-GCM), deterministic SK-ID handles (`SK-XXX000`), and strict client/edge data hygiene.

**Production URL:** https://silent-key.in  
**Firebase Project:** `silent-key-a92a9`  
**Active Release:** `v14.11.20`  

---

## Key Features

1. **Unobstructed Video Calling (1080p HD)**: Full-screen WebRTC video calls with sleek floating top pill, corner PiP local camera preview, 2.5 Mbps HD bitrate (`maintain-resolution`), camera toggle, front/rear camera flip (`🔄 Flip`), and screen sharing (`🖥️ Share`).
2. **HD 48 kHz Voice Calling**: Studio Opus audio with Forward Error Correction (`useinbandfec=1`), loud 0.60 gain continuous telephone ringtone, and active speaking visualizer pulse.
3. **Global Incoming Call Listener**: Incoming calls are detected globally whether the user is on the chat list, in settings, or has the tab in the background.
4. **Interactive Voice Note Waveforms**: 32-bar Web Audio analyser visualizer during recording and playback with click-to-seek scrubbing and `1× / 1.5× / 2×` playback speed toggles.
5. **Background Web Push Notifications**: Service Worker (`sw.js`) push and notificationclick listeners with call actions (`🟢 Answer` & `🔴 Decline`) and vibration.
6. **Notification Prompting Banner**: Never on by default; frequently prompts users to turn on notifications with a 45-minute reminder cooldown.
7. **In-Chat Call History Logs (📞CALL1:)**: E2EE chat cards recording caller identity, duration (e.g. `02m 15s`), call arrival time, and end time.
8. **Permanent Text Messages & 25 MB Media Cap**: Text messages, voice notes, polls, and locations never expire; only photos and videos expire in FIFO order when a chat exceeds the 25 MB per-chat media limit.
9. **Platform & Group Moderation**: Group Admin message removal (`🛡️ Remove Message (Admin)`), permanent blocks, timed suspensions with auto-lift, one-time appeals, and a 15-msg/10s flood guard.
10. **Security-Hardened Edge Media API**: Cloudflare Pages `/api/media` verifies RS256 Firebase ID tokens, inspects binary magic bytes, enforces UUID keys, per-UID rate limits, and origin-restricted CORS.
