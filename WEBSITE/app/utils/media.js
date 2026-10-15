/**
 * Silent Key — Hybrid Media & Sticker Engine
 * Supports:
 * 1. Cloudflare Workers KV (SILENTKEY_KV — 100% card-free, up to 20 MB videos/photos/voice with 24h auto-delete) & R2.
 * 2. Automatic client-side WebP compression fallback for photos & custom stickers.
 * 3. Instagram-style Custom Sticker Maker (180x180 WebP) & Saved Stickers tray in localStorage.
 */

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

        // Center-crop square
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const minSide = Math.min(srcW, srcH);
        const sx = Math.floor((srcW - minSide) / 2);
        const sy = Math.floor((srcH - minSide) / 2);

        // Rounded-corner mask like Instagram stickers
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
 * Upload media blob to Cloudflare KV / R2 (/api/media), falling back to inline dataURL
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
    const res = await fetch("/api/media", {
      method: "POST",
      headers: {
        "Content-Type": blobToUpload.type || "application/octet-stream",
        "X-Media-Type": mediaType
      },
      body: blobToUpload
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) {
        return { url: data.url, storage: data.storage || "kv", mediaType };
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

/**
 * Format a message payload with an attached media or sticker URL
 */
export function formatMediaMessage(mediaType, mediaUrl, caption = "") {
  const cleanCaption = (caption || "").trim();
  return `${MEDIA_PREFIX}${mediaType}:${mediaUrl}]\n${cleanCaption}`;
}

/**
 * Parse a decrypted message text to check if it contains a media or sticker attachment
 */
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

/**
 * Check if a message string consists exclusively of 1 to 3 emojis (for Instagram-style Jumbo Emojis)
 */
export function isJumboEmojiMessage(text) {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 14 || trimmed.startsWith(MEDIA_PREFIX)) return false;
  // Reject if it contains ASCII letters, numbers, or punctuation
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
