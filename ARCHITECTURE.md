# Silent Key — ARCHITECTURE (v14.11.20)
**Active Build:** `v14.11.20` | **Domain:** https://silent-key.in | **Status:** Production Verified

# Silent Key — System Architecture & Technical Specifications

## 1. System Overview
Silent Key is a client-side single-page application (SPA) built with React 18 using standard JavaScript ES Modules (ESM). It integrates directly with Firebase services (Authentication, Cloud Firestore) and is deployed statically via Netlify with custom PWA service worker caching.

```
┌─────────────────────────────────────────────────────────────┐
│                       Client Browser                        │
│  ┌───────────────────────┐       ┌───────────────────────┐  │
│  │   React UI Components │ <---> │ Local State & Storage │  │
│  └───────────────────────┘       └───────────────────────┘  │
│             │                                │              │
│             ▼                                ▼              │
│  ┌───────────────────────┐       ┌───────────────────────┐  │
│  │  Crypto & Key Store   │       │ PWA Service Worker    │  │
│  │  (Web Crypto API/IDB) │       │ (sw.js - Cache/Fetch) │  │
│  └───────────────────────┘       └───────────────────────┘  │
└─────────────┬────────────────────────────────┬──────────────┘
              │ WebSockets (TLS)               │ HTTPS
              ▼                                ▼
┌───────────────────────────┐      ┌──────────────────────────┐
│     Firebase Firestore    │      │ Netlify Static Hosting   │
│ - /users                  │      │ - index.html / app.html  │
│ - /conversations          │      │ - /app/* (ESM scripts)   │
│ - /messages               │      │ - /assets/* (creatives)  │
│ - /advertisements         │      │ - _redirects             │
│ - /adApplications         │      └──────────────────────────┘
└───────────────────────────┘
```

---

## 2. Directory Structure
```
WEBSITE/
├── index.html                  # Public landing page
├── app.html                    # SPA application entry point
├── sw.js                       # PWA Service Worker
├── _redirects                  # Netlify SPA routing rules
├── netlify.toml                # Build & header security headers
├── firestore.rules             # Comprehensive Firestore Security Rules
├── firestore.indexes.json      # Firestore composite indexes
├── assets/                     # Static media & ad creatives
│   └── advertisements/
│       └── twincraft/          # TwinCraft studio banner & product assets
└── app/
    ├── main.js                 # React root hydration
    ├── app.js                  # React Router (SPA routes)
    ├── firebase.js             # Firebase SDK client initialization
    ├── components/             # Reusable UI components
    │   ├── avatar.js           # Avatar renderer with online indicator
    │   ├── chatwallpapermodal.js # Wallpaper & Wikipedia search modal
    │   ├── confirmmodal.js     # Accessible confirmation dialog
    │   ├── layout.js           # Navigation bar & presence heartbeat
    │   ├── sidebar.js          # Chat navigation list & partner ad card
    │   ├── timedad.js          # 15-minute usage timed sponsor overlay
    │   ├── toast.js            # Notification toast alerts
    │   └── wikipediathememodal.js # Wikipedia theme creator
    ├── pages/                  # Page-level route views
    │   ├── admin.js            # Admin dashboard (Users, Ads, Reports)
    │   ├── avatarpage.js       # Profile photo compressor & uploader
    │   ├── chat.js             # Conversations list & search
    │   ├── conversation.js     # Real-time chat messaging view
    │   ├── login.js            # Google Auth & Anonymous sign-in
    │   ├── settings.js         # User preferences & account settings
    │   └── setup.js            # Profile setup (SK-ID generator)
    └── utils/                  # Core helpers & business logic
        ├── avatarimage.js      # Client-side 128x128 WebP compression
        ├── crypto.js           # Web Crypto API key management
        ├── notifications.js    # Web Notifications API bridge
        ├── skid.js             # SK-ID validation and formatting
        ├── time.js             # Timestamp conversions & formatting
        └── withtimeout.js      # Promise timeout wrapper
```

---

## 3. Core Technical Decisions

### 3.1 Firebase Initialization & Transport
- **Path:** `WEBSITE/app/firebase.js`
- **Transport Strategy:** Uses `experimentalAutoDetectLongPolling: true`. This instructs the Firebase SDK to connect via WebSockets first, avoiding HTTP/1.1 connection pool limits while preserving corporate firewall fallback.

### 3.2 Ephemeral Message Retention & Seen-Based Purge
- Messages default to a 7-day retention period (`MESSAGE_RETENTION_MS`).
- Messages are query-bounded and timestamped using `serverTimestamp()`.
- Deleted messages utilize soft-tombstoning (`deletedFor: [uid]`) and unsend capabilities within Firestore security rule constraints.

### 3.3 Admin Privileges & Enforcement
- Administrator authentication is enforced both in client code (`isAdminUser`) and server-side in `firestore.rules`:
  - Primary Owner UID: `RWkRVggx3tSQhnk7FNNwnuOo2lv1`
  - Owner Email: `silent.key.msg@gmail.com`
  - Custom Claims: `request.auth.token.admin == true`
