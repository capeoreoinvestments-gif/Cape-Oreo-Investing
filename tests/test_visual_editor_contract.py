from pathlib import Path
import unittest


class VisualEditorContractTests(unittest.TestCase):
    def test_published_editor_uses_signed_owner_session(self):
        source = Path("site/editor.html").read_text(encoding="utf-8")
        self.assertIn('"X-Owner-Token":ownerToken', source)
        self.assertIn('"/api/owner/verify"', source)
        self.assertIn("ownerToken=j.ownerToken", source)
        self.assertNotIn('"X-Owner-Hash"', source)

    def test_plan_fallback_keeps_values_from_canonical_plan_endpoint(self):
        source = Path("site/editor.html").read_text(encoding="utf-8")
        self.assertIn("min:p.min_deposit", source)
        self.assertIn("duration:p.duration||", source)
        self.assertIn("roi:p.target_return||", source)

    def test_publish_checks_saved_homepage_plan_ranges(self):
        source = Path("site/editor.html").read_text(encoding="utf-8")
        self.assertIn("var publicPlans=check.snapshot.editorPlans", source)
        self.assertIn("var expectedMax=source.max==null", source)
        self.assertIn("Number(source.max)", source)
        self.assertIn("actualMax!==expectedMax", source)
        self.assertIn("Homepage plan names or reference ranges do not match the editor draft.", source)

    def test_publish_does_not_rewrite_plans_twice(self):
        source = Path("site/editor.html").read_text(encoding="utf-8")
        publish = source[source.index("async function publishAll()"):source.index("async function loadClients()")]
        self.assertIn('"/api/editor/publish"', publish)
        self.assertNotIn('"/api/plans",{method:"POST"', publish)

    def test_homepage_plan_cards_are_derived_from_published_editor_snapshot(self):
        source = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('e.editorPlans)&&e.editorPlans.length?e.editorPlans.map', source)
        self.assertIn("Pl=p.useMemo(()=>Sn.map", source)
        self.assertIn("z>0?", source)
        self.assertIn("X.showPlans&&f(\"section\",{id:\"section-plans\"", source)


if __name__ == "__main__":
    unittest.main()
