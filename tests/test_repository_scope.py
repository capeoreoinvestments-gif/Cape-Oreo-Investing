from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]


class RepositoryScopeTests(unittest.TestCase):
    def test_required_1investor_site_files_remain(self):
        required = (
            "README.md",
            "wrangler.toml",
            "site/index.html",
            "site/_headers",
            "site/sw.js",
            "site/owner.html",
            "site/owner.js",
            "site/editor.html",
            "site/js/cape-inline-0.js",
            "site/js/cape-inline-1.js",
            "site/js/verify-email.js",
            "site/js/reset-password.js",
            "tests/test_owner_portal_security.py",
            "tests/test_public_site_account_flow.py",
        )
        for name in required:
            with self.subTest(path=name):
                self.assertTrue((ROOT / name).is_file(), f"Required 1investor file missing: {name}")

    def test_unrelated_11investor_kyc_paths_are_removed(self):
        removed = (
            "wrangler.11investor.toml",
            "DEPLOYMENT_11INVESTOR.md",
            "API.md",
            "PRODUCTION_READINESS.md",
            "SECURITY_REVIEW.md",
            "SELF_CUSTODY_RUNBOOK.md",
            "package.json",
            "tsconfig.json",
            "public",
            "src",
            "test",
            "migrations",
            ".github/workflows/kyc-security-checks.yml",
            ".github/workflows/worker-bundle.yml",
            "tests/test_kyc_portal_security.py",
        )
        for name in removed:
            with self.subTest(path=name):
                self.assertFalse((ROOT / name).exists(), f"Unrelated project path remains: {name}")

    def test_production_worker_still_targets_1investor_static_site(self):
        config = (ROOT / "wrangler.toml").read_text(encoding="utf-8")
        self.assertIn('name = "1investor"', config)
        self.assertIn('directory = "./site"', config)
        self.assertNotIn("11investor", config)

    def test_readme_describes_only_the_1investor_project(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn("Cape Oreo Investing — 1investor", readme)
        self.assertIn("https://1investor.capeoreoinvestments.workers.dev/", readme)
        self.assertNotIn("11investor", readme)
        self.assertNotIn("Cape Oreo Securities and Crypto", readme)
        self.assertNotIn("identity-verification", readme.lower())
        self.assertNotIn("kyc", readme.lower())


if __name__ == "__main__":
    unittest.main()
