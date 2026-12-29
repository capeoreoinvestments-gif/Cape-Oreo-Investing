from pathlib import Path
import unittest


class OwnerWelcomeEmailUiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = (Path(__file__).resolve().parents[1] / "site" / "owner.js").read_text(encoding="utf-8")

    def test_owner_portal_has_four_named_welcome_email_styles(self):
        self.assertIn('name:"Signature Gold"', self.source)
        self.assertIn('name:"Institutional Blue"', self.source)
        self.assertIn('name:"Warm Neutral"', self.source)
        self.assertIn('name:"Future Capital"', self.source)
        self.assertIn('id:"future-capital"', self.source)
        self.assertIn('Choose one of the four designs below.', self.source)
        self.assertIn('["welcome-email","Welcome Email"]', self.source)

    def test_future_capital_email_art_assets_are_in_the_production_site_bundle(self):
        assets = Path(__file__).resolve().parents[1] / "site" / "assets"
        for filename in ["cape-oreo-site-mark.png", "welcome-global-globe-email.png", "welcome-cyan-wave.png", "welcome-icon-investments.png", "welcome-icon-performance.png", "welcome-icon-security.png"]:
            self.assertTrue((assets / filename).is_file(), filename)
            self.assertGreater((assets / filename).stat().st_size, 500, filename)
        mark_svg = (assets / "cape-oreo-site-mark.svg").read_text(encoding="utf-8")
        self.assertIn("#FFD700", mark_svg)
        self.assertIn("#FF2E93", mark_svg)
        self.assertIn("#020617", mark_svg)

    def test_owner_portal_previews_and_activates_selected_style(self):
        self.assertIn('/api/owner/welcome-email/preview?template_id=', self.source)
        self.assertIn('class=\'co-welcome-activate\'', self.source)
        self.assertIn('active:true', self.source)
        self.assertIn("First sign-in welcome email", self.source)
        self.assertIn('id:"future-capital",name:"Future Capital"', self.source)
        self.assertIn('welcomeSettings.template_id || "future-capital"', self.source)
        self.assertIn("verifies their email address and completes their first successful sign-in", self.source)
        self.assertNotIn("sent to new users after registration", self.source)
        self.assertIn('Welcome email is currently inactive', self.source)


if __name__ == "__main__":
    unittest.main()
