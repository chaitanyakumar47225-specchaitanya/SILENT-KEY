# Silent Key — Changelog

All notable changes to the Silent Key platform are documented in this file.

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
- 4-Hour exhaustive logic audit and operational soak test suite (`run_4hr_exhaustive_logic_audit.py`).
- Automatic PWA service worker cache purge for outdated versions.
- Safe TDZ declarations for conversation watchdog timers.

---

## [v6.0.0] — 2026-09-28
### Added
- Full Wikipedia Custom Theme & Wallpaper Studio.
- Shutterstock-style high-definition stock photography wallpaper gallery.
- Per-conversation wallpaper settings stored in local client cache.
