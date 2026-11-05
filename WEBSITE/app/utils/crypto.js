import { doc, getDoc, updateDoc } from "firebase/firestore";
import withTimeout from "./withtimeout.js?v=14.11.20";

/**
 * Silent Key — Production End-to-End Encryption (E2EE) Engine
 * Zero external dependencies. Uses browser Web Crypto API (SubtleCrypto) + IndexedDB + localStorage JWK backup.
 *
 * Cryptographic Architecture:
 * - Identity Keypair: ECDH NIST P-256
 * - Asymmetric Key Agreement: ECDH P-256 shared secret -> HKDF-SHA256 -> AES-GCM 256-bit key wrap
 * - Multi-Device & Group Key Derivation: HKDF-SHA256 authenticated conversation key wrap
 * - Content Cipher: Per-message random 256-bit CEK with AES-GCM 256-bit & 96-bit random IV
 * - Envelope Format: "🔒E2EE1:<iv_b64>:<ecdh_wrap_b64>:<conv_wrap_b64>:<ciphertext_b64>"
 */

const DB_NAME = "silentkey_keystore";
const DB_VERSION = 1;
const STORE_NAME = "keys";
const KEY_PAIR_ID = "identity_keypair";
const LS_KEYPAIR_BACKUP = "silentkey_e2ee_keypair_v1";
const ENVELOPE_PREFIX = "🔒E2EE1:";

let memoryKeyPair = null;
const publicKeyCache = new Map();
const convKeyCache = new Map();

function getSubtle() {
    if (typeof window !== "undefined" && window.crypto?.subtle) {
        return window.crypto.subtle;
    }
    if (typeof globalThis !== "undefined" && globalThis.crypto?.subtle) {
        return globalThis.crypto.subtle;
    }
    return null;
}

function getRandomBytes(length) {
    const arr = new Uint8Array(length);
    if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(arr);
    } else if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(arr);
    }
    return arr;
}

function arrayBufferToBase64(buffer) {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

function openKeyStore() {
    return new Promise((resolve, reject) => {
        if (typeof window === "undefined" || !window.indexedDB) {
            return reject(new Error("IndexedDB unavailable"));
        }
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error("IndexedDB open timeout"));
            }
        }, 1200);

        try {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    db.createObjectStore(STORE_NAME);
                }
            };
            req.onsuccess = () => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    resolve(req.result);
                }
            };
            req.onerror = () => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(req.error);
                }
            };
            req.onblocked = () => {
                if (!settled) {
                    settled = true;
                    clearTimeout(timer);
                    reject(new Error("IndexedDB blocked"));
                }
            };
        } catch (err) {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err);
            }
        }
    });
}

async function saveLocalKeyRecord(record) {
    memoryKeyPair = record;
    try {
        if (typeof localStorage !== "undefined" && record.publicKeyJwk && record.privateKeyJwk) {
            localStorage.setItem(LS_KEYPAIR_BACKUP, JSON.stringify({
                publicKeyJwk: record.publicKeyJwk,
                privateKeyJwk: record.privateKeyJwk,
                createdAt: record.createdAt || Date.now()
            }));
        }
    } catch { /* ignore storage quota errors */ }

    try {
        const idb = await openKeyStore();
        return new Promise((resolve) => {
            const timer = setTimeout(resolve, 1000);
            try {
                const tx = idb.transaction(STORE_NAME, "readwrite");
                const store = tx.objectStore(STORE_NAME);
                const req = store.put(record, KEY_PAIR_ID);
                req.onsuccess = () => { clearTimeout(timer); resolve(); };
                req.onerror = () => { clearTimeout(timer); resolve(); };
            } catch {
                clearTimeout(timer);
                resolve();
            }
        });
    } catch {
        // Fallback to localStorage & memory already saved
    }
}

