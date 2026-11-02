/**
 * Silent Key — Hybrid Media & Sticker Engine
 * Sends authenticated Firebase ID Token (Authorization: Bearer <idToken>) to /api/media
 * and falls back to inline compressed WebP dataURL when offline/local.
 */
import { auth } from "../firebase.js?v=14.9.788";

const MEDIA_PREFIX = "[SK_MEDIA:";
const SAVED_STICKERS_KEY = "silentkey_saved_stickers_v1";

/**
 * Compress an image file on-device using HTML5 Canvas to WebP
 */
export async function compressChatImage(file, maxDim = 960, quality = 0.76) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      return reject(new Error("Please select a valid image file."));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode image."));
      img.onload = () => {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error("Image compression failed."));
            const r2 = new FileReader();
            r2.onloadend = () => resolve({ blob, dataUrl: r2.result, mimeType: blob.type });
            r2.readAsDataURL(blob);
          },
          "image/webp",
          quality
        );
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Convert any user photo/meme into a square 180x180px rounded-corner WebP Sticker (~7 KB)
 */
export async function createCustomStickerFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      return reject(new Error("Please choose an image file to make a sticker."));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode image."));
      img.onload = () => {
        const size = 180;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const minSide = Math.min(srcW, srcH);
        const sx = Math.floor((srcW - minSide) / 2);
        const sy = Math.floor((srcH - minSide) / 2);

        const radius = 22;
        ctx.beginPath();
        ctx.moveTo(radius, 0);
        ctx.lineTo(size - radius, 0);
        ctx.quadraticCurveTo(size, 0, size, radius);
        ctx.lineTo(size, size - radius);
        ctx.quadraticCurveTo(size, size, size - radius, size);
        ctx.lineTo(radius, size);
        ctx.quadraticCurveTo(0, size, 0, size - radius);
        ctx.lineTo(0, radius);
        ctx.quadraticCurveTo(0, 0, radius, 0);
        ctx.closePath();
        ctx.clip();

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const dataUrl = canvas.toDataURL("image/webp", 0.72);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function getSavedStickers() {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(SAVED_STICKERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveStickerToTray(url, title = "Custom Sticker") {
  try {
    if (typeof localStorage === "undefined" || !url) return [];
    const current = getSavedStickers();
    if (current.some((s) => s.url === url)) return current;
    const next = [{ id: `stk_${Date.now()}`, title, url }, ...current].slice(0, 40);
    localStorage.setItem(SAVED_STICKERS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function removeStickerFromTray(url) {
  try {
    if (typeof localStorage === "undefined") return [];
    const next = getSavedStickers().filter((s) => s.url !== url);
    localStorage.setItem(SAVED_STICKERS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

/**
 * Upload media blob to Cloudflare KV / R2 (/api/media) with Firebase ID Token authentication,
 * falling back to inline dataURL for compact media.
 */
export async function uploadChatMedia(fileOrBlob, mediaType = "image") {
  let blobToUpload = fileOrBlob;
  let inlineDataUrl = "";

  if (mediaType === "image" && fileOrBlob instanceof File) {
    const compressed = await compressChatImage(fileOrBlob, 960, 0.75);
    blobToUpload = compressed.blob;
    inlineDataUrl = compressed.dataUrl;
  } else {
    inlineDataUrl = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onloadend = () => resolve(r.result);
      r.onerror = () => reject(new Error("Failed to read media."));
      r.readAsDataURL(blobToUpload);
    });
  }

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : "";
    const headers = {
      "Content-Type": blobToUpload.type || "application/octet-stream",
      "X-Media-Type": mediaType
    };
    if (idToken) {
      headers["Authorization"] = `Bearer ${idToken}`;
    }
    const res = await fetch("/api/media", {
      method: "POST",
      headers,
      body: blobToUpload
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) {
        const byteSize = blobToUpload?.size || data?.size || 0;
        const urlWithSize = data.url.includes("sz=") ? data.url : `${data.url}${data.url.includes("?") ? "&" : "?"}sz=${byteSize}`;
        return { url: urlWithSize, size: byteSize, storage: data.storage || "kv", mediaType };
      }
    }
  } catch {
    // Proceed to inline fallback
  }

  if (mediaType === "video" && inlineDataUrl.length > 90000) {
    throw new Error("To send larger video clips (up to 20 MB, 100% card-free), bind a free Cloudflare KV namespace named SILENTKEY_KV in Cloudflare Pages -> Settings -> Bindings.");
  }

  if (mediaType === "image" && fileOrBlob instanceof File && inlineDataUrl.length > 65000) {
    const smaller = await compressChatImage(fileOrBlob, 640, 0.62);
    inlineDataUrl = smaller.dataUrl;
  }

  return { url: inlineDataUrl, storage: "inline", mediaType };
}

export function formatMediaMessage(mediaType, mediaUrl, caption = "") {
  const cleanCaption = (caption || "").trim();
  return `${MEDIA_PREFIX}${mediaType}:${mediaUrl}]\n${cleanCaption}`;
}

export function parseMediaMessage(text) {
  if (!text || typeof text !== "string" || !text.startsWith(MEDIA_PREFIX)) {
    return null;
  }
  const closeIdx = text.indexOf("]\n");
  const endBracketIdx = closeIdx !== -1 ? closeIdx : text.indexOf("]");
  if (endBracketIdx === -1) return null;

  const header = text.slice(MEDIA_PREFIX.length, endBracketIdx);
  const colonIdx = header.indexOf(":");
  if (colonIdx === -1) return null;

  const mediaType = header.slice(0, colonIdx);
  const mediaUrl = header.slice(colonIdx + 1);
  const caption = closeIdx !== -1 ? text.slice(closeIdx + 2).trim() : text.slice(endBracketIdx + 1).trim();

  return { mediaType, mediaUrl, caption };
}

export function isJumboEmojiMessage(text) {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 14 || trimmed.startsWith(MEDIA_PREFIX)) return false;
  if (/[a-zA-Z0-9.,!?;:'"()[\]{}<>/\\|@#$%^&*_+=~`-]/.test(trimmed)) return false;
  try {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
      const graphemes = Array.from(seg.segment(trimmed)).map((s) => s.segment.trim()).filter(Boolean);
      return graphemes.length >= 1 && graphemes.length <= 3;
    }
  } catch {}
  const codePoints = Array.from(trimmed).filter((c) => c.trim());
  return codePoints.length >= 1 && codePoints.length <= 4;
}

export const MAX_CHAT_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB per-chat photo/video limit

/**
 * Returns true ONLY if the message is a photo or video attachment ([SK_MEDIA:image:...], [SK_MEDIA:video:...], [SK_MEDIA:photo:...]).
 * Text messages, voice notes, polls, and locations never expire.
 */
export function isPhotoOrVideoMessage(text) {
  const parsed = parseMediaMessage(text);
  if (!parsed) return false;
  const mt = String(parsed.mediaType || "").toLowerCase();
  return mt === "image" || mt === "video" || mt === "photo";
}

/**
 * Returns the binary byte footprint of a photo or video message.
 * Returns 0 for text messages, voice notes, or non-photo/video payloads.
 */
export function getPhotoVideoByteSize(text) {
  const parsed = parseMediaMessage(text);
  if (!parsed) return 0;
  const mt = String(parsed.mediaType || "").toLowerCase();
  if (mt !== "image" && mt !== "video" && mt !== "photo") return 0;

  const url = String(parsed.mediaUrl || "");
  const szMatch = url.match(/[?&#]sz=(\d+)/);
  if (szMatch && szMatch[1]) {
    const parsedBytes = Number(szMatch[1]);
    if (Number.isFinite(parsedBytes) && parsedBytes > 0) {
      return parsedBytes;
    }
  }
  if (url.startsWith("data:")) {
    const commaIdx = url.indexOf(",");
    const b64Len = commaIdx !== -1 ? url.length - commaIdx - 1 : url.length;
    return Math.max(1, Math.round(b64Len * 0.75));
  }
  return Math.max(1, Math.round(String(text || "").length * 0.75));
}

function toMsgTimeMs(val) {
  if (!val) return 0;
  if (typeof val === "number") return val;
  if (typeof val.toMillis === "function") return val.toMillis();
  if (typeof val.toDate === "function") return val.toDate().getTime();
  if (typeof val.seconds === "number") return val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1e6);
  return 0;
}

/**
 * Evaluates a conversation's active photo & video byte footprint against the 25 MB per-chat limit.
 * Text messages NEVER expire. Only the oldest photos & videos are evicted in FIFO order when totalBytes > maxBytes.
 */
export function evaluateChatMediaQuota(messages = [], myUid = "", maxBytes = MAX_CHAT_MEDIA_BYTES) {
  const activePhotoVideoMsgs = [];
  let totalBytes = 0;

  for (const m of messages) {
    if (!m || m.unsent) continue;
    if (myUid && Array.isArray(m.deletedFor) && m.deletedFor.includes(myUid)) continue;
    const bytes = getPhotoVideoByteSize(m.text || "");
    if (bytes > 0) {
      totalBytes += bytes;
      activePhotoVideoMsgs.push({ msg: m, bytes, createdMs: toMsgTimeMs(m.createdAt) });
    }
  }

  if (totalBytes <= maxBytes) {
    return {
      totalBytes,
      remainingBytes: totalBytes,
      overQuota: false,
      evictedIds: [],
      evictedMessages: []
    };
  }

  // Sort oldest photo/video first
  activePhotoVideoMsgs.sort((a, b) => {
    if (a.createdMs !== b.createdMs) return a.createdMs - b.createdMs;
    return String(a.msg.id || "").localeCompare(String(b.msg.id || ""));
  });

  let runningBytes = totalBytes;
  const evictedIds = [];
  const evictedMessages = [];

  for (const item of activePhotoVideoMsgs) {
    if (runningBytes <= maxBytes) break;
    runningBytes -= item.bytes;
    evictedIds.push(item.msg.id);
    evictedMessages.push(item.msg);
  }

  return {
    totalBytes,
    remainingBytes: Math.max(0, runningBytes),
    overQuota: evictedIds.length > 0,
    evictedIds,
    evictedMessages
  };
}

/**
 * Deletes remote /api/media object if the evicted photo/video was stored in KV/R2.
 */
export async function deleteRemoteMediaIfNeeded(mediaUrl) {
  try {
    if (!mediaUrl || typeof mediaUrl !== "string" || !mediaUrl.startsWith("/api/media")) return false;
    const qIdx = mediaUrl.indexOf("?");
    if (qIdx === -1) return false;
    const params = new URLSearchParams(mediaUrl.slice(qIdx + 1));
    const key = params.get("key");
    if (!key) return false;
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : "";
    if (!idToken) return false;
    const res = await fetch(`/api/media?key=${encodeURIComponent(key)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` }
    });
    return res.ok;
  } catch {
    return false;
  }
}
