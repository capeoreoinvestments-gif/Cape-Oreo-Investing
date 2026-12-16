from pathlib import Path
import unittest


class OwnerPortalSecurityTests(unittest.TestCase):
    def test_analytics_values_are_html_escaped_before_inner_html(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn('esc(JSON.stringify(a.by_event||[]))', source)
        self.assertIn('esc(JSON.stringify(a.by_page||[]))', source)
        self.assertNotIn('"<br>By event: " + JSON.stringify(a.by_event||[])', source)
        self.assertNotIn('"<br>By page: " + JSON.stringify(a.by_page||[])', source)

    def test_owner_user_controls_support_status_changes_and_permanent_deletion(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn('value="Deactivated">Deactivated', source)
        self.assertIn("co-u-status", source)
        self.assertIn("data-status=", source)
        self.assertIn("/api/registration/status", source)
        self.assertIn("/api/admin/account/delete", source)
        self.assertIn('confirmEmail:email', source)
        self.assertIn("Existing sessions have been revoked.", source)

    def test_permanent_account_deletion_requires_an_accessible_exact_email_confirmation(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn("function confirmPermanentUserDeletion(email)", source)
        self.assertIn('setAttribute("role","dialog")', source)
        self.assertIn('setAttribute("aria-modal","true")', source)
        self.assertIn('input.value.trim().toLowerCase()===String(email).trim().toLowerCase()', source)
        self.assertIn("This action cannot be undone.", source)

    def test_owner_session_documentation_matches_signed_session_storage(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn("a short-lived signed owner session token is held in sessionStorage", source)
        self.assertNotIn("only the session hash is held in sessionStorage", source)



    def test_owner_portal_html_escape_encodes_single_quotes(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn("replace(/'/g,\\"&#39;\\")", source)
        self.assertIn("data-email=", source)
        self.assertIn("esc(email)", source)

if __name__ == "__main__":
    unittest.main()