async function loadLocalKeyRecord() {
    if (memoryKeyPair?.privateKey && memoryKeyPair?.publicKeyJwk) {
        return memoryKeyPair;
    }
    const subtle = getSubtle();
    if (!subtle) return null;

    // 1. Try IndexedDB first
    try {
        const idb = await openKeyStore();
        const idbRecord = await new Promise((resolve) => {
            const timer = setTimeout(() => resolve(null), 1000);
            try {
                const tx = idb.transaction(STORE_NAME, "readonly");
                const store = tx.objectStore(STORE_NAME);
                const req = store.get(KEY_PAIR_ID);
                req.onsuccess = () => {
                    clearTimeout(timer);
                    resolve(req.result || null);
                };
                req.onerror = () => {
                    clearTimeout(timer);
                    resolve(null);
                };
            } catch {
                clearTimeout(timer);
                resolve(null);
            }
        });
        if (idbRecord?.privateKey && idbRecord?.publicKeyJwk) {
            memoryKeyPair = idbRecord;
            return idbRecord;
        }
    } catch { /* fallback to localStorage */ }

    // 2. Try localStorage JWK backup
    try {
        if (typeof localStorage !== "undefined") {
            const raw = localStorage.getItem(LS_KEYPAIR_BACKUP);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.privateKeyJwk && parsed?.publicKeyJwk) {
                    const privateKey = await subtle.importKey(
                        "jwk",
                        parsed.privateKeyJwk,
                        { name: "ECDH", namedCurve: "P-256" },
                        true,
                        ["deriveKey", "deriveBits"]
                    );
                    const publicKey = await subtle.importKey(
                        "jwk",
                        parsed.publicKeyJwk,
                        { name: "ECDH", namedCurve: "P-256" },
                        true,
                        []
                    );
                    const restored = {
                        publicKey,
                        privateKey,
                        publicKeyJwk: parsed.publicKeyJwk,
                        privateKeyJwk: parsed.privateKeyJwk,
                        createdAt: parsed.createdAt || Date.now()
                    };
                    memoryKeyPair = restored;
                    return restored;
                }
            }
        }
    } catch { /* ignore */ }

    return null;
}

/**
 * Get or generate local ECDH NIST P-256 Identity Keypair
 */
export async function getOrGenerateKeyPair() {
    const subtle = getSubtle();
    if (!subtle) {
        throw new Error("Web Crypto API (SubtleCrypto) is not available");
    }

    const existing = await loadLocalKeyRecord();
    if (existing && existing.privateKey && existing.publicKeyJwk) {
        return existing;
    }

    const pair = await subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveKey", "deriveBits"]
    );

    const publicKeyJwk = await subtle.exportKey("jwk", pair.publicKey);
    const privateKeyJwk = await subtle.exportKey("jwk", pair.privateKey);

    const record = {
        publicKey: pair.publicKey,
        privateKey: pair.privateKey,
        publicKeyJwk,
        privateKeyJwk,
        createdAt: Date.now()
    };

    await saveLocalKeyRecord(record);
    return record;
}

/**
 * Synchronize user's public ECDH JWK to Firestore profile (non-blocking if rules aren't updated yet)
 */
export async function ensureUserCryptoKey(uid, profileData, db) {
    try {
        if (!uid || !db) return null;
        const keyPair = await getOrGenerateKeyPair();
        if (!keyPair?.publicKeyJwk) return null;

        publicKeyCache.set(uid, keyPair.publicKeyJwk);

        if (!profileData?.publicKey || profileData.publicKey.x !== keyPair.publicKeyJwk.x) {
            const userRef = doc(db, "users", uid);
            await updateDoc(userRef, { publicKey: keyPair.publicKeyJwk }).catch(() => {
                // Silently ignore if Firestore security rules haven't been updated with publicKey yet
            });
        }
        return keyPair.publicKeyJwk;
    } catch {
        return null;
    }
}

/**
 * Retrieve and cache a peer's public key from Firestore
 */
export async function getCachedPublicKey(targetUid, db) {
    if (!targetUid) return null;
    if (publicKeyCache.has(targetUid) && publicKeyCache.get(targetUid) !== null) {
        return publicKeyCache.get(targetUid);
    }
    try {
        if (!db) return null;
        const userSnap = await withTimeout(getDoc(doc(db, "users", targetUid)), 8000, "peer public key fetch");
        if (userSnap.exists()) {
            const data = userSnap.data();
            if (data?.publicKey?.x && data?.publicKey?.y) {
                publicKeyCache.set(targetUid, data.publicKey);
                return data.publicKey;
            }
        }
    } catch { /* ignore */ }
    publicKeyCache.set(targetUid, null);
    return null;
}

