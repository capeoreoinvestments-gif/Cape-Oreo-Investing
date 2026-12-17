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

    def test_non_private_assets_use_static_asset_handler(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn("if (!privatePath)", worker)
        self.assertIn("return env.ASSETS.fetch(request)", worker)
        self.assertNotIn("X-Cape-Oreo-Worker", worker)
        self.assertNotIn("X-Cape-Oreo-Route-Debug", worker)


if __name__ == "__main__":
    unittest.main()
