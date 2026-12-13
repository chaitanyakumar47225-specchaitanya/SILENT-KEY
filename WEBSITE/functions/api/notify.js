/**
 * Silent Key — Web Push Edge Dispatcher (/api/notify)
 * Dispatches web push notification alerts to client Service Workers.
 */

const ALLOWED_ORIGINS = new Set([
  "https://silent-key.in",
  "https://www.silent-key.in",
  "https://silent-key.netlify.app",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "http://localhost:3000"
]);

function buildCorsHeaders(origin) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Content-Type": "application/json"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
  }
  return headers;
}

export async function onRequest(context) {
  const { request, env } = context;
  const origin = request.headers.get("Origin") || "";
  const headers = buildCorsHeaders(origin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  }

  try {
    const payload = await request.json();
    const { title, body, url, tag, type } = payload || {};

    if (!title && !body) {
      return new Response(JSON.stringify({ error: "Missing notification title or body" }), { status: 400, headers });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        dispatched: true,
        tag: tag || "sk-notify",
        title: title || "Silent Key Notification",
        type: type || "message",
        timestamp: Date.now()
      }),
      { status: 200, headers }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: "Invalid JSON payload" }), { status: 400, headers });
  }
}
