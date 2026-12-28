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


const FXTRUSTS_CALENDAR_API = "https://fxtrusts.com/api/v1/economic-calendar";

function coCalendarDate(offsetDays) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

async function handleEconomicCalendar(request, url) {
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

  const cache = caches.default;
  const freshKey = new Request(new URL("/__internal/economic-calendar-fxtrusts-v3", url.origin).toString());
  const staleKey = new Request(new URL("/__internal/economic-calendar-fxtrusts-v3-stale", url.origin).toString());
  let staleResponse = null;
  try {
    const fresh = await cache.match(freshKey);
    if (fresh) {
      const headers = new Headers(fresh.headers);
      headers.set("Cache-Control", "no-store");
      headers.set("X-Calendar-Cache", "HIT");
      return new Response(request.method === "HEAD" ? null : fresh.body, { status: fresh.status, headers });
    }
    staleResponse = await cache.match(staleKey);
  } catch (cacheError) {
    console.error("Economic calendar cache read failed", String(cacheError && cacheError.message || cacheError));
  }

  let retryAfter = "300";
  let failureStage = "upstream-fetch";
  try {
    const from = coCalendarDate(0);
    const to = coCalendarDate(14);
    const loadImpact = async (impact) => {
      const endpoint = new URL(FXTRUSTS_CALENDAR_API);
      endpoint.searchParams.set("from", from);
      endpoint.searchParams.set("to", to);
      endpoint.searchParams.set("impact", impact);
      endpoint.searchParams.set("limit", "100");
      const response = await fetch(endpoint.toString(), {
        headers: { "Accept": "application/json" },
        cf: { cacheTtl: 900, cacheEverything: true }
      });
      if (!response.ok) {
        const error = new Error("FxTrusts calendar returned HTTP " + response.status);
        error.status = response.status;
        error.retryAfter = response.headers.get("Retry-After") || "";
        throw error;
      }
      const payload = await response.json();
      if (!payload || payload.ok === false || !Array.isArray(payload.events)) {
        throw new Error("FxTrusts calendar returned an invalid event list");
      }
      return payload;
    };

    failureStage = "upstream-events";
    const results = await Promise.allSettled([loadImpact("high"), loadImpact("medium"), loadImpact("low")]);
    const successful = results.filter((result) => result.status === "fulfilled").map((result) => result.value);
    const failures = results.filter((result) => result.status === "rejected").map((result) => result.reason);
    for (const error of failures) {
      if (error && error.retryAfter) retryAfter = error.retryAfter;
    }
    if (!successful.length) {
      const status = failures.find((error) => error && error.status)?.status;
      failureStage = status ? "upstream-http-" + status : "upstream-unavailable";
      throw new Error(failures.map((error) => String(error && error.message || error)).join("; ") || "Calendar provider unavailable");
    }

    failureStage = "normalize-events";
    const eventsById = new Map();
    for (const payload of successful) {
      for (const row of payload.events) {
        const title = String(row && (row.title || row.name) || "").trim().slice(0, 220);
        const date = String(row && (row.date || row.announcement_date) || "").slice(0, 32);
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const currency = String(row && (row.currency || row.currencyCode) || "").slice(0, 8).toUpperCase();
        const impact = String(row && row.impact || "").toLowerCase();
        const id = String(row && (row.id || row.releaseId) || [date, currency, title].join("|")).slice(0, 180);
        eventsById.set(id, {
          id,
          title,
          date,
          currency,
          impact: ["high", "medium", "low"].includes(impact) ? impact : "Other",
          category: String(row && row.category || "macro").slice(0, 40),
          source: String(row && row.source || "Official release schedule").slice(0, 100),
          lastUpdated: String(row && row.lastUpdated || "").slice(0, 48)
        });
      }
    }
    const impactRank = { high: 0, medium: 1, low: 2, other: 3 };
    const events = Array.from(eventsById.values()).sort((a, b) =>
      a.date.localeCompare(b.date) ||
      (impactRank[a.impact] ?? 2) - (impactRank[b.impact] ?? 2) ||
      a.title.localeCompare(b.title)
    ).slice(0, 200);
    const updatedValues = successful.map((payload) => payload.updatedAt).filter(Boolean).sort();
    const attribution = Array.from(new Set(successful.map((payload) => payload.attribution).filter(Boolean))).join(" ");
    const partial = successful.length < 3;
    const body = JSON.stringify({
      ok: true,
      source: "FxTrusts public economic calendar",
      attribution: attribution || "Release schedule aggregated from FRED and U.S. Treasury by FxTrusts.",
      updatedAt: updatedValues[updatedValues.length - 1] || new Date().toISOString(),
      partial,
      retryAfter: partial ? retryAfter : null,
      events
    });
    const freshTtl = partial ? 60 : 900;
    const stored = new Response(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=" + freshTtl,
        "X-Content-Type-Options": "nosniff"
      }
    });
    const staleStored = new Response(body, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff"
      }
    });
    let cacheStored = false;
    try {
      await Promise.all([cache.put(freshKey, stored.clone()), cache.put(staleKey, staleStored)]);
      cacheStored = true;
    } catch (cacheError) {
      console.error("Economic calendar cache write failed", String(cacheError && cacheError.message || cacheError));
    }
    const headers = new Headers(stored.headers);
    headers.set("Cache-Control", "no-store");
    headers.set("X-Calendar-Cache", cacheStored ? "MISS" : "BYPASS");
    if (partial) headers.set("Retry-After", retryAfter);
    return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
  } catch (error) {
    console.error("Economic calendar request failed at", failureStage, String(error && error.message || error));
    if (staleResponse) {
      try {
        const payload = await staleResponse.json();
        payload.stale = true;
        payload.partial = true;
        payload.retryAfter = retryAfter;
        const body = JSON.stringify(payload);
        return new Response(request.method === "HEAD" ? null : body, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Calendar-Cache": "STALE",
            "Retry-After": retryAfter,
            "X-Content-Type-Options": "nosniff"
          }
        });
      } catch (staleError) {
        console.error("Economic calendar stale cache could not be read", String(staleError && staleError.message || staleError));
      }
    }
    return new Response(JSON.stringify({
      ok: false,
      error: "Economic calendar data is temporarily unavailable. Please retry shortly."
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
  // Only the two short-lived, HttpOnly app session cookies may cross the
  // Worker-to-Render boundary. Never forward unrelated browser cookies.
  const allowedCookies = (request.headers.get("Cookie") || "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => /^__Host-cape-oreo-(owner|editor)=/.test(part));
  if (allowedCookies.length) headers.set("Cookie", allowedCookies.join("; "));
  else headers.delete("cookie");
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
    const upstreamSetCookie = upstream.headers.get("Set-Cookie");
    responseHeaders.delete("Set-Cookie");
    if (upstreamSetCookie && /^__Host-cape-oreo-(owner|editor)=/.test(upstreamSetCookie)) {
      responseHeaders.set("Set-Cookie", upstreamSetCookie);
    }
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
      return handleEconomicCalendar(request, url);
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
