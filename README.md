# SILENT-KEY
Private & Temporary Messaging Application centered around anonymous SK-IDs instead of exposing personal phone numbers.

## Version
**v6.0.2** (Built October 2026 — Performance & Core Hotfix Release)

## Core Capabilities
- **Identity via SK-ID**: Users register and connect using unique SK-IDs (e.g., `SK-ADM999` for Owner/Admin).
- **Instant Chat Sync & Fast-Path Rendering**: Real-time Firestore metadata and messages stream via `onSnapshot` with local IndexedDB cache support.
- **Disappearing Messages (Seen-Based Retention)**: Retention countdown strictly begins when the recipient opens/sees the message (`seenAt`), never at send time.
- **Dynamic 7-Theme Engine & Studio**: Customizable themes (Midnight, Emerald, Cyberpunk, Rose, Ocean, Obsidian, Amethyst) and custom chat wallpapers.
- **Wikipedia Theme & Wallpaper Studio**: Visual theme generation from encyclopedic topics with built-in fallback resilience for privacy-focused browsers.
- **Admin Moderation & Advertising Control**: Integrated Admin Panel with campaign toggles, applicant inquiry management, and strict ad-blocking honor on avatar uploads.
- **PWA & Production Offline Architecture**: Localhost script bypass for instant dev server speeds and offline service worker asset caching.

## Key Documentation Files
- **`CURRENT_STATE.md`**: Complete architectural handoff document detailing system design, resolved bugs, failed attempts, and verification guidelines for future engineers or AI agents.
- **`CHANGELOG.md`**: Chronological release history, detailing all breaking changes, fixes, and features.
- **`FIXES_APPLIED.md`**: Detailed technical log of confirmed bug fixes and security audits.
- **`TEST_REPORT.md`**: Red-team QA test report and verification matrix.
- **`REGRESSION_TESTS.md`**: Automated test inventory covering validation engines.
- **`CHECKSUMS.sha256` & `CHECKSUMS.md5`**: Cryptographic file integrity manifests.

## Repository Structure
- `WEBSITE/`: Core web application root:
  - 24 HTML pages (including `contact.html`, `advertise.html`, `contact-success.html`, `app.html`, legal and help guides)
  - `app/`: React SPA frontend (pages, components, utilities, and styles)
  - `assets/`: Brand graphics, product images, TwinCraft creatives, and scripts
  - `_redirects` & `_headers`: Production routing and HTTP security configurations
  - `firestore.rules`: Cloud Firestore security rules
- `APK/`: Android packaging notes and historical references.
- `Silent_Key_Versions_Bugs_Fixes.pptx`: Comprehensive 29-slide presentation covering project history.
- `Silent_Key_Complete_Project_Summary.pdf` & `.txt`: Complete technical specification and architectural documentation.
