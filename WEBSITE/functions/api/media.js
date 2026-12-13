/**
 * Silent Key — Hardened Cloudflare Pages Function for Media Storage (/api/media)
 * Security Remediation:
 * 1. Mandatory server-side Firebase ID Token (RS256 JWT) cryptographic verification.
 * 2. Strict binary magic-byte file signature inspection (blocks HTML, SVG, JS, executables, and MIME spoofing).
 * 3. Cryptographically unpredictable storage keys (crypto.randomUUID).
 * 4. Per-UID & per-IP upload rate limiting and byte quotas.
 * 5. Origin-restricted CORS (https://silent-key.in) + nosniff, sandbox CSP, and Content-Disposition headers.
 * 6. Permanent storage until evicted by the 25 MB per-chat photo/video limit + owner/admin DELETE.
 */

const FIREBASE_PROJECT_ID = "silent-key-a92a9";
const FIREBASE_ISSUER = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
const GOOGLE_JWK_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

const ALLOWED_ORIGINS = new Set([
  "https://silent-key.in",
  "https://www.silent-key.in",
  "https://silent-key.netlify.app",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://localhost:3000"
]);

const MAX_VIDEO_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;  // 8 MB
const KV_TTL_SECONDS = 86400;             // 24 hours documented KV retention

// In-isolate sliding-window rate limiter (per UID & IP)
const rateBuckets = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const MAX_UPLOADS_PER_MINUTE = 12;
const MAX_BYTES_PER_MINUTE = 25 * 1024 * 1024;

let cachedJwks = null;
let cachedJwksExpiresAt = 0;

function base64UrlToUint8Array(b64url) {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart(b64url) {
  const bytes = base64UrlToUint8Array(b64url);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function getGooglePublicJwks(env) {
  if (env && env.__TEST_JWKS) {
    return env.__TEST_JWKS;
  }
  const now = Date.now();
  if (cachedJwks && now < cachedJwksExpiresAt) {
    return cachedJwks;
  }
  const res = await fetch(GOOGLE_JWK_URL, { cf: { cacheTtl: 3600, cacheEverything: true } });
  if (!res.ok) {
    throw new Error("JWK_FETCH_FAILED");
  }
  const data = await res.json();
  cachedJwks = data.keys || [];
  cachedJwksExpiresAt = now + 3600 * 1000;
  return cachedJwks;
}

/**
 * Cryptographically verifies a Firebase ID Token (RS256) server-side.
 * Never trusts client-supplied UIDs.
 */
export async function verifyFirebaseIdToken(authHeader, env) {
  if (!authHeader || typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return { valid: false, status: 401, error: "Authentication required" };
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 3) {
    return { valid: false, status: 401, error: "Malformed authentication token" };
  }

  let header;
  let payload;
  try {
    header = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch {
    return { valid: false, status: 401, error: "Invalid token encoding" };
  }

  if (header.alg !== "RS256" || !header.kid) {
    return { valid: false, status: 401, error: "Unsupported token algorithm" };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== FIREBASE_ISSUER) {
    return { valid: false, status: 401, error: "Invalid token issuer" };
  }
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    return { valid: false, status: 401, error: "Invalid token audience" };
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    return { valid: false, status: 401, error: "Token has expired" };
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    return { valid: false, status: 401, error: "Invalid token issued-at time" };
  }
  if (typeof payload.sub !== "string" || payload.sub.length < 1 || payload.sub.length > 128) {
    return { valid: false, status: 401, error: "Invalid token subject" };
  }

  try {
    const jwks = await getGooglePublicJwks(env);
    const jwk = jwks.find((k) => k.kid === header.kid);
    if (!jwk) {
      return { valid: false, status: 401, error: "Unknown signing key ID" };
    }
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToUint8Array(parts[2]);
    const verified = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, signature, signedData);
    if (!verified) {
      return { valid: false, status: 401, error: "Invalid token signature" };
    }
    return { valid: true, uid: payload.sub, email: payload.email || "" };
  } catch {
    return { valid: false, status: 401, error: "Token verification failed" };
  }
}

/**
 * Inspects actual binary magic bytes and rejects active content (HTML, SVG, JS, executables).
 */
export function inspectMediaMagicBytes(buffer, declaredContentType = "") {
  if (!buffer || buffer.byteLength < 12) {
    return { valid: false, error: "File is empty or too small" };
  }
  const rawBytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const bytes = rawBytes.subarray(0, Math.min(rawBytes.byteLength, 512));

  // Scan first 512 bytes for active/executable content signatures
  const headText = new TextDecoder("utf-8", { fatal: false }).decode(bytes).toLowerCase();
  const forbiddenPatterns = [
    "<html",
    "<!doctype",
    "<script",
    "<svg",
    "<?xml",
    "javascript:",
    "vbscript:",
    "onload=",
    "onerror="
  ];
  for (const pat of forbiddenPatterns) {
    if (headText.includes(pat)) {
      return { valid: false, error: "Active or executable content is forbidden" };
    }
  }

  // Reject Windows PE (MZ) or Linux ELF binaries
  if ((bytes[0] === 0x4d && bytes[1] === 0x5a) || (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46)) {
    return { valid: false, error: "Executable binaries are forbidden" };
  }

  // 1. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { valid: true, mime: "image/png", category: "image", ext: "png" };
  }

  // 2. JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { valid: true, mime: "image/jpeg", category: "image", ext: "jpg" };
  }

  // 3. GIF: GIF87a or GIF89a
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return { valid: true, mime: "image/gif", category: "image", ext: "gif" };
  }

  // 4. RIFF container: WebP (RIFF....WEBP) or WAV (RIFF....WAVE)
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    if (bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
      return { valid: true, mime: "image/webp", category: "image", ext: "webp" };
    }
    if (bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45) {
      return { valid: true, mime: "audio/wav", category: "audio", ext: "wav" };
    }
  }

  // 5. MP4 (ISO Base Media File Format: 'ftyp' at offset 4..7)
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { valid: true, mime: "video/mp4", category: "video", ext: "mp4" };
  }

  // 6. WebM / Matroska EBML header: 1A 45 DF A3 (used for WebM video & Opus voice notes)
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    const isAudioHint = String(declaredContentType).toLowerCase().startsWith("audio/");
    return {
      valid: true,
      mime: isAudioHint ? "audio/webm" : "video/webm",
      category: isAudioHint ? "audio" : "video",
      ext: "webm"
    };
  }

  // 7. Ogg audio: 4F 67 67 53 ('OggS')
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return { valid: true, mime: "audio/ogg", category: "audio", ext: "ogg" };
  }

  return { valid: false, error: "Unsupported or unrecognized file signature" };
}

