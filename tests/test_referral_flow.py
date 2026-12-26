from pathlib import Path
import unittest


class ReferralFlowContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")

    def test_referral_page_reads_authenticated_backend_history(self):
        self.assertIn('"/api/referral/my"', self.source)
        self.assertIn('Authorization:"Bearer "+token', self.source)
        self.assertIn('Array.isArray(data.referrals)?data.referrals:[]', self.source)

    def test_referral_history_uses_backend_names_and_statuses(self):
        self.assertIn('referredName:String(row.name||"New user")', self.source)
        self.assertIn('status:row.status==="Active"?"Active":"Pending"', self.source)
        self.assertIn('children:e.referredName||"New user"', self.source)

    def test_registration_prevalidates_codes_with_the_backend_route(self):
        self.assertIn('"/api/referral/validate"', self.source)
        self.assertIn('referral_code:z,email:v', self.source)
        self.assertIn('referralCheck.json?.valid!==true', self.source)

    def test_registration_prefills_referral_code_from_shared_link(self):
        self.assertIn('new URLSearchParams(window.location.search).get("ref")', self.source)
        self.assertIn('referralCode:z||"NONE"', self.source)

    def test_referral_rewards_remain_inactive_and_zero(self):
        self.assertIn('earnings:0,pendingEarnings:0', self.source)
        self.assertIn('referralRewardsBody:"Referral rewards are currently inactive.', self.source)
        self.assertIn('referralStep3Title:"Rewards are not active"', self.source)

    def test_referral_history_refreshes_when_the_page_opens(self):
        self.assertIn('if(A==="referral")tf()', self.source)
        self.assertIn('[K?.email,A]', self.source)
    def test_removed_referral_state_is_not_referenced_after_refactor(self):
        import re
        self.assertIsNone(re.search(r"\\bjc\\b", self.source))
        self.assertIsNone(re.search(r"\\bjh\\b", self.source))
    def test_referral_loader_no_longer_reads_legacy_private_collections(self):
        start = self.source.index("tf=async()=>")
        end = self.source.index(",Qc=", start)
        loader = self.source[start:end]
        self.assertNotIn('collection:"cape-oreo-referrals"', self.source)
        self.assertNotIn('collection:"cape-oreo-transactions"', loader)
        self.assertNotIn("jc.filter(", loader)


if __name__ == "__main__":
    unittest.main()
