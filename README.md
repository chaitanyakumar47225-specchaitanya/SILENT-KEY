# SILENT-KEY
Private & Temporary Messaging Application centered around anonymous SK-IDs instead of exposing personal phone numbers.

## Version
**v7.8.2** (Built October 2026 — Red-Team Tested & Hardened, based on release v5.10.14)

## Core Capabilities
- **Identity via SK-ID**: Users register and connect using unique SK-IDs (e.g., `ADM999` for Owner/Admin).
- **Disappearing Messages (Seen-Based Retention)**: Retention countdown strictly begins when the recipient opens/sees the message (`seenAt`), never at send time.
- **Native WebCrypto E2EE**: Zero external crypto dependencies. Pairwise ECDH NIST P-256 + AES-GCM 256 for private chats; HKDF-SHA256 derived AES-GCM 256 for group chats. Fail-closed architecture with zero plaintext stored in Firestore.
- **Admin Moderation & Advertising**: Integrated Admin Panel with campaign management and non-intrusive 15-minute spotlight ads.
- **Customizable Chat Wallpaper Studio**: Isolated per-conversation wallpapers with curated presets, Wikipedia search, and SVG fallbacks.
- **PWA & Production Offline Architecture**: Zero 404 client-side SPA routing and cross-origin binary asset streaming.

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
- `FIXES_APPLIED.md`: Detailed changelog of confirmed bug fixes and security hardening.
- `TEST_REPORT.md`: Comprehensive red-team QA test report and 30-item verification matrix.
- `REGRESSION_TESTS.md`: Automated test inventory covering all 5 validation engines.
- `CHECKSUMS.sha256` & `CHECKSUMS.md5`: Cryptographic file integrity verification manifests.
