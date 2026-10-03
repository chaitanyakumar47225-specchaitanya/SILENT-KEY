# SILENT KEY — FIXES APPLIED LOG
**Project**: Silent Key (End-to-End Encrypted Web/PWA Messenger)  
**Release**: v7.8.2  
**Audit Date**: October 2, 2026  
**Auditor**: Red-Team QA & App Security Engineering  

---

## 1. Disappearing Messages Lifecycle & Seen-Based Expiration
* **Issue**: In prior revisions, message expiration was computed statically at send time as `createdAt + retentionMs`. If a recipient was offline, in another conversation, or delayed in viewing, messages expired and disappeared prematurely before ever being seen.
* **Root Cause**: `app/pages/conversation.js:535`, `app/utils/retention.js:14`, and `firestore.rules:73`.
* **Fix Applied**:
  1. Updated message creation schema in `conversation.js` so `seenAt: null`, `readAt: null`, `expiresAt: null`, and `retentionMs: effectiveRetention`.
  2. Modified recipient read detection so when a recipient mounts the conversation, unseen messages receive `seenAt: serverTimestamp()`, `readAt: serverTimestamp()`, and `expiresAt: Timestamp.fromMillis(Date.now() + duration)`.
  3. Added `isExpiredMessage()` in `conversation.js` and `retention.js`: returns `false` if `!message.seenAt && !message.readAt`.
  4. Added a real-time 1-second interval (`currentTime`) re-rendering the chat so messages vanish the exact second their timer expires.
  5. Updated `admin.js` cleanup batch to ensure unseen messages are not pruned from the server.
* **Files Changed**: `WEBSITE/app/pages/conversation.js`, `WEBSITE/app/utils/retention.js`, `WEBSITE/app/pages/admin.js`, `WEBSITE/firestore.rules`.

---

## 2. Server-Side Security Rule Update Permissions for `seenAt`
* **Issue**: Updating `seenAt` / `readAt` on incoming messages failed with `PERMISSION_DENIED` under strict Firestore security rules because recipient updates were not allowed on message documents.
* **Root Cause**: `firestore.rules` lacked an update clause for non-senders.
* **Fix Applied**:
  1. Added a dedicated rule block allowing recipients (who are conversation participants) to update only `['seenAt', 'readAt', 'expiresAt']`.
  2. Enforced that `seenAt` can only be set once (must be null prior to update).
  3. Enforced that `text`, `ciphertext`, `iv`, `senderId`, and `conversationId` cannot be modified by the recipient.
* **Files Changed**: `WEBSITE/firestore.rules`.

---

## 3. End-to-End Encryption (E2EE) Zero-Plaintext & Fail-Closed Guard
* **Issue**:
  - Group messages did not use E2EE; they stored plaintext message bodies directly in Firestore (`messageDoc.text = outgoingText`).
  - Conversation `lastMessage` preview had potential fallback to `outgoingText`.
* **Root Cause**: `app/pages/conversation.js:548, 616, 800`.
* **Fix Applied**:
  1. Implemented HKDF-SHA256 derived 256-bit AES-GCM group keying in `app/utils/crypto.js` (`getGroupAesKey`, `encryptGroupMessage`, `decryptGroupMessage`).
  2. Added fail-closed encryption guards in `conversation.js`: if encryption fails or public keys are unavailable, send/edit halts immediately with a user-facing toast error. No plaintext fallback is permitted.
  3. Set `messageDoc.text` to `[Encrypted Message]` or `[Encrypted Group Message]` and `lastMessage` preview to encrypted placeholders. Plaintext is never stored in Firestore.
  4. Integrated group message decryption into the real-time listener cache.
* **Files Changed**: `WEBSITE/app/pages/conversation.js`, `WEBSITE/app/utils/crypto.js`.

---

## 4. Encrypted Message Edit Re-Encryption
* **Issue**: Editing messages lacked verified re-encryption on the recipient side or risked leaking plain text in conversation previews.
* **Fix Applied**:
  1. Updated `saveEdit()` in `conversation.js` to re-encrypt new text with fresh random 12-byte IVs.
  2. Updated `editedAt` timestamp.
  3. Decrypted cache (`decryptedCacheRef`) is immediately updated for the local user.
  4. Recipient decrypts the updated ciphertext on snapshot update.
  5. Guaranteed conversation `lastMessage` preview retains encrypted placeholders.
* **Files Changed**: `WEBSITE/app/pages/conversation.js`.

---

## 5. Resilient Query Fallback for Message Ordering
* **Issue**: Querying `collection("messages")` with `orderBy("createdAt", "desc")` threw an error if composite indexes were not yet built in Firestore, triggering a fatal error screen (`Couldn't load this conversation`).
* **Fix Applied**:
  1. Implemented automatic catch-and-fallback in `setupListener(useOrdering)`.
  2. If the ordered query fails, the listener immediately re-attaches using the unindexed query (`where("conversationId", "==", id), limit(...)`).
  3. Enforced client-side in-memory sorting via `sortMessagesAsc()` to ensure chronological order regardless of indexing status.
* **Files Changed**: `WEBSITE/app/pages/conversation.js`.

---

## 6. Wikipedia Search Empty State & Resilience
* **Issue**: Searches with zero results (e.g. nonsense strings) rendered curated cards as if they were search results. Slow/offline network hung the modal without timeout.
* **Fix Applied**:
  1. Added `hasSearchedWiki` tracking to distinguish between the initial modal state and completed searches with zero hits.
  2. Added explicit empty-state view: `"No Wikipedia images found for '{query}'"`.
  3. Added an 8-second `AbortController` timeout for Wikipedia API requests to prevent unhandled UI hangs.
  4. Added inline SVG error fallback (`SVG_FALLBACK`) on image load errors.
* **Files Changed**: `WEBSITE/app/components/chatwallpapermodal.js`, `WEBSITE/app/components/wikipediathememodal.js`.

---

## 7. Service Worker Direct SPA Routing
* **Issue**: Directly loading routes like `/chat/:id` caused the browser to request static files that did not exist on the web root, causing HTTP 404s before the client router took over.
* **Fix Applied**:
  1. Added `isSpaClientRoute` regex in `sw.js` covering `/chat`, `/conversation`, `/admin`, `/settings`, `/setup`, `/avatar`, etc.
  2. Serves cached `app.html` directly for client-side routing, avoiding unnecessary network probes.
  3. Cross-origin asset requests bypass SW cache to prevent corrupting image streams.
* **Files Changed**: `WEBSITE/sw.js`.

---

## 8. Firebase Firestore Shim Export Integrity
* **Issue**: Ensure all Firestore methods used in the codebase (`orderBy`, `startAfter`, etc.) are exported by `assets/firebase-firestore-shim.js` without syntax errors.
* **Fix Applied**:
  1. Verified and exported `orderBy`, `startAfter`, `limit`, `collection`, `query`, etc.
* **Files Changed**: `WEBSITE/assets/firebase-firestore-shim.js`.
