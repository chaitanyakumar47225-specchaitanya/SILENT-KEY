# Silent Key — Changelog

All notable changes to the Silent Key platform are documented in this file.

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