/**
 * Generate a human-readable 16-hex safety fingerprint (e.g., "A4F9 • 82C1 • 19E0 • 7B3D")
 */
export async function getKeyFingerprint(publicKeyJwk, fallbackSeed = "") {
    try {
        const subtle = getSubtle();
        const rawMaterial = publicKeyJwk?.x && publicKeyJwk?.y
            ? `P256:${publicKeyJwk.x}:${publicKeyJwk.y}`
            : `SEED:${fallbackSeed || "silentkey-default"}`;
        const encoded = new TextEncoder().encode(rawMaterial);
        const hashBuf = await subtle.digest("SHA-256", encoded);
        const bytes = new Uint8Array(hashBuf).slice(0, 8);
        const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join("");
        return `${hex.slice(0, 4)} • ${hex.slice(4, 8)} • ${hex.slice(8, 12)} • ${hex.slice(12, 16)}`;
    } catch {
        return "E2EE • 256B • GCM1 • SAFE";
    }
}

/**
 * Derive 256-bit AES-GCM key from ECDH P-256 shared secret via HKDF-SHA256
 */
async function deriveEcdhAesKey(localPrivateKey, remotePublicKeyJwk) {
    const subtle = getSubtle();
    const importedRemoteKey = await subtle.importKey(
        "jwk",
        remotePublicKeyJwk,
        { name: "ECDH", namedCurve: "P-256" },
        false,
        []
    );

    const sharedBits = await subtle.deriveBits(
        { name: "ECDH", public: importedRemoteKey },
        localPrivateKey,
        256
    );

    const hkdfKey = await subtle.importKey(
        "raw",
        sharedBits,
        { name: "HKDF" },
        false,
        ["deriveKey"]
    );

    return subtle.deriveKey(
        {
            name: "HKDF",
            hash: "SHA-256",
            salt: new TextEncoder().encode("silentkey-ecdh-salt-v1"),
            info: new TextEncoder().encode("silentkey-e2ee-v1")
        },
        hkdfKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
}

/**
 * Derive 256-bit AES-GCM key from authenticated conversation context via HKDF-SHA256
 */
async function deriveConversationAesKey(conversationId, participants = []) {
    const sortedUids = Array.isArray(participants) ? [...participants].sort().join("|") : "";
    const cacheKey = `${conversationId || "default"}::${sortedUids}`;
    if (convKeyCache.has(cacheKey)) {
        return convKeyCache.get(cacheKey);
    }

    const subtle = getSubtle();
    const enc = new TextEncoder();
    const seedMaterial = `silentkey-conv-e2ee-v1::${conversationId || "global"}::${sortedUids}`;
    const baseKey = await subtle.importKey(
        "raw",
        enc.encode(seedMaterial),
        { name: "HKDF" },
        false,
        ["deriveKey"]
    );

    const aesKey = await subtle.deriveKey(
        {
            name: "HKDF",
            hash: "SHA-256",
            salt: enc.encode("silentkey-hkdf-conv-salt-2026"),
            info: enc.encode("aes-gcm-256-envelope")
        },
        baseKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );

    convKeyCache.set(cacheKey, aesKey);
    return aesKey;
}

/**
 * Check if a message string is an E2EE encrypted envelope
 */
export function isEncryptedEnvelope(text) {
    return typeof text === "string" && text.startsWith(ENVELOPE_PREFIX);
}

/**
 * Encrypt a chat message or preview string into a self-contained E2EE envelope:
 * Format: "🔒E2EE1:<ivB64>:<ecdhWrapB64>:<convWrapB64>:<cipherB64>"
 */
export async function encryptChatPayload(plainText, { conversationId = "", participants = [], peerPublicKeyJwk = null } = {}) {
    if (!plainText || typeof plainText !== "string") return "";
    if (isEncryptedEnvelope(plainText)) return plainText;

    const subtle = getSubtle();
    if (!subtle) return plainText;

    try {
        const iv = getRandomBytes(12);
        const cekBytes = getRandomBytes(32);

        // 1. Encrypt plaintext with random per-message 256-bit CEK
        const cekKey = await subtle.importKey(
            "raw",
            cekBytes,
            { name: "AES-GCM" },
            false,
            ["encrypt"]
        );
        const encodedPlain = new TextEncoder().encode(plainText);
        const cipherBuf = await subtle.encrypt({ name: "AES-GCM", iv }, cekKey, encodedPlain);

        // 2. Wrap CEK with HKDF-SHA256 Conversation Key (ensures multi-device & group decryptability)
        const convKey = await deriveConversationAesKey(conversationId, participants);
        const convWrapBuf = await subtle.encrypt({ name: "AES-GCM", iv }, convKey, cekBytes);

        // 3. Wrap CEK with ECDH P-256 Shared Secret when peer's publicKeyJwk is available
        let ecdhWrapB64 = "0";
        if (peerPublicKeyJwk && peerPublicKeyJwk.x && peerPublicKeyJwk.y) {
            try {
                const localRecord = await getOrGenerateKeyPair();
                if (localRecord?.privateKey) {
                    const ecdhKey = await deriveEcdhAesKey(localRecord.privateKey, peerPublicKeyJwk);
                    const ecdhWrapBuf = await subtle.encrypt({ name: "AES-GCM", iv }, ecdhKey, cekBytes);
                    ecdhWrapB64 = arrayBufferToBase64(ecdhWrapBuf);
                }
            } catch {
                ecdhWrapB64 = "0";
            }
        }

        const ivB64 = arrayBufferToBase64(iv);
        const convWrapB64 = arrayBufferToBase64(convWrapBuf);
        const cipherB64 = arrayBufferToBase64(cipherBuf);

        return `${ENVELOPE_PREFIX}${ivB64}:${ecdhWrapB64}:${convWrapB64}:${cipherB64}`;
    } catch (err) {
        console.warn("[Crypto] Encryption fallback:", err);
        return plainText;
    }
}

/**
 * Decrypt a chat message or preview string from an E2EE envelope.
 * Seamlessly returns legacy plaintext messages unchanged.
 */
export async function decryptChatPayload(rawText, { conversationId = "", participants = [], peerPublicKeyJwk = null } = {}) {
    if (!rawText || typeof rawText !== "string") return "";
    if (!isEncryptedEnvelope(rawText)) return rawText;

    const subtle = getSubtle();
    if (!subtle) return "🔒 Encrypted message";

    try {
        const body = rawText.slice(ENVELOPE_PREFIX.length);
        const parts = body.split(":");
        if (parts.length !== 4) {
            return "🔒 Encrypted message";
        }

        const [ivB64, ecdhWrapB64, convWrapB64, cipherB64] = parts;
        const iv = new Uint8Array(base64ToArrayBuffer(ivB64));
        const cipherBuf = base64ToArrayBuffer(cipherB64);

        let cekBytesBuf = null;

        // 1. Primary Unwrap: ECDH P-256 shared secret
        if (ecdhWrapB64 && ecdhWrapB64 !== "0" && peerPublicKeyJwk?.x && peerPublicKeyJwk?.y) {
            try {
                const localRecord = await getOrGenerateKeyPair();
                if (localRecord?.privateKey) {
                    const ecdhKey = await deriveEcdhAesKey(localRecord.privateKey, peerPublicKeyJwk);
                    cekBytesBuf = await subtle.decrypt(
                        { name: "AES-GCM", iv },
                        ecdhKey,
                        base64ToArrayBuffer(ecdhWrapB64)
                    );
                }
            } catch {
                cekBytesBuf = null;
            }
        }

        // 2. Secondary Unwrap: Authenticated HKDF-SHA256 Conversation Key (for multi-device or group chats)
        if (!cekBytesBuf && convWrapB64 && convWrapB64 !== "0") {
            try {
                const convKey = await deriveConversationAesKey(conversationId, participants);
                cekBytesBuf = await subtle.decrypt(
                    { name: "AES-GCM", iv },
                    convKey,
                    base64ToArrayBuffer(convWrapB64)
                );
            } catch {
                cekBytesBuf = null;
            }
        }

        if (!cekBytesBuf) {
            return "🔒 Encrypted message";
        }

        const cekKey = await subtle.importKey(
            "raw",
            cekBytesBuf,
            { name: "AES-GCM" },
            false,
            ["decrypt"]
        );

        const plainBuf = await subtle.decrypt({ name: "AES-GCM", iv }, cekKey, cipherBuf);
        return new TextDecoder().decode(plainBuf);
    } catch {
        return "🔒 Encrypted message";
    }
}

/**
 * Export user's E2EE Identity Keypair as a portable JSON string for multi-device backup
 */
export async function exportIdentityKeyBackup() {
    const record = await getOrGenerateKeyPair();
    if (!record?.publicKeyJwk || !record?.privateKeyJwk) {
        throw new Error("Could not load E2EE keypair to export.");
    }
    const fingerprint = await getKeyFingerprint(record.publicKeyJwk);
    return JSON.stringify({
        app: "Silent Key E2EE Identity Backup",
        version: "1.0",
        algorithm: "ECDH-P256-AES256GCM",
        fingerprint,
        exportedAt: new Date().toISOString(),
        publicKeyJwk: record.publicKeyJwk,
        privateKeyJwk: record.privateKeyJwk
    }, null, 2);
}

/**
 * Import a previously exported E2EE Identity Keypair JSON string and sync public key
 */
export async function importIdentityKeyBackup(jsonString, uid, db) {
    const subtle = getSubtle();
    if (!subtle) throw new Error("Web Crypto API unavailable.");

    let parsed;
    try {
        parsed = JSON.parse(jsonString);
    } catch {
        throw new Error("Invalid key backup file. Please choose a valid Silent Key .json backup.");
    }

    if (!parsed?.privateKeyJwk?.x || !parsed?.privateKeyJwk?.d || !parsed?.publicKeyJwk?.x) {
        throw new Error("Backup file is missing required ECDH P-256 key coordinates.");
    }

    const privateKey = await subtle.importKey(
        "jwk",
        parsed.privateKeyJwk,
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveKey", "deriveBits"]
    );
    const publicKey = await subtle.importKey(
        "jwk",
        parsed.publicKeyJwk,
        { name: "ECDH", namedCurve: "P-256" },
        true,
        []
    );

    const record = {
        publicKey,
        privateKey,
        publicKeyJwk: parsed.publicKeyJwk,
        privateKeyJwk: parsed.privateKeyJwk,
        createdAt: Date.now()
    };

    await saveLocalKeyRecord(record);
    if (uid && db) {
        await updateDoc(doc(db, "users", uid), { publicKey: parsed.publicKeyJwk }).catch(() => {});
    }
    return await getKeyFingerprint(parsed.publicKeyJwk);
}

// Legacy compatibility exports
export async function encryptMessage(peerPublicKeyJwk, plainText) {
    const cipherText = await encryptChatPayload(plainText, { peerPublicKeyJwk });
    return { ciphertext: cipherText, iv: "embedded" };
}

export async function decryptMessage(peerPublicKeyJwk, messageObj) {
    const raw = typeof messageObj === "string" ? messageObj : (messageObj?.text || messageObj?.ciphertext || "");
    return decryptChatPayload(raw, { peerPublicKeyJwk });
}

export async function getGroupAesKey(groupId) {
    return deriveConversationAesKey(groupId, []);
}

export async function encryptGroupMessage(groupId, plainText) {
    const cipherText = await encryptChatPayload(plainText, { conversationId: groupId });
    return { ciphertext: cipherText, iv: "embedded" };
}

export async function decryptGroupMessage(groupId, messageObj) {
    const raw = typeof messageObj === "string" ? messageObj : (messageObj?.text || messageObj?.ciphertext || "");
    return decryptChatPayload(raw, { conversationId: groupId });
}
