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
        stale = ("wait for operator approval", "wait for the operator to approve the account",
                 "Account access may also require operator approval",
                 "Operator approval may be required before account access")
        for phrase in stale:
            self.assertNotIn(phrase.lower(), (bundle + homepage + security_panel).lower())
        self.assertIn("New accounts do not require owner approval", bundle)
        self.assertIn("New accounts do not require owner approval", homepage)

    def test_portfolio_copy_does_not_claim_broker_holdings(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn("No broker or exchange is connected.", bundle)
        self.assertIn('dashPortfolio:"Portfolio"', bundle)


if __name__ == "__main__":
    unittest.main()
