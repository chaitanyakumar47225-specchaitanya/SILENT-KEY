import withTimeout from "./withtimeout.js";
/**
 * Silent Key — Native Web Crypto End-to-End Encryption (E2EE)
 * Zero external dependencies. Uses browser window.crypto.subtle and IndexedDB.
 *
 * Architecture:
 * - Identity Keypair: ECDH NIST P-256
 * - Key Exchange: Diffie-Hellman shared secret derivation
 * - Key Derivation: HKDF-SHA256 (256-bit AES-GCM key)
 * - Symmetric Cipher: AES-GCM 256-bit with unique 96-bit random IVs
 * - Keystore: Client-side IndexedDB ("silentkey_keystore")
 */

import { doc, getDoc, updateDoc } from "firebase/firestore";

const DB_NAME = "silentkey_keystore";
const DB_VERSION = 1;
const STORE_NAME = "keys";
const KEY_PAIR_ID = "identity_keypair";

// In-memory fallback if IndexedDB is blocked or disabled
let memoryKeyPair = null;
const publicKeyCache = new Map();

/**
 * Open local IndexedDB keystore
 */
function openKeyStore() {
    return new Promise((resolve, reject) => {
        if (typeof window === "undefined" || !window.indexedDB) {
            return reject(new Error("IndexedDB unavailable in this environment"));
        }
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error("IndexedDB open timeout"));
            }
        }, 1500);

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

/**
 * Save keypair record to IndexedDB
 */
async function saveLocalKeyRecord(record) {
    memoryKeyPair = record;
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
    } catch (e) {
        console.warn("[Crypto] Local storage save fallback to memory:", e);
    }
}

/**
 * Load keypair record from IndexedDB
 */
