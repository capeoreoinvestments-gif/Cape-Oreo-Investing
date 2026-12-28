from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
BUNDLE = (ROOT / "site/js/cape-inline-1.js").read_text(encoding="utf-8")
BACKEND = (ROOT / "backend/app.py").read_text(encoding="utf-8")
INDEX = (ROOT / "site/index.html").read_text(encoding="utf-8")
SERVICE_WORKER = (ROOT / "site/sw.js").read_text(encoding="utf-8")


class CustomerPlanTierFlowTests(unittest.TestCase):
    def test_plan_cards_route_the_selected_tier_into_registration(self):
        self.assertIn('onClick:()=>jo(e.name,e.min)', BUNDLE)
        self.assertIn('jo=(e,o)=>{if(P(e)', BUNDLE)
        self.assertIn('plan:rA', BUNDLE)

    def test_registration_form_allows_direct_tier_selection(self):
        self.assertIn('value:rA,onChange:(e)=>P(e.target.value)', BUNDLE)
        self.assertIn('children:Sn.map((plan)=>l("option",{value:plan.name,children:plan.name},plan.name))', BUNDLE)

    def test_dashboard_displays_the_signed_in_users_saved_tier(self):
        self.assertIn('children:(K.plan||"Growth")+" Tier"', BUNDLE)
        self.assertIn('plan:mj.user.plan||"Growth"', BUNDLE)
        self.assertIn('mj.user.plan||"Growth"', BUNDLE)

    def test_backend_persists_and_returns_the_selected_tier(self):
        self.assertIn('plan = str(body.get("plan", "Growth"))', BACKEND)
        self.assertIn('password_hash,plan,referral_code', BACKEND)
        self.assertIn('"plan": row["plan"]', BACKEND)

    def test_release_uses_a_new_script_url_and_service_worker_shell(self):
        self.assertIn('20261229-plan-tier-v1', INDEX)
        self.assertIn('cape-oreo-v77-shell', SERVICE_WORKER)
        self.assertIn('./js/cape-inline-1.js?v=20261229-plan-tier-v1', SERVICE_WORKER)


if __name__ == "__main__":
    unittest.main()
