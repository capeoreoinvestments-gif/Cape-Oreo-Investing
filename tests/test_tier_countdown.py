from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
BUNDLE = (ROOT / "site/js/cape-inline-1.js").read_text(encoding="utf-8")
INDEX = (ROOT / "site/index.html").read_text(encoding="utf-8")
SERVICE_WORKER = (ROOT / "site/sw.js").read_text(encoding="utf-8")


class PortfolioTierCountdownFrontendTests(unittest.TestCase):
    def test_countdown_profile_fields_are_carried_from_login_and_me(self):
        for key in ("tier_started_at", "tier_duration_days", "tier_expires_at"):
            self.assertIn(f'{key}:j.user?.{key}||null', BUNDLE)
            self.assertIn(f'{key}:U.{key}||null', BUNDLE)
            self.assertIn(f'{key}:mj.user.{key}||null', BUNDLE)

    def test_countdown_is_displayed_inside_the_portfolio_tab(self):
        self.assertIn('Jn==="portfolio"&&f("div"', BUNDLE)
        self.assertIn('children:"TIER COUNTDOWN"', BUNDLE)
        self.assertIn('days remaining', BUNDLE)
        self.assertIn('Countdown not started', BUNDLE)
        self.assertIn('Math.ceil((Date.parse(K.tier_expires_at)-tierCountdownNow)/86400000)', BUNDLE)

    def test_countdown_refreshes_without_reloading_the_dashboard(self):
        self.assertIn('[tierCountdownNow,setTierCountdownNow]=p.useState(Date.now())', BUNDLE)
        self.assertIn('const syncTierCountdown=async()=>', BUNDLE)
        self.assertIn('capeRawFetch(capeApiBase()+"/api/me",{method:"GET"},12000)', BUNDLE)
        self.assertIn('setInterval(syncTierCountdown,60000)', BUNDLE)
        self.assertIn('document.addEventListener("visibilitychange",refresh)', BUNDLE)
        self.assertIn('window.addEventListener("focus",refresh)', BUNDLE)
        self.assertIn('In(previous=>{', BUNDLE)
        self.assertIn('},[K?.email])', BUNDLE)

    def test_mobile_cache_refresh_loads_the_new_countdown_bundle(self):
        self.assertIn('cape-inline-1.js?v=20261229-tier-countdown-refresh-v2', INDEX)
        self.assertIn("const CACHE = 'cape-oreo-v81-shell';", SERVICE_WORKER)
        self.assertIn('cape-inline-1.js?v=20261229-tier-countdown-refresh-v2', SERVICE_WORKER)


if __name__ == "__main__":
    unittest.main()
