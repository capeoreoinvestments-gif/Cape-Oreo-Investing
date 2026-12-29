from pathlib import Path
import json
import unittest


class HighlightedCustomerCopyRemovalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        cls.index = Path("site/index.html").read_text(encoding="utf-8")
        cls.editor = Path("site/editor.js").read_text(encoding="utf-8")
        cls.defaults = json.loads(Path("site/editor-defaults.json").read_text(encoding="utf-8"))
        cls.worker = Path("site/sw.js").read_text(encoding="utf-8")

    def test_contact_notice_is_removed_but_ticket_submission_remains(self):
        self.assertNotIn("Email notification depends on support mail configuration", self.bundle)
        self.assertNotIn("Your message was saved as a support ticket", self.bundle)
        self.assertIn('An(capeApiBase(),"/api/contact"', self.bundle)
        self.assertIn('q("Support ticket recorded.")', self.bundle)
        self.assertIn('children:sv?"Saving…":"Send Message →"', self.bundle)

    def test_login_session_note_is_removed_but_auth_controls_remain(self):
        self.assertNotIn("Your sign-in can remain active for up to 14 days in this tab", self.bundle)
        self.assertIn("async function capeCloudLogin", self.bundle)
        self.assertIn("Sign In →", self.bundle)
        self.assertIn("Forgot password?", self.bundle)
        self.assertIn("Resend verification email", self.bundle)

    def test_tier_advisory_panel_is_removed_but_tier_selection_remains(self):
        self.assertNotIn("From your dashboard, you can view your balances", self.bundle)
        self.assertNotIn("tierExplainerBody", self.bundle)
        self.assertNotIn("plansTierExplainerBody", self.bundle)
        self.assertNotIn("plansTierExplainerBody", self.defaults)
        self.assertIn('children:X.tierExplainerTitle||"What your tier unlocks"', self.bundle)
        self.assertIn('children:X.tierExplainerIntro||"Selecting a tier opens you up to opportunities', self.bundle)
        self.assertIn('onClick:()=>jo(e.name,e.min)', self.bundle)

    def test_about_wallet_advisory_panel_is_removed_but_feature_cards_remain(self):
        self.assertNotIn("Use your signed-in dashboard to view current digital-asset receiving addresses", self.bundle)
        self.assertNotIn("Always choose the exact asset and network shown.", self.bundle)
        self.assertIn('children:"03 • SUPPORT"', self.bundle)
        self.assertIn('children:"04 • RISK"', self.bundle)
        self.assertIn('children:"Controlled Exposure"', self.bundle)

    def test_public_receipt_status_badge_is_removed_but_receipt_details_remain(self):
        start = self.bundle.index('Fc.map((e,o)=>{let c=o+1;return f("a"')
        end = self.bundle.index('X.showReferral&&', start)
        renderer = self.bundle[start:end]
        self.assertNotIn('children:e.status', renderer)
        self.assertIn('"HISTORICAL PAYOUT #"', renderer)
        self.assertIn('eA(e.amount)', renderer)
        self.assertIn('children:e.url', renderer)
        self.assertIn('Open receipt reference →', renderer)

    def test_footer_subtitle_is_removed_but_brand_and_contact_remain(self):
        self.assertNotIn("Market information and account tools.", self.bundle)
        self.assertNotIn("Market information and account tools.", self.index)
        self.assertNotIn("Market information and account tools.", self.defaults.values())
        self.assertNotIn("footerAbout", self.bundle)
        self.assertNotIn("footerAbout", self.editor)
        self.assertIn('children:X.siteName', self.bundle)
        self.assertIn('children:X.tagline', self.bundle)
        self.assertIn('href:`mailto:${X.contactEmail}`', self.bundle)
        self.assertIn('capeoreoinvestments@gmail.com', self.index)

    def test_removed_editor_fields_and_cache_versions_are_updated(self):
        self.assertNotIn('plansTierExplainerBody', self.editor)
        self.assertNotIn('footerAbout', self.editor)
        self.assertIn("const CACHE = 'cape-oreo-v79-shell';", self.worker)
        self.assertIn('cape-inline-1.js?v=20261229-remove-highlighted-copy-v1', self.index)
        self.assertIn('cape-inline-1.js?v=20261229-remove-highlighted-copy-v1', self.worker)


if __name__ == "__main__":
    unittest.main()