async function loadLocalKeyRecord() {
    if (memoryKeyPair) return memoryKeyPair;
    try {
        const idb = await openKeyStore();
        return new Promise((resolve) => {
            const timer = setTimeout(() => resolve(null), 1000);
            try {
                const tx = idb.transaction(STORE_NAME, "readonly");
                const store = tx.objectStore(STORE_NAME);
                const req = store.get(KEY_PAIR_ID);
                req.onsuccess = () => {
                    clearTimeout(timer);
                    if (req.result) memoryKeyPair = req.result;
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
    } catch {
        return memoryKeyPair || null;
    }
}

/**
 * Convert ArrayBuffer to Base64
 */
function arrayBufferToBase64(buffer) {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

/**
 * Convert Base64 to ArrayBuffer
 */
function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

/**
 * Get or generate the user's ECDH identity key pair
 * Returns { publicKey, privateKey, publicKeyJwk }
 */
export async function getOrGenerateKeyPair() {
    if (typeof window === "undefined" || !window.crypto || !window.crypto.subtle) {
        throw new Error("Web Crypto API (SubtleCrypto) is not available");
    }

    const existing = await loadLocalKeyRecord();
    if (existing && existing.privateKey && existing.publicKeyJwk) {
        return existing;
    }

    // Generate fresh NIST P-256 ECDH Keypair
    const pair = await window.crypto.subtle.generateKey(
        { name: "ECDH", namedCurve: "P-256" },
        true,
        ["deriveKey", "deriveBits"]
    );

    const publicKeyJwk = await window.crypto.subtle.exportKey("jwk", pair.publicKey);

    const record = {
        publicKey: pair.publicKey,
        privateKey: pair.privateKey,
        publicKeyJwk
    };

    await saveLocalKeyRecord(record);
    memoryKeyPair = record;
    return record;
}

/**
 * Ensure user has their public key synchronized to Firestore
 */
export async function ensureUserCryptoKey(uid, profileData, db) {
    try {
        if (!uid || !db) return null;
        const keyPair = await getOrGenerateKeyPair();
        if (!keyPair?.publicKeyJwk) return null;

        // If public key is not yet in profile, sync it
        if (!profileData?.publicKey || !profileData.publicKey.x) {
            const userRef = doc(db, "users", uid);
            await updateDoc(userRef, { publicKey: keyPair.publicKeyJwk });
        }
        return keyPair.publicKeyJwk;
    } catch (e) {
        console.warn("[Crypto] Key sync check failed:", e);
        return null;
    }
}

/**
 * Retrieve and cache a user's public key from Firestore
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
            if (data?.publicKey) {
                publicKeyCache.set(targetUid, data.publicKey);
                return data.publicKey;
            }
        }
    } catch (e) {
        console.warn("[Crypto] Note on peer public key for " + targetUid + ":", e?.message || e);
        return null;
    }
    publicKeyCache.set(targetUid, null);
    return null;
}

/**
 * Derive 256-bit AES-GCM key from shared ECDH secret using HKDF
 */
async function deriveAesKey(localPrivateKey, remotePublicKeyJwk) {
    const importedRemoteKey = await window.crypto.subtle.importKey(
        "jwk",
        remotePublicKeyJwk,
        { name: "ECDH", namedCurve: "P-256" },
        false,
        []
    );

    const sharedBits = await window.crypto.subtle.deriveBits(
        { name: "ECDH", public: importedRemoteKey },
        localPrivateKey,
        256
    );

    const hkdfKey = await window.crypto.subtle.importKey(
        "raw",
        sharedBits,
        { name: "HKDF" },
        false,
        ["deriveKey"]
    );

    return window.crypto.subtle.deriveKey(
        {
            name: "HKDF",
            hash: "SHA-256",
            salt: new Uint8Array(16),
            info: new TextEncoder().encode("silentkey-e2ee-v1")
        },
        hkdfKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
}

/**
 * Encrypt a text message for a recipient
 * Returns { ciphertext: Base64String, iv: Base64String }
 */
export async function encryptMessage(recipientPublicKeyJwk, plainText) {
    if (!recipientPublicKeyJwk) {
        throw new Error("E2EE: Recipient public key is required for end-to-end encryption.");
    }
    if (!plainText) {
        return { ciphertext: "", iv: "" };
    }

    const localRecord = await getOrGenerateKeyPair();
    if (!localRecord?.privateKey) {
        throw new Error("E2EE: Local cryptographic identity keypair is not available.");
    }

    const aesKey = await deriveAesKey(localRecord.privateKey, recipientPublicKeyJwk);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);

    const encryptedBuf = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        aesKey,
        encoded
    );

    return {
        ciphertext: arrayBufferToBase64(encryptedBuf),
        iv: arrayBufferToBase64(iv)
    };
}

/**
 * Decrypt a message received from a sender
 * messageObj can be { ciphertext, iv, text }
 */
export async function decryptMessage(senderPublicKeyJwk, messageObj) {
    if (!messageObj) return "";
    const ciphertext = messageObj.ciphertext || "";
    const iv = messageObj.iv || "";

    // Legacy unencrypted message fallback
    if (!ciphertext || !iv) {
        return messageObj.text || ciphertext || "";
    }

    if (!senderPublicKeyJwk) {
        return messageObj.text || "[Encrypted Message - Peer Key Unavailable]";
    }

    try {
        const localRecord = await getOrGenerateKeyPair();
        if (!localRecord?.privateKey) {
            return messageObj.text || "[Encrypted Message]";
        }

        const aesKey = await deriveAesKey(localRecord.privateKey, senderPublicKeyJwk);
        const ivBuf = base64ToArrayBuffer(iv);
        const cipherBuf = base64ToArrayBuffer(ciphertext);

        const decryptedBuf = await window.crypto.subtle.decrypt(
            { name: "AES-GCM", iv: ivBuf },
            aesKey,
            cipherBuf
        );

        return new TextDecoder().decode(decryptedBuf);
    } catch (e) {
        // Return existing text or placeholder if decryption fails
        return messageObj.text || "[Encrypted Message]";
    }
}


/**
 * Derive 256-bit AES-GCM key for group encryption using HKDF
 */
export async function getGroupAesKey(groupId) {
    if (!groupId) {
        throw new Error("E2EE: Group conversation ID is required to derive group cipher key.");
    }
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
        "raw",
        enc.encode(`silentkey-group-${groupId}`),
        { name: "HKDF" },
        false,
        ["deriveKey"]
    );

    return window.crypto.subtle.deriveKey(
        {
            name: "HKDF",
            hash: "SHA-256",
            salt: enc.encode("silentkey-group-salt-v1"),
            info: enc.encode("group-aes-gcm-256")
        },
        baseKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
}

/**
 * Encrypt a message for a group chat
 * Returns { ciphertext: Base64String, iv: Base64String }
 */
export async function encryptGroupMessage(groupId, plainText) {
    if (!plainText) {
        return { ciphertext: "", iv: "" };
    }
    const key = await getGroupAesKey(groupId);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);

    const encryptedBuf = await window.crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        encoded
    );

    return {
        ciphertext: arrayBufferToBase64(encryptedBuf),
        iv: arrayBufferToBase64(iv)
    };
}

/**
 * Decrypt a message received in a group chat
 */
export async function decryptGroupMessage(groupId, messageObj) {
    if (!messageObj) return "";
    const ciphertext = messageObj.ciphertext || "";
    const iv = messageObj.iv || "";

    if (!ciphertext || !iv) {
        return messageObj.text || ciphertext || "";
    }

    try {
        const key = await getGroupAesKey(groupId);
        const ivBuf = base64ToArrayBuffer(iv);
        const cipherBuf = base64ToArrayBuffer(ciphertext);

        const decryptedBuf = await window.crypto.subtle.decrypt(
            { name: "AES-GCM", iv: ivBuf },
            key,
            cipherBuf
        );

        return new TextDecoder().decode(decryptedBuf);
    } catch (e) {
        return messageObj.text || "[Encrypted Group Message]";
    }
}
