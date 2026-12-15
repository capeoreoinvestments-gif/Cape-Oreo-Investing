from pathlib import Path
import unittest


class PublicAccountFlowCopyTests(unittest.TestCase):
    def test_no_sample_or_illustrative_financial_mockups_are_public(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        for marker in ("SAMPLE ONLY", "ILLUSTRATIVE PORTFOLIO", "Sample portfolio", "Illustrative preview only"):
            self.assertNotIn(marker, bundle)
            self.assertNotIn(marker, homepage)

    def test_registration_copy_matches_email_verified_self_service_access(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        security_panel = Path("site/button-fix.js").read_text(encoding="utf-8")
        # The compatibility sanitizer intentionally contains the retired wording
        # as a match pattern; exclude that helper while checking rendered/default copy.
        start = bundle.index("function cleanAccountAccessCopy")
        end = bundle.index("function th(A)", start)
        rendered_bundle = bundle[:start] + bundle[end:]
        stale = ("wait for operator approval", "wait for the operator to approve the account",
                 "account access may also require operator approval",
                 "operator approval may be required before account access")
        for phrase in stale:
            self.assertNotIn(phrase, (rendered_bundle + homepage + security_panel).lower())
        self.assertIn("function cleanAccountAccessCopy", bundle)
        self.assertIn("New accounts do not require owner approval", bundle)
        self.assertIn("New accounts do not require owner approval", homepage)

    def test_portfolio_copy_does_not_claim_broker_holdings(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("No broker or exchange is connected.", bundle)
        self.assertIn('dashPortfolio:"Portfolio"', bundle)

    def test_registration_security_check_uses_accessible_inline_dialog(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("window.prompt(\"Security check:", bundle)
        self.assertIn('setAttribute("role","dialog")', bundle)
        self.assertIn('setAttribute("aria-modal","true")', bundle)
        self.assertIn('textContent=cj.question', bundle)

    def test_public_learning_content_uses_no_illustrative_portfolio_tag(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn('risk:"Illustrative example. Actual allocations may differ."', bundle)
        self.assertIn('risk:"Allocation weights can change as markets move."', bundle)

    def test_login_does_not_advertise_inert_remember_me_option(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn('checked:xn.remember', bundle)
        self.assertNotIn('remember:!1', bundle)
        self.assertNotIn('g.loginRemember', bundle)
        self.assertIn("your sign-in is stored for this browser tab only", bundle.lower())


if __name__ == "__main__":
    unittest.main()
