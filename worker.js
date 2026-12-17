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