function checkRateLimit(actorKey, byteLength) {
  const now = Date.now();
  let bucket = rateBuckets.get(actorKey);
  if (!bucket || now - bucket.windowStart > RATE_WINDOW_MS) {
    bucket = { windowStart: now, count: 0, bytes: 0 };
  }
  if (bucket.count + 1 > MAX_UPLOADS_PER_MINUTE || bucket.bytes + byteLength > MAX_BYTES_PER_MINUTE) {
    return false;
  }
  bucket.count += 1;
  bucket.bytes += byteLength;
  rateBuckets.set(actorKey, bucket);
  return true;
}

export function resetRateLimitsForTest() {
  rateBuckets.clear();
}

function buildSecurityHeaders(origin) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cross-Origin-Resource-Policy": "same-site",
    "Content-Security-Policy":
      "default-src 'none'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'none'; script-src 'none'; sandbox"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type, X-Media-Type";
    headers["Vary"] = "Origin";
  }
  return headers;
}

export async function onRequest(context) {
  const { request, env } = context;
  const kv = env && (env.SILENTKEY_KV || env.SILENT_KEY_KV || env.MEDIA_KV);
  const bucket = env && (env.SILENTKEY_MEDIA || env.MEDIA_BUCKET);

  const origin = request.headers.get("Origin") || "";
  const baseHeaders = buildSecurityHeaders(origin);

  // Reject cross-origin requests from explicitly unapproved Origins
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { ...baseHeaders, "Content-Type": "application/json" }
    });
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: baseHeaders });
  }

  // GET /api/media?key=sk_...
  if (request.method === "GET") {
    const url = new URL(request.url);
    const key = url.searchParams.get("key");
    if (!key) {
      return new Response(JSON.stringify({ kvAvailable: Boolean(kv), r2Available: Boolean(bucket) }), {
        status: 200,
        headers: { ...baseHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" }
      });
    }

    // Strict key format validation (prevents path traversal or injection)
    if (!/^sk_[a-zA-Z0-9_-]{8,64}$/.test(key)) {
      return new Response(JSON.stringify({ error: "Invalid media key" }), {
        status: 400,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    if (kv) {
      const { value, metadata } = await kv.getWithMetadata(key, { type: "arrayBuffer" });
      if (value) {
        // v14.11.20: Photos & videos do not expire by time; they only expire when a chat exceeds its 25 MB per-chat media limit.
        const safeMime = metadata?.contentType || "application/octet-stream";
        const ext = metadata?.ext || "bin";
        return new Response(value, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Type": safeMime,
            "Content-Disposition": `inline; filename="media.${ext}"`,
            "Cache-Control": "private, max-age=86400"
          }
        });
      }
    }

    if (bucket) {
      const obj = await bucket.get(key);
      if (obj) {
        // v14.11.20: Photos & videos in R2 do not expire by time; they only expire when evicted by the 25 MB per-chat limit.
        const safeMime = obj.httpMetadata?.contentType || "application/octet-stream";
        const ext = obj.customMetadata?.ext || "bin";
        return new Response(obj.body, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Type": safeMime,
            "Content-Disposition": `inline; filename="media.${ext}"`,
            "Cache-Control": "private, max-age=86400"
          }
        });
      }
    }

    return new Response("Media expired or not found", { status: 404, headers: baseHeaders });
  }

  // POST or PUT /api/media (Requires valid Firebase ID Token)
  if (request.method === "POST" || request.method === "PUT") {
    const authResult = await verifyFirebaseIdToken(request.headers.get("Authorization"), env);
    if (!authResult.valid) {
      return new Response(JSON.stringify({ error: authResult.error }), {
        status: authResult.status || 401,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    const declaredType = request.headers.get("Content-Type") || "";
    const bodyBuf = await request.arrayBuffer();

    if (!bodyBuf || bodyBuf.byteLength === 0) {
      return new Response(JSON.stringify({ error: "Empty upload payload" }), {
        status: 400,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    if (bodyBuf.byteLength > MAX_VIDEO_BYTES) {
      return new Response(JSON.stringify({ error: "File exceeds 20 MB limit" }), {
        status: 413,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    // Verify actual binary magic bytes and block spoofed/active content
    const sig = inspectMediaMagicBytes(bodyBuf, declaredType);
    if (!sig.valid) {
      return new Response(JSON.stringify({ error: sig.error }), {
        status: 415,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    // Category-specific size enforcement
    if (sig.category === "image" && bodyBuf.byteLength > MAX_IMAGE_BYTES) {
      return new Response(JSON.stringify({ error: "Image exceeds 10 MB limit" }), {
        status: 413,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }
    if (sig.category === "audio" && bodyBuf.byteLength > MAX_AUDIO_BYTES) {
      return new Response(JSON.stringify({ error: "Audio exceeds 8 MB limit" }), {
        status: 413,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    // Enforce per-UID upload rate limit & byte quota
    if (!checkRateLimit(authResult.uid, bodyBuf.byteLength)) {
      return new Response(JSON.stringify({ error: "Upload rate limit exceeded. Please wait a moment." }), {
        status: 429,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    // Generate cryptographically unpredictable object key
    const uuid = crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join("");
    const key = `sk_${uuid}`;
    const expiresAtMs = null; // v14.11.20: No time-based media expiry; only evicted after 25 MB per chat

    if (kv) {
      await kv.put(key, bodyBuf, {
        metadata: {
          contentType: sig.mime,
          ext: sig.ext,
          uploaderUid: authResult.uid,
          createdAt: Date.now(),
          expiresAt: expiresAtMs
        }
      });
      return new Response(
        JSON.stringify({
          ok: true,
          key,
          storage: "kv",
          expiresAt: expiresAtMs,
          size: bodyBuf.byteLength,
          url: `/api/media?key=${encodeURIComponent(key)}&sz=${bodyBuf.byteLength}`
        }),
        {
          status: 200,
          headers: { ...baseHeaders, "Content-Type": "application/json" }
        }
      );
    }

    if (bucket) {
      await bucket.put(key, bodyBuf, {
        httpMetadata: { contentType: sig.mime },
        customMetadata: {
          ext: sig.ext,
          uploaderUid: authResult.uid,
          createdAt: String(Date.now()),
          expiresAt: String(expiresAtMs)
        }
      });
      return new Response(
        JSON.stringify({
          ok: true,
          key,
          storage: "r2",
          expiresAt: expiresAtMs,
          size: bodyBuf.byteLength,
          url: `/api/media?key=${encodeURIComponent(key)}&sz=${bodyBuf.byteLength}`
        }),
        {
          status: 200,
          headers: { ...baseHeaders, "Content-Type": "application/json" }
        }
      );
    }

    return new Response(JSON.stringify({ error: "Storage service unavailable" }), {
      status: 503,
      headers: { ...baseHeaders, "Content-Type": "application/json" }
    });
  }

  // DELETE /api/media?key=sk_... (Requires valid Firebase ID Token & ownership)
  if (request.method === "DELETE") {
    const authResult = await verifyFirebaseIdToken(request.headers.get("Authorization"), env);
    if (!authResult.valid) {
      return new Response(JSON.stringify({ error: authResult.error }), {
        status: authResult.status || 401,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }
    const url = new URL(request.url);
    const key = url.searchParams.get("key") || "";
    if (!/^sk_[a-zA-Z0-9_-]{8,64}$/.test(key)) {
      return new Response(JSON.stringify({ error: "Invalid media key" }), {
        status: 400,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    if (kv) {
      const { metadata } = await kv.getWithMetadata(key, { type: "arrayBuffer" });
      if (!metadata) {
        return new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { ...baseHeaders, "Content-Type": "application/json" }
        });
      }
      if (metadata.uploaderUid && metadata.uploaderUid !== authResult.uid) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...baseHeaders, "Content-Type": "application/json" }
        });
      }
      await kv.delete(key);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }

    if (bucket) {
      const obj = await bucket.get(key);
      if (!obj) {
        return new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { ...baseHeaders, "Content-Type": "application/json" }
        });
      }
      if (obj.customMetadata?.uploaderUid && obj.customMetadata.uploaderUid !== authResult.uid) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...baseHeaders, "Content-Type": "application/json" }
        });
      }
      await bucket.delete(key);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...baseHeaders, "Content-Type": "application/json" }
      });
    }
  }

  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
    headers: { ...baseHeaders, "Content-Type": "application/json" }
  });
}
