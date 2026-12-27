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

    def test_referral_copy_changes_without_changing_reward_ledger_logic(self):
        self.assertIn('earnings:0,pendingEarnings:0', self.source)
        self.assertIn('referralRewardsBody:"Share your referral code and earn rewards based on your referrals\' account performance. Rewards are calculated and paid weekly, so the amount can vary from week to week depending on performance. Your referral history shows who has joined, their account status, and the earnings recorded for you.', self.source)
        self.assertIn('referralStep3Title:"Earn weekly rewards"', self.source)
        self.assertIn('referralStep3Text:"Rewards are based on their account performance and are paid every week."', self.source)

    def test_referral_history_refreshes_when_the_page_opens(self):
        self.assertIn('if(A==="referral")tf()', self.source)
        self.assertIn('[K?.email,A]', self.source)
    def test_removed_referral_state_is_not_referenced_after_refactor(self):
        import re
        self.assertIsNone(re.search(r"\bjc\b", self.source))
        self.assertIsNone(re.search(r"\bjh\b", self.source))
    def test_referral_loader_no_longer_reads_legacy_private_collections(self):
        start = self.source.index("tf=async()=>")
        end = self.source.index(",Qc=", start)
        loader = self.source[start:end]
        self.assertNotIn('collection:"cape-oreo-referrals"', self.source)
        self.assertNotIn('collection:"cape-oreo-transactions"', loader)
        self.assertNotIn("jc.filter(", loader)


class FooterAndRiskCopyTests(unittest.TestCase):
    def test_risk_disclosure_uses_approved_copy(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        expected = "Gold and digital asset markets are volatile, and you can lose money as well as make it. Verified account holders can view receiving addresses for supported assets and request withdrawals from their confirmed balance, subject to security review. Market information is educational only."
        self.assertIn(expected, bundle)
        self.assertIn(expected, homepage)
        self.assertIn('referralStep3Title:"Earn weekly rewards"', bundle)
        self.assertIn('referralStep3Text:"Rewards are based on their account performance and are paid every week."', bundle)
        self.assertIn('Share your referral code and earn rewards based on your referrals\' account performance. Rewards are calculated and paid weekly.', bundle)

    def test_public_bundle_migrates_only_known_legacy_copy_values(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('legacyCopy={homeRiskDisclosure:', bundle)
        self.assertIn('referralStep3Title:{from:"Rewards are not active",to:"Earn weekly rewards"}', bundle)
        self.assertIn('referralStep3Text:{from:"No referral reward, commission, or account credit is currently offered.",to:"Rewards are based on their account performance and are paid every week."}', bundle)

    def test_removed_footer_items_are_not_rendered(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        self.assertNotIn('children:X.socialLinks', bundle)
        self.assertNotIn('children:"access"', bundle)
        self.assertNotIn("Instagram • Facebook • Threads", homepage)


if __name__ == "__main__":
    unittest.main()
