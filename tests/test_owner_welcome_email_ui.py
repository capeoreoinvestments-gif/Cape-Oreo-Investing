from pathlib import Path
import unittest


class OwnerWelcomeEmailUiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = (Path(__file__).resolve().parents[1] / "site" / "owner.js").read_text(encoding="utf-8")

    def test_owner_portal_has_three_named_welcome_email_styles(self):
        self.assertIn('name:"Signature Gold"', self.source)
        self.assertIn('name:"Institutional Blue"', self.source)
        self.assertIn('name:"Warm Neutral"', self.source)
        self.assertIn('["welcome-email","Welcome Email"]', self.source)

    def test_owner_portal_previews_and_activates_selected_style(self):
        self.assertIn('/api/owner/welcome-email/preview?template_id=', self.source)
        self.assertIn('class=\'co-welcome-activate\'', self.source)
        self.assertIn('active:true', self.source)
        self.assertIn("First sign-in welcome email", self.source)
        self.assertIn("verifies their email address and completes their first successful sign-in", self.source)
        self.assertNotIn("sent to new users after registration", self.source)
        self.assertIn('Welcome email is currently inactive', self.source)


if __name__ == "__main__":
    unittest.main()
