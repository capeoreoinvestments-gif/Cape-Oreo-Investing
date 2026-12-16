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

const EDITOR_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "script-src-attr 'unsafe-inline'",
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
  // Worker as /file. Match both URL forms and always fetch the canonical file.
  ["/editor", "/editor.html"],
  ["/editor.html", "/editor.html"],
  ["/owner", "/owner.html"],
  ["/owner.html", "/owner.html"],
  ["/owner.js", "/owner.js"]
]);

function resolvePrivatePath(pathname) {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  return PRIVATE_PATHS.get(normalizedPath) || null;
}

function addPrivateHeaders(response, pathname) {
  const headers = new Headers(response.headers);
  headers.set("X-Cape-Oreo-Worker", "active");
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
    // The legacy Visual Editor uses inline scripts and inline event handlers.
    // This exception keeps its current controls working but still blocks framing.
    headers.set("Content-Security-Policy", EDITOR_POLICY);
  } else if (pathname === "/owner.html") {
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

    const privatePath = resolvePrivatePath(pathname);
    if (!privatePath) {
      const assetResponse = await env.ASSETS.fetch(request);
      const headers = new Headers(assetResponse.headers);
      headers.set("X-Cape-Oreo-Worker", "active");
      headers.set("X-Cape-Oreo-Route-Debug", `${pathname}|${privatePath || "public"}`);
      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers
      });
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
    const privateResponse = addPrivateHeaders(assetResponse, privatePath);
    const privateHeaders = new Headers(privateResponse.headers);
    privateHeaders.set("X-Cape-Oreo-Route-Debug", `${pathname}|${privatePath}`);
    return new Response(privateResponse.body, {
      status: privateResponse.status,
      statusText: privateResponse.statusText,
      headers: privateHeaders
    });
  }
};
