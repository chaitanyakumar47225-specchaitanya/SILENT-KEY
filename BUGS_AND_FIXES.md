# Silent Key — BUGS AND FIXES (v14.11.20)
**Active Build:** `v14.11.20` | **Domain:** https://silent-key.in | **Status:** Production Verified

# Silent Key — Bugs Encountered and Code Fixes

This document records the exact issues identified, root cause analyses, failed attempts, and permanent code resolutions across the Silent Key codebase.

---

## Bug 1: Application Slowness and Network Latency

### Symptom
The web application felt unresponsive, took seconds to switch views, and browser developer tools showed 100+ pending HTTP channel requests.

### Root Cause
`WEBSITE/app/firebase.js` was initialized with:
```javascript
firestoreDb = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    experimentalForceLongPolling: true, // BUG
});
```
Forcing long polling caused every listener and heartbeat to open long-lived HTTP POST requests to Google servers. Because HTTP/1.1 limits concurrent connections to 6 per domain, the browser queued all subsequent network traffic.

### Permanent Fix
Changed `experimentalForceLongPolling: true` to `experimentalAutoDetectLongPolling: true` in `WEBSITE/app/firebase.js`. Firestore now uses native WebSockets.

---

## Bug 2: "Couldn't Load This Conversation" (`loadError: true`)

### Symptom
Clicking on any chat card or navigating directly to `/chat/:id` immediately rendered the error screen: *"Couldn't load this conversation. It might have been deleted, or there was a connection issue."*

### Root Cause
In `WEBSITE/app/pages/conversation.js`:
```javascript
const unsub = onSnapshot(doc(db, "conversations", id), (snap) => {
    if (!snap.exists()) {
        if (myUid) {
            setLoadError(true); // BUG: Fired immediately on local cache miss!
            setLoading(false);
        }
        return;
    }
```
`onSnapshot` evaluates the local IndexedDB cache first. For any conversation not yet cached, `snap.exists()` was false on the very first execution tick, prematurely killing the component before `load()` could fetch or create the document.

### Permanent Fix
1. Removed `setLoadError(true)` from the `!snap.exists()` branch in `onSnapshot`.
2. Added administrator bypass so admins inspecting user conversations are not rejected by the participant check.
3. Removed `setLoadError(true)` from the messages snapshot error handler.

---

## Bug 3: Wikipedia Theme & Wallpaper Images Cannot Load

### Symptom
Searching Wikipedia in `chatwallpapermodal.js` showed *"No Wikipedia images found"* or blank cards. Preset cards referencing Wikimedia Commons rendered broken image placeholders.

### Root Cause
1. Wikimedia Commons images were hotlinked directly from `upload.wikimedia.org`, which blocks cross-origin referrers and is intercepted by Brave Shields / privacy extensions.
2. In `chatwallpapermodal.js`, `searchWholeWikipedia` lacked an offline catalog fallback.

### Permanent Fix
1. In `CURATED_WALLPAPERS`, replaced Wikimedia Commons URLs with high-resolution Unsplash CDN links.
2. Added `CURATED_WIKIPEDIA_THEMES` fallback in `searchWholeWikipedia` so that searches always return visual results even when the external API is unreachable.
3. Added native `<img onError=...>` fallbacks on all gallery cards.

---

## Bug 4: Sponsored Ad Appears on Profile Photo Change When Disabled by Admin

### Symptom
When an administrator disabled advertisements in the Admin Panel, changing a profile photo in `avatarpage.js` still triggered the forced 5-second TwinCraft advertisement.

### Root Cause
1. `avatarpage.js` only checked a single localStorage key (`silentkey_twincraft_ad_disabled`) and did not check `silentkey_ads_disabled`.
2. In `timedad.js` and `sidebar.js`, Firestore `getDoc` calls resulted in `permission-denied` errors when ads were disabled (because Firestore rules require `resource.data.enabled == true`). Their `catch` blocks defaulted back to displaying the default ad.

### Permanent Fix
1. In `avatarpage.js`, updated `checkIsAdActive` to check both localStorage flags. If disabled, `commitAvatarSave` is executed immediately without rendering the ad overlay.
2. In `admin.js`, synchronized both localStorage keys upon toggle, edit, and deletion of campaigns.
3. In `timedad.js` and `sidebar.js`, updated catch blocks to treat permission-denied as disabled.

