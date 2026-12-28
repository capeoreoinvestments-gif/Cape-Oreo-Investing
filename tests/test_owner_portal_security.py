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
        self.assertIn("Secure, HttpOnly, SameSite cookies", source)
        self.assertNotIn("sessionStorage", source)



    def test_owner_api_uses_short_lived_signed_session_not_reusable_hash(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn('credentials:"same-origin"', source)
        self.assertIn('cache:"no-store"', source)
        self.assertIn('body:{ownerHash:pendingOwnerHash, otp:otp, scope:"owner"}', source)
        self.assertNotIn("sessionStorage", source)
        self.assertNotIn("ownerToken", source)
        self.assertNotIn('"X-Owner-Token"', source)
        self.assertNotIn('"X-Owner-Hash"', source)

    def test_expired_owner_session_is_cleared_and_gate_is_restored(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn('if(res.status === 401 && path !== "/api/owner/verify"', source)
        self.assertIn("renderGate();", source)
        self.assertIn('fetch(API + "/api/owner/session"', source)
        self.assertIn('credentials:"same-origin"', source)


    def test_owner_session_token_is_not_exposed_to_javascript_storage(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertNotIn("sessionStorage", source)
        self.assertNotIn("localStorage", source)
        self.assertIn('credentials:"same-origin"', source)
        self.assertIn('cache:"no-store"', source)
        self.assertIn("HttpOnly", source)

    def test_owner_portal_uses_same_origin_worker_api(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn("var API = window.location.origin;", source)
        self.assertNotIn("cape-oreo-backend-3.onrender.com", source)


    def test_main_help_hub_no_longer_has_legacy_owner_authentication(self):
        source = Path("site/upgrades.js").read_text(encoding="utf-8")
        self.assertNotIn("function ownerHash()", source)
        self.assertNotIn("X-Owner-Hash", source)
        self.assertNotIn("co-hub-owner-hash", source.replace("sessionStorage.removeItem(\"co-hub-owner-hash\")", ""))
        self.assertNotIn("/api/admin/overview?ownerHash=", source)
        self.assertNotIn("ownerHash:h", source)
        self.assertIn('href="/owner"', source)
        self.assertIn('href="/editor"', source)

    def test_owner_portal_html_escape_encodes_single_quotes(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn("replace(/'/g,\"&#39;\")", source)
        self.assertIn("data-email=", source)
        self.assertIn("esc(email)", source)

    def test_legacy_identity_verification_queue_is_absent_from_owner_portal(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertNotIn('"kyc"', source.lower())
        self.assertNotIn("KYC", source)
        self.assertNotIn("/api/kyc/", source)
        self.assertNotIn("pending_kyc", source)
        self.assertNotIn("identity_verification_enabled", source)

if __name__ == "__main__":
    unittest.main()
