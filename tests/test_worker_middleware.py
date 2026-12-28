from pathlib import Path
import unittest


class WorkerPrivateRouteMiddlewareTests(unittest.TestCase):
    def test_worker_runs_before_static_asset_delivery(self):
        config = Path("wrangler.toml").read_text(encoding="utf-8")
        self.assertIn('main = "worker.js"', config)
        self.assertIn('directory = "./site"', config)
        self.assertIn('binding = "ASSETS"', config)
        self.assertIn("run_worker_first = true", config)

    def test_private_pages_are_not_cached_or_indexed(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn('["/editor", "/editor.html"]', worker)
        self.assertIn('["/editor.html", "/editor.html"]', worker)
        self.assertIn('["/owner", "/owner.html"]', worker)
        self.assertIn('["/owner.html", "/owner.html"]', worker)
        self.assertIn('["/owner.js", "/owner.js"]', worker)
        self.assertIn('["/editor.js", "/editor.js"]', worker)
        self.assertIn('["/verify-email", "/verify-email.html"]', worker)
        self.assertIn('["/verify-email.html", "/verify-email.html"]', worker)
        self.assertIn('["/reset-password", "/reset-password.html"]', worker)
        self.assertIn('["/reset-password.html", "/reset-password.html"]', worker)
        self.assertIn("PRIVATE_PATHS.get(normalizedPath)", worker)
        self.assertIn('headers.set("Cache-Control", "no-store")', worker)
        self.assertIn('headers.set("X-Robots-Tag", "noindex, nofollow")', worker)
        self.assertIn('headers.set("X-Frame-Options", "DENY")', worker)

    def test_private_route_paths_are_normalized_before_asset_lookup(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn('function resolvePrivatePath(pathname)', worker)
        self.assertIn(r'pathname.replace(/\/+$/, "") || "/"', worker)
        self.assertIn('privatePath.slice(0, -".html".length)', worker)
        self.assertIn('assetUrl.pathname = privatePath.endsWith(".html")', worker)
        self.assertIn('new Request(assetUrl, request)', worker)
        self.assertIn("redirect loop through this Worker", worker)

    def test_editor_exception_keeps_framing_blocked(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        editor = worker.split("const EDITOR_POLICY = [", 1)[1].split("].join", 1)[0]
        self.assertIn("script-src 'self'", editor)
        self.assertIn("script-src-attr 'none'", editor)
        self.assertNotIn("script-src 'self' 'unsafe-inline'", editor)
        self.assertIn("frame-ancestors 'none'", editor)

    def test_account_action_pages_get_strict_private_headers(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn('pathname === "/verify-email.html"', worker)
        self.assertIn('pathname === "/reset-password.html"', worker)
        self.assertIn('headers.set("Content-Security-Policy", OWNER_POLICY)', worker)
        self.assertIn("frame-ancestors 'none'", worker)
        self.assertIn('headers.set("Cache-Control", "no-store")', worker)
        self.assertIn('headers.set("X-Frame-Options", "DENY")', worker)

    def test_api_proxy_forwards_only_scoped_httponly_session_cookies(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn("const allowedCookies = (request.headers.get(\"Cookie\") || \"\")", worker)
        self.assertIn("filter((part) => /^__Host-cape-oreo-(owner|editor)=/.test(part))", worker)
        self.assertIn('if (allowedCookies.length) headers.set("Cookie", allowedCookies.join("; "));', worker)
        self.assertIn('responseHeaders.delete("Set-Cookie");', worker)
        self.assertIn('responseHeaders.set("Set-Cookie", upstreamSetCookie);', worker)
        self.assertIn("/^__Host-cape-oreo-(owner|editor)=/.test(upstreamSetCookie)", worker)

    def test_non_private_assets_use_static_asset_handler(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn("if (!privatePath)", worker)
        self.assertIn("return env.ASSETS.fetch(request)", worker)
        self.assertNotIn("X-Cape-Oreo-Worker", worker)
        self.assertNotIn("X-Cape-Oreo-Route-Debug", worker)


if __name__ == "__main__":
    unittest.main()
