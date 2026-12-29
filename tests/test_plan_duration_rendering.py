import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / "site/js/cape-inline-1.js").read_text()
HOME = (ROOT / "site/index.html").read_text()
PUBLISHER = (ROOT / "site/js/plan-publishing.js").read_text()
BUTTONS = (ROOT / "site/button-fix.js").read_text()
EDITOR = (ROOT / "site/editor.js").read_text()
WORKER = (ROOT / "site/sw.js").read_text()


class PlanDurationRenderingTests(unittest.TestCase):
    def test_saved_durations_are_used_by_all_spa_tier_cards(self):
        self.assertIn('duration:String(e.duration||"").trim()', APP)
        self.assertIn('duration:({Starter:"30 days",Growth:"90 days",Premium:"160 days",Elite:"240 days"})[e.name]||""', APP)
        self.assertGreaterEqual(APP.count('children:"Duration: "+(e.duration||"Not set")'), 4)

    def test_static_homepage_fallback_shows_each_duration_in_its_own_card(self):
        for name, duration in (("Starter", "30 days"), ("Growth", "90 days"), ("Premium", "160 days"), ("Elite", "240 days")):
            heading = ">" + name + "</h3>"
            position = HOME.index(heading)
            start = HOME.rfind('<div class="tilt"><article', 0, position)
            end = HOME.index("</article></div>", position)
            card = HOME[start:end]
            self.assertIn("Duration: " + duration, card, name)
            for other_name, other_duration in (("Starter", "30 days"), ("Growth", "90 days"), ("Premium", "160 days"), ("Elite", "240 days")):
                if other_name != name:
                    self.assertNotIn("Duration: " + other_duration, card, name + " contains " + other_name + " duration")

    def test_live_homepage_publisher_uses_editor_saved_duration(self):
        self.assertIn('const duration = String(plan.duration || "").trim();', PUBLISHER)
        self.assertIn("escapeHtml(duration)", PUBLISHER)
        self.assertIn("window.CO_PUBLISHED_PLANS = publishedPlans;", PUBLISHER)

    def test_tier_detail_and_compare_popups_show_duration(self):
        self.assertIn("window.CO_PUBLISHED_PLANS", BUTTONS)
        self.assertIn('• Duration: "+data[key].duration', BUTTONS)
        self.assertIn('Duration: "+selected.duration', BUTTONS)

    def test_owner_plan_duration_remains_editable(self):
        self.assertIn('children:"Duration"', APP)
        self.assertIn('value:e.duration||""', APP)
        self.assertIn('path("duration")', EDITOR)

    def test_cache_versions_are_bumped_for_all_updated_cards(self):
        self.assertIn("20261229-remove-highlighted-copy-v1", HOME)
        self.assertIn("button-fix.js?v=20261227-tier-duration-v1", HOME)
        self.assertIn("20261227-plan-copy-editable-v2", HOME)
        self.assertIn("cape-oreo-v79-shell", WORKER)
        self.assertIn("cape-inline-1.js?v=20261229-remove-highlighted-copy-v1", WORKER)
        self.assertIn("plan-publishing.js?v=20261227-plan-copy-editable-v2", WORKER)


if __name__ == "__main__":
    unittest.main()
