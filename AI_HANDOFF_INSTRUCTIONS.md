# Silent Key — AI Handoff & Maintenance Guidelines (v14.11.20)

This document provides clear, definitive instructions for any subsequent AI assistant or software engineer continuing work on Silent Key.

---

## 1. Project Context Philosophy
- **NO 3D Graph Tooling:** Do NOT build or generate 3D graph visualizers, external visualization servers, or standalone desktop graph apps. Project context is maintained strictly through standard Markdown documentation (`CURRENT_STATE.md`, `ARCHITECTURE.md`, `BUGS_AND_FIXES.md`, `CHANGELOG.md`).
- **Production Truth:** The files in `WEBSITE/` are the authoritative production codebase.
- **Current Version:** `v14.11.20` across all modules (`?v=14.11.20`), `package.json`, and documentation.

---

## 2. Development & Verification Commands
- **Syntax Check All Modules:**
  ```bash
  find WEBSITE functions -name "*.js" -exec node -c {} +.
  ```
- **Execute Native Verification Suite:**
  ```bash
  node /working_dir/c_881f780190061bda/artifacts/file_generation/ttl=63d/intermediate/test_v14_11_20_native_suite.mjs
  ```

---

## 3. Critical Architectural Constraints
1. **Never Force Long Polling:** Always keep `experimentalAutoDetectLongPolling: true` in `WEBSITE/app/firebase.js`. Never set `experimentalForceLongPolling: true`.
2. **Never Prematurely Fail Conversation Loads:** Do not call `setLoadError(true)` in `onSnapshot` when `!snap.exists()`.
3. **Admin Privilege Checks:** Always verify that admin operations check `RWkRVggx3tSQhnk7FNNwnuOo2lv1` and `silent.key.msg@gmail.com`.
4. **Notifications Never On By Default:** Notifications must always require explicit user opt-in via user interaction.
5. **Permanent Text Messages:** Text messages, voice notes, polls, and locations must never expire by time (`expiresAt: null`). Only photos and videos expire when exceeding the 25 MB per-chat media limit.
