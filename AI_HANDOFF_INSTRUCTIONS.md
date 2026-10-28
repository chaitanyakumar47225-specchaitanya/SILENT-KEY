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

# Silent Key — AI Handoff & Maintenance Guidelines

This document provides clear, definitive instructions for any subsequent AI assistant or software engineer continuing work on Silent Key.

---

## 1. Project Context Philosophy
- **NO 3D Graph Tooling:** Do NOT build or generate 3D graph visualizers, external visualization servers, or standalone desktop graph apps. Project context is maintained strictly through standard Markdown documentation (`CURRENT_STATE.md`, `ARCHITECTURE.md`, `BUGS_AND_FIXES.md`, `CHANGELOG.md`).
- **Production Truth:** The files in `WEBSITE/` are the authoritative production codebase.

---

## 2. Development & Verification Commands
- **Syntax Check All Modules:**
  ```bash
  for f in $(find WEBSITE/app -name "*.js"); do node -c "$f" || exit 1; done
  ```
- **Run Exhaustive 4-Hour Simulation & Logic Audit:**
  ```bash
  python3 run_4hr_exhaustive_logic_audit.py
  ```
- **Update Checksums:**
  ```bash
  find WEBSITE -type f -exec md5sum {} + | sort -k 2 > CHECKSUMS.md5
  find WEBSITE -type f -exec sha256sum {} + | sort -k 2 > CHECKSUMS.sha256
  ```

---

## 3. Critical Architectural Constraints
1. **Never Force Long Polling:** Always keep `experimentalAutoDetectLongPolling: true` in `WEBSITE/app/firebase.js`. Never set `experimentalForceLongPolling: true`.
2. **Never Prematurely Fail Conversation Loads:** Do not call `setLoadError(true)` in `onSnapshot` when `!snap.exists()`.
3. **Always Fallback Wikipedia Media:** Always supply `<img onError={...}>` fallbacks and maintain the local visual encyclopedia catalog for offline or privacy-hardened browsers.
4. **Admin Privilege Checks:** Always verify that admin operations check `RWkRVggx3tSQhnk7FNNwnuOo2lv1` and `silent.key.msg@gmail.com`.
