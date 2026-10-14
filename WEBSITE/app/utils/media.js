/**
 * Silent Key — Hybrid Media Engine (Cloudflare R2 + Inline WebP/Opus Fallback)
 * Supports:
 * 1. Cloudflare R2 zero-egress storage via /api/media Pages Function (up to 15 MB images, audio, & short videos).
 * 2. Automatic client-side WebP compression fallback so photos work even before R2 is bound.
 */

const MEDIA_PREFIX = "[SK_MEDIA:";

/**
 * Compress an image file on-device using HTML5 Canvas to WebP/JPEG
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
 * Upload media blob to Cloudflare R2 (/api/media), falling back to inline dataURL if R2 is not bound yet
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

  // 1. Try Cloudflare R2 endpoint (/api/media) first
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
        return { url: data.url, storage: "r2", mediaType };
      }
    }
  } catch {
    // R2 endpoint not active yet; proceed to inline fallback for images/audio
  }

  // 2. If R2 is not bound yet:
  if (mediaType === "video" && inlineDataUrl.length > 90000) {
    throw new Error("To send larger video clips (up to 20 MB, 100% card-free), bind a free Cloudflare KV namespace named SILENTKEY_KV in Cloudflare Pages -> Settings -> Bindings.");
  }

  // Re-compress more aggressively if inline fallback is used so it fits comfortably in Firestore
  if (mediaType === "image" && fileOrBlob instanceof File && inlineDataUrl.length > 65000) {
    const smaller = await compressChatImage(fileOrBlob, 640, 0.62);
    inlineDataUrl = smaller.dataUrl;
  }

  return { url: inlineDataUrl, storage: "inline", mediaType };
}

/**
 * Format a message payload with an attached media URL
 */
export function formatMediaMessage(mediaType, mediaUrl, caption = "") {
  const cleanCaption = (caption || "").trim();
  return `${MEDIA_PREFIX}${mediaType}:${mediaUrl}]\n${cleanCaption}`;
}

/**
 * Parse a decrypted message text to check if it contains a media attachment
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