---

## Bug 5: Delete Button in Advertisement Panel Inoperative

### Symptom
Clicking the "Delete" button on an advertisement row in the Admin Panel had no effect.

### Root Cause
In `WEBSITE/app/pages/admin.js`, the JSX button was rendered as:
```javascript
_jsx("button", { onClick: () => deleteAd(ad), children: "🗑 Delete" })
```
However, the function in the component was named `confirmDeleteAd(ad)`, causing a `ReferenceError: deleteAd is not defined`.

### Permanent Fix
1. Added `const deleteAd = (ad) => confirmDeleteAd(ad);`.
2. Added a direct "Delete Campaign" button in the Edit modal.
3. Ensured that deleting an advertisement purges the document from Firestore, clears state, sets disabled flags in localStorage, and broadcasts an update event.

---

## Bug 6: Black Screen on Direct Chat Navigation (`/chat/:id`)

### Symptom
Navigating directly to a conversation URL (such as `https://silent-key.in/chat/56v1B62nEzM6FbFLfyj4x92tyrM2_RWkRVggx3tSQhnk7FNNwnuOo2lv1`) caused the browser to display a completely black/blank screen. The developer console displayed 5 errors, and all UI elements failed to mount.

### Root Cause
1. In `WEBSITE/app/utils/voicecall.js`, `useEffect` at line 250 had `[callState, isVideoCall]` in its dependency array and referenced `isVideoCall` inside the hook callback, but `isVideoCall` was never declared in the hook's local variable scope (it was only computed on line 904 in the return object: `isVideoCall: callMedium === "video"`).
2. Because `useVoiceCall` is invoked directly at top-level during the render pass of `Conversation` (`WEBSITE/app/pages/conversation.js`), evaluating `isVideoCall` threw a fatal `ReferenceError: isVideoCall is not defined`.
3. In React 18, an uncaught render error in an un-boundary-wrapped component unmounts the entire root component tree (`<div id="root"></div>` emptied). Since `body` has `#0b0e0d` background, the user experienced a pitch-black screen.
4. Additionally, `uniqueMessages` lacked `Array.isArray` validation, causing `TypeError: Cannot read properties of null (reading 'forEach')` when state was initializing, and string `.trim()` calls in `conversation.js`, `chat.js`, and `setup.js` threw `TypeError` when inputs were null.

### Permanent Fix
1. In `WEBSITE/app/utils/voicecall.js`, declared `const isVideoCall = callMedium === "video";` at the top of `useVoiceCall` immediately below `useState("voice")`.
2. In `WEBSITE/app/pages/conversation.js`, guarded `uniqueMessages` with `if (!Array.isArray(messages)) return [];` and wrapped all `.trim()` calls in `String(val || "").trim()`.
3. In `WEBSITE/app/pages/chat.js` and `setup.js`, guarded `chats.filter(...)`, `chatListQuery.trim()`, and `nickname.length` against null/undefined state.
4. In `WEBSITE/app/components/Layout.js` and `layout.js`, moved `const ADMIN_EMAILS` below static import statements for strict ES module specification compliance.
5. In `firestore.rules`, updated `match /calls/{convId}` to `allow list: if isAdmin() || (signedIn() && accountAllowed());` so collection listeners execute without permission rejection.


---

## Bug 7: Pitch-Black Screen on Page Refresh & Cold Navigation Due to Empty `#root` and Legacy Cache-Wiping Script

### Symptom
When hard-refreshing or cold-navigating to `/chat/:id` (as demonstrated in user screen recording `2026-11-05 12-17-57.mp4`), the browser screen hung completely pitch black for 2 to 6 seconds before any UI or spinner mounted. While console errors were 0 (the `isVideoCall` crash had been completely resolved), inspecting the DOM revealed that `<div id="root"></div>` was completely empty while 25+ ES module scripts downloaded over the network. On every subsequent reload, the screen hung black again.

