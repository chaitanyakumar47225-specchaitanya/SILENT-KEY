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
4. **Admin Privilege Checks:** Always verify that admin operations check `RWkRVggx3tSQhnk7FNNwnuOo2lv1` and `chaitanyakumar47225@gmail.com`.
