/**
 * Silent Key — Cloudflare Pages Function for Card-Free KV & R2 Ephemeral Media Storage (/api/media)
 * Supports:
 * 1. SILENTKEY_KV (Cloudflare Workers KV — 100% Card-Free, up to 25 MB per file, built-in 24h expirationTtl!)
 * 2. SILENTKEY_MEDIA (Cloudflare R2 — optional if activated)
 */

export async function onRequest(context) {
  const { request, env } = context;
  const kv = env && (env.SILENTKEY_KV || env.MEDIA_KV);
  const bucket = env && (env.SILENTKEY_MEDIA || env.MEDIA_BUCKET);

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Media-Type"
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method === "GET") {
    const url = new URL(request.url);
    const key = url.searchParams.get("key");
    if (!key) {
      return new Response(JSON.stringify({ kvAvailable: Boolean(kv), r2Available: Boolean(bucket) }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 1. Try Workers KV first (Card-Free!)
    if (kv) {
      const { value, metadata } = await kv.getWithMetadata(key, { type: "arrayBuffer" });
      if (value) {
        return new Response(value, {
          status: 200,
          headers: {
            ...corsHeaders,
            "Content-Type": metadata?.contentType || "application/octet-stream",
            "Cache-Control": "public, max-age=86400"
          }
        });
      }
    }

    // 2. Try R2 bucket if configured
    if (bucket) {
      const obj = await bucket.get(key);
      if (obj) {
        const headers = new Headers(corsHeaders);
        obj.writeHttpMetadata(headers);
        headers.set("Cache-Control", "public, max-age=86400");
        return new Response(obj.body, { status: 200, headers });
      }
    }

    return new Response("Media expired or not found", { status: 404, headers: corsHeaders });
  }

  if (request.method === "POST" || request.method === "PUT") {
    const contentType = request.headers.get("Content-Type") || "application/octet-stream";
    const bodyBuf = await request.arrayBuffer();
    if (bodyBuf.byteLength > 20 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "File exceeds 20 MB limit" }), {
        status: 413,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const rand = Math.random().toString(36).slice(2, 10);
    const key = `sk_${Date.now()}_${rand}`;

    // 1. Store in Workers KV (Card-Free, auto-deletes in 24 hours via expirationTtl: 86400!)
    if (kv) {
      await kv.put(key, bodyBuf, {
        expirationTtl: 86400,
        metadata: { contentType }
      });
      return new Response(JSON.stringify({ ok: true, key, storage: "kv", url: `/api/media?key=${encodeURIComponent(key)}` }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    // 2. Or store in R2 if bound
    if (bucket) {
      await bucket.put(key, bodyBuf, { httpMetadata: { contentType } });
      return new Response(JSON.stringify({ ok: true, key, storage: "r2", url: `/api/media?key=${encodeURIComponent(key)}` }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ error: "STORAGE_NOT_BOUND" }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }

  return new Response("Method not allowed", { status: 405, headers: corsHeaders });
}