### Root Cause
1. **Empty `#root` Initial HTML**: All HTML entrypoint files (`chat.html`, `app.html`, `login.html`, `settings.html`, `setup.html`, `avatar.html`, `admin.html`, `success.html`) contained `<div id="root"></div>` with zero initial children. Because ES modules (`main.js` and 25+ component imports) must be fetched and parsed before React can execute `createRoot().render()`, the browser displayed the empty `#0b0e0d` black `body` background during the entire network fetch phase.
2. **Destructive Cache-Purge & Service Worker Unregistration Script**: All 9 HTML files contained a legacy migration snippet at the bottom:
```html
<script>
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(function(regs) {
    for (var i = 0; i < regs.length; i++) { regs[i].unregister(); }
  }).catch(function(){});
  if (window.caches) {
    caches.keys().then(function(keys) {
      for (var j = 0; j < keys.length; j++) { caches.delete(keys[j]); }
    }).catch(function(){});
  }
}
</script>
```
On every single page load, this script unregistered all Service Workers (breaking background Web Push for calls and messages) and wiped the entire browser Cache Storage (`caches.delete`). This forced every page reload to download all 25+ modules from the network without cache benefits, prolonging the black screen duration on every visit.

### Permanent Fix
1. **Instant First-Paint Loading Spinner**: Replaced `<div id="root"></div>` in all HTML entrypoint files with an inline-styled, hardware-accelerated Silent Key green spinner:
```html
<div id="root">
  <div class="loading-center loading-full" style="display:flex;align-items:center;justify-content:center;height:100vh;width:100vw;background:#0b0e0d;">
    <div class="spinner" style="width:36px;height:36px;border-radius:50%;border:3px solid rgba(52,211,153,0.2);border-top-color:#10b981;animation:sk-spin 0.8s linear infinite;"></div>
  </div>
</div>
<style>@keyframes sk-spin{to{transform:rotate(360deg)}}</style>
```
This guarantees 0ms visual feedback on first paint: users instantly see the branded green loading spinner while scripts download, completely eliminating the black screen. When React finishes mounting, `createRoot().render()` smoothly replaces `#root` with the React tree.
2. **Purged Destructive Script & Registered Production Service Worker**: Removed the `caches.delete()` and `serviceWorker.unregister()` block from all 9 HTML files (`admin.html`, `app.html`, `avatar.html`, `chat.html`, `index.html`, `login.html`, `settings.html`, `setup.html`, `success.html`). Replaced it with clean asynchronous registration of `/sw.js` on `window.onload`. This preserves HTTP module caching and keeps the Web Push Service Worker active for incoming call and message notifications.


---

## Bug 8: Cross-User Call Metadata Disclosure, Unverified Admin Email, Message Timestamp Spoofing & `expiresAt` Tampering (Dec 2026 Security Hardening)

### Symptom
A security audit of `firestore.rules` and real-time call listeners identified four authorization and integrity gaps:
1. `match /calls/{convId}` allowed `allow list: if isAdmin() || (signedIn() && accountAllowed());`, permitting any authenticated user to query active call documents across unrelated conversations (exposing caller names, conversation IDs, WebRTC SDP offers/answers, and ICE candidates).
2. `isAdmin()` checked `request.auth.token.email` without requiring `request.auth.token.email_verified == true`.
3. `match /messages/{msgId}` on `create` did not enforce `request.resource.data.createdAt == request.time`, allowing client-side timestamp backdating/future-dating.
4. `match /messages/{msgId}` delivery/seen receipt updates included `'expiresAt'` in `affectedKeys().hasOnly(...)`, permitting a recipient to alter a message's expiration during receipt updates.

### Permanent Fix
1. **Scoped Call Queries & Participant Validation (`firestore.rules`, `layout.js`, `voicecall.js`, `firestore.indexes.json`):**
   - Restricted `/calls/{convId}` `allow list` to `uid() in resource.data.participants`.
   - Enforced `request.resource.data.participants.toSet() == get(conversationPath(convId)).data.participants.toSet()` on call create/update and added `'participants'` to `keys().hasOnly([...])`.
   - Updated `startVoiceCall()` in `WEBSITE/app/utils/voicecall.js` to fetch `conversations/{conversationId}` and write `participants: callParticipants`.
   - Updated `callsQuery` in `WEBSITE/app/components/layout.js` to filter with `where("participants", "array-contains", user.uid)` and `where("status", "==", "ringing")`.
   - Added the composite index `(participants CONTAINS, status ASCENDING)` on `calls` in both `firestore.indexes.json` and `WEBSITE/firestore.indexes.json`.
