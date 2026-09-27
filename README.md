# SILENT-KEY
Private & Temporary Messaging Application centered around anonymous SK-IDs instead of exposing personal phone numbers.

## Version
**v5.10.14** (Updated September 2026)

## Features
- **Identity via SK-ID**: Users register and connect using unique SK-IDs (e.g., `ADM999` for Owner/Admin).
- **Temporary Messaging**: 7-day automated lifecycle with defensive UI rendering and expired message cleanup.
- **Admin Moderation & Advertising**: Integrated Admin Panel with campaign management and non-intrusive 15-minute spotlight ads.
- **Support & Advertising Portal**: Clean contact form with Netlify form integration and dedicated sponsorship portal (`advertise.html`).
- **Production Web Application**: Optimized static web architecture ready for Netlify deployment.

## Repository Structure
- `WEBSITE/`: Core web application root:
  - 24 HTML pages (including `contact.html`, `advertise.html`, `contact-success.html`, `app.html`, legal and help guides)
  - `app/`: React SPA frontend (pages, components, utilities, and styles)
  - `assets/`: Brand graphics, product images, TwinCraft creatives, and scripts
  - `_redirects` & `_headers`: Production routing and HTTP security configurations
  - `firestore.rules`: Cloud Firestore security rules
- `APK/`: Android packaging notes and historical references.
- `Silent_Key_Versions_Bugs_Fixes.pptx`: Comprehensive 29-slide presentation covering project history (v1.0 to v5.10.14).
- `Silent_Key_Complete_Project_Summary.pdf` & `.txt`: Complete technical specification and architectural documentation.
- `Silent_Key_Website_Audit_Report.md`: Detailed security, routing, and code quality audit report.
- `CHECKSUMS.sha256` & `CHECKSUMS.md5`: Cryptographic file integrity verification manifests.
