from pathlib import Path
import unittest


class WorkerPrivateRouteMiddlewareTests(unittest.TestCase):
    def test_private_paths_are_routed_through_worker_first(self):
        config = Path("wrangler.toml").read_text(encoding="utf-8")
        self.assertIn('main = "worker.js"', config)
        self.assertIn('binding = "ASSETS"', config)
        self.assertIn('run_worker_first = ["/editor.html*", "/owner.html*", "/owner.js*"]', config)

    def test_private_pages_are_not_cached_or_indexed(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn('"/editor.html"', worker)
        self.assertIn('"/owner.html"', worker)
        self.assertIn('"/owner.js"', worker)
        self.assertIn('headers.set("Cache-Control", "no-store")', worker)
        self.assertIn('headers.set("X-Robots-Tag", "noindex, nofollow")', worker)
        self.assertIn('headers.set("X-Frame-Options", "DENY")', worker)

    def test_private_route_paths_are_normalized_before_asset_lookup(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn('function resolvePrivatePath(pathname)', worker)
        self.assertIn('pathname.replace(/\\\\/+$, "") || "/"', worker)
        self.assertIn('assetUrl.pathname = privatePath', worker)
        self.assertIn('new Request(assetUrl, request)', worker)

    def test_editor_exception_keeps_framing_blocked(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        editor = worker.split("const EDITOR_POLICY = [", 1)[1].split("].join", 1)[0]
        self.assertIn("script-src 'self' 'unsafe-inline'", editor)
        self.assertIn("frame-ancestors 'none'", editor)

    def test_non_private_assets_use_static_asset_handler(self):
        worker = Path("worker.js").read_text(encoding="utf-8")
        self.assertIn("if (!PRIVATE_PATHS.has(pathname))", worker)
        self.assertIn("return env.ASSETS.fetch(request)", worker)


if __name__ == "__main__":
    unittest.main()