2. **Verified Admin Email Enforcement**: Updated `isAdmin()` in `firestore.rules` to require `request.auth.token.email_verified == true` for admin email checks.
3. **Server-Time Message Creation**: Added `request.resource.data.createdAt == request.time` on `messages/{msgId}` create.
4. **Locked Delivery Receipt Updates**: Removed `'expiresAt'` from the participant delivery/seen update allowlist on `messages/{msgId}`.
5. **Dual-Host Netlify & Cloudflare Parity + Secret Hygiene**: Configured `netlify.toml` to publish `netlify-dist` (keeping Cloudflare's `WEBSITE` untouched), added `https://silent-key.netlify.app` to `ALLOWED_ORIGINS` in `/api/media` and `/api/notify`, and hardened `.gitignore` to block `.env`, `not_to share.env`, `.dev.vars`, keystores, PEM keys, and Firebase Admin SDK JSON files.


---

## Bug 9: `ERR_FAILED` on `/chat` & SPA Routes Due to Service Worker `308` Pretty-URL Redirect (`sw.js:126`)

### Symptom
Navigating directly to `https://silent-key.in/chat` (or any SPA route) in Brave/Chromium failed with **"This site can't be reached — `ERR_FAILED`"**. DevTools Network showed:
- `chat` (`document`) → `(failed)` / `(canceled)`
- `app.html` (`fetch`, Initiator `sw.js:126`) → **`308 Permanent Redirect`** → `app` (`200`)

### Root Cause
1. `WEBSITE/sw.js` intercepted all SPA client routes (`/chat`, `/conversation`, `/admin`, `/settings`, `/setup`, `/success`, `/avatar`) with `event.respondWith(fetch('/app.html'))`.
2. Cloudflare Pages Pretty URLs permanently redirects `/app.html` → `/app` with HTTP **`308`**.
3. `fetch('/app.html')` followed the `308` and produced a `Response` with `res.redirected === true`. Chromium/Brave strictly rejects any `redirected: true` `Response` passed to `event.respondWith()` for a `navigate` request (`redirect: 'manual'`), aborting navigation with `ERR_FAILED`.
4. `WEBSITE/_headers` did not set `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` on `/sw.js`, allowing browsers/edges to hold onto stale Service Worker scripts.

### Permanent Fix
1. **Bypass SPA Routes in `WEBSITE/sw.js` & `sw.js` (Cache bumped to `silent-key-v14.11.21`)**: Removed the `fetch('/app.html')` SPA interception completely. All SPA routes (`/chat`, `/conversation`, `/login`, `/setup`, `/success`, `/settings`, `/avatar`, `/admin`, `/app`, `/app.html`, `/app/*`, `/assets/*`, `/api/*`, `/sw.js`) now return immediately from the `fetch` listener so Cloudflare Pages (`_redirects` + Pretty URLs) and Netlify (`netlify.toml`) serve them natively with HTTP 200.
2. **Redirect-Safe Public HTML Helper (`cleanNavigationResponse`)**: Added `cleanNavigationResponse(res)` in `sw.js` to reconstruct any `res.redirected === true` response into a clean non-redirected `Response` for public `.html` navigations and `/404.html` fallbacks.
3. **Zero-Cache `/sw.js` Header (`WEBSITE/_headers` & `WEBSITE/netlify.toml`)**: Added `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` for `/sw.js` so browsers immediately pick up Service Worker updates.
4. **Extensionless SPA Rewrites (`_redirects` & `WEBSITE/_redirects`)**: Added extensionless `200` rewrites for `/login/*`, `/setup/*`, `/success/*`, `/settings/*`, `/avatar/*`, and `/admin/*` alongside `/chat/*` and `/conversation/*` to prevent `308` redirects on nested SPA paths.
