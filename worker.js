const OWNER_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self' https://cape-oreo-backend-3.onrender.com",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://cape-oreo-backend-3.onrender.com",
  "frame-ancestors 'none'"
].join("; ");

const BACKEND_ORIGIN = "https://cape-oreo-backend-3.onrender.com";
const BACKEND_TRUSTED_ORIGIN = "https://1investor.capeoreoinvestments.workers.dev";


const FOREX_FACTORY_CALENDAR_EXPORT = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";

async function handleForexFactoryCalendar(request, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  const origin = request.headers.get("Origin");
  const fetchSite = (request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
  if ((origin && origin !== url.origin) || fetchSite === "cross-site") {
    return new Response(JSON.stringify({ ok: false, error: "Cross-origin requests are not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Vary": "Origin" }
    });
  }

  const cacheUrl = new URL("/__internal/forex-factory-calendar-v1", url.origin);
  const cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
  let cached = null;
  try {
    cached = await caches.default.match(cacheKey);
  } catch (cacheError) {
    console.error("Forex Factory calendar cache read failed", String(cacheError && cacheError.message || cacheError));
  }
  if (cached) {
    const headers = new Headers(cached.headers);
    headers.set("Cache-Control", "no-store");
    headers.set("X-Calendar-Cache", "HIT");
    return new Response(request.method === "HEAD" ? null : cached.body, { status: cached.status, headers });
  }

  let failureStage = "upstream-fetch";
  let retryAfter = "300";
  try {
    // Forex Factory refreshes this public weekly export hourly. Cache each
    // successful response at the edge for one hour so page views do not
    // repeatedly hit the provider's strict request limit.
    const upstream = await fetch(FOREX_FACTORY_CALENDAR_EXPORT, {
      headers: { "Accept": "application/json" },
      cf: { cacheTtl: 3600, cacheEverything: true }
    });
    if (!upstream.ok) {
      failureStage = "upstream-http-" + upstream.status;
      if (upstream.status === 429) {
        retryAfter = upstream.headers.get("Retry-After") || "300";
      }
      throw new Error("Forex Factory weekly export returned " + upstream.status);
    }
    failureStage = "upstream-json";
    const rows = await upstream.json();
    if (!Array.isArray(rows)) {
      failureStage = "invalid-json-shape";
      throw new Error("Forex Factory export did not return an event list");
    }
    failureStage = "normalize-events";
    const events = rows.map((row) => ({
      title: String(row && row.title || "").slice(0, 220),
      currency: String(row && (row.country || row.currency) || "").slice(0, 8).toUpperCase(),
      date: String(row && row.date || ""),
      impact: String(row && row.impact || "Other").slice(0, 24),
      actual: String(row && row.actual || "").slice(0, 48),
      forecast: String(row && row.forecast || "").slice(0, 48),
      previous: String(row && row.previous || "").slice(0, 48)
    })).filter((event) => event.title && Number.isFinite(Date.parse(event.date)))
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
      .slice(0, 300);

    failureStage = "serialize-response";
    const body = JSON.stringify({
      ok: true,
      source: "Forex Factory weekly export",
      updatedAt: new Date().toISOString(),
      events
    });
    const stored = new Response(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff"
      }
    });
    let cacheStored = false;
    try {
      await caches.default.put(cacheKey, stored.clone());
      cacheStored = true;
    } catch (cacheError) {
      console.error("Forex Factory calendar cache write failed", String(cacheError && cacheError.message || cacheError));
    }
    const headers = new Headers(stored.headers);
    headers.set("Cache-Control", "no-store");
    headers.set("X-Calendar-Cache", cacheStored ? "MISS" : "BYPASS");
    return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
  } catch (error) {
    console.error("Forex Factory calendar request failed at", failureStage, String(error && error.message || error));
    return new Response(JSON.stringify({
      ok: false,
      error: "The Forex Factory weekly calendar feed is temporarily rate-limited or unavailable. Please open the full calendar for the latest schedule."
    }), {
      status: 503,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": retryAfter,
        "X-Calendar-Failure": failureStage,
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
}

async function proxyApiRequest(request, url) {
  const method = request.method.toUpperCase();
  if (!["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"].includes(method)) {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Allow": "GET, HEAD, POST, PUT, DELETE, OPTIONS", "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }

  // Only same-origin browser requests may use this proxy. This keeps the
  // backend's exact Origin allowlist meaningful while avoiding direct
  // cross-site browser requests from Safari/other privacy configurations.
  const requestOrigin = request.headers.get("Origin");
  const fetchSite = (request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
  if ((requestOrigin && requestOrigin !== url.origin) ||
      fetchSite === "cross-site" ||
      (!requestOrigin && method !== "GET" && method !== "HEAD" && fetchSite !== "same-origin")) {
    return new Response(JSON.stringify({ ok: false, error: "Cross-origin API requests are not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Vary": "Origin" }
    });
  }

  const upstreamUrl = new URL(url.pathname + url.search, BACKEND_ORIGIN);
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  headers.delete("host");
  headers.delete("transfer-encoding");
  // This header is set by the Worker after it has verified the browser request
  // is same-origin. The backend still checks this exact trusted frontend origin.
  headers.set("Origin", BACKEND_TRUSTED_ORIGIN);
  headers.set("Cache-Control", "no-store");

  let body;
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const declaredLength = Number(headers.get("Content-Length") || 0);
    if (declaredLength > 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "Request body too large" }), {
        status: 413,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
      });
    }
    body = await request.arrayBuffer();
    if (body.byteLength > 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "Request body too large" }), {
        status: 413,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
      });
    }
  }

  const upstreamRequest = new Request(upstreamUrl.toString(), {
    method,
    headers,
    body,
    redirect: "manual"
  });
  try {
    const upstream = await fetch(upstreamRequest);
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set("Cache-Control", "no-store");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
    responseHeaders.delete("Set-Cookie");
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Account service is temporarily unavailable. Please try again." }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
    });
  }
}

const EDITOR_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://cape-oreo-backend-3.onrender.com",
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://cape-oreo-backend-3.onrender.com",
  "frame-ancestors 'none'"
].join("; ");

const PRIVATE_PATHS = new Map([
  // Cloudflare's static-asset HTML handling can present /file.html to the
  // Worker as /file. Keep the canonical private-page identity for policy selection.
  ["/editor", "/editor.html"],
  ["/editor.html", "/editor.html"],
  ["/owner", "/owner.html"],
  ["/owner.html", "/owner.html"],
  ["/owner.js", "/owner.js"],
  ["/editor.js", "/editor.js"],
  ["/verify-email", "/verify-email.html"],
  ["/verify-email.html", "/verify-email.html"],
  ["/reset-password", "/reset-password.html"],
  ["/reset-password.html", "/reset-password.html"]
]);

function resolvePrivatePath(pathname) {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  return PRIVATE_PATHS.get(normalizedPath) || null;
}

function addPrivateHeaders(response, pathname) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  headers.set("Strict-Transport-Security", "max-age=31536000");
  headers.set("X-Permitted-Cross-Domain-Policies", "none");

  if (pathname === "/editor.html") {
    // The editor now loads a same-origin external script and uses delegated
    // handlers; keep this route on the strict script-src/self policy.
    headers.set("Content-Security-Policy", EDITOR_POLICY);
  } else if (pathname === "/owner.html" || pathname === "/verify-email.html" || pathname === "/reset-password.html") {
    // One-time account-action links must not be cached, indexed, or framed.
    headers.set("Content-Security-Policy", OWNER_POLICY);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === "/api/market/economic-calendar") {
      return handleForexFactoryCalendar(request, url);
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return proxyApiRequest(request, url);
    }

    const privatePath = resolvePrivatePath(pathname);
    if (!privatePath) {
      return env.ASSETS.fetch(request);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {
        status: 405,
        headers: {
          "Allow": "GET, HEAD",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }

    const assetUrl = new URL(request.url);
    // Fetch HTML assets via their extensionless URL. The Assets binding
    // redirects /editor.html to /editor, so fetching the .html path here
    // would create a redirect loop through this Worker.
    assetUrl.pathname = privatePath.endsWith(".html")
      ? privatePath.slice(0, -".html".length)
      : privatePath;
    const assetRequest = assetUrl.pathname === pathname
      ? request
      : new Request(assetUrl, request);
    const assetResponse = await env.ASSETS.fetch(assetRequest);
    return addPrivateHeaders(assetResponse, privatePath);
  }
};
