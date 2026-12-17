from pathlib import Path
import unittest


class VisualEditorContractTests(unittest.TestCase):
    def test_editor_api_origin_cannot_be_changed_to_exfiltrate_owner_session(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        self.assertIn('const TRUSTED_API_ORIGIN="https://cape-oreo-backend-3.onrender.com"', source)
        self.assertIn("function backend(){return TRUSTED_API_ORIGIN;}", source)
        self.assertIn('id="backendUrl" value="https://cape-oreo-backend-3.onrender.com" readonly', source)
        self.assertNotIn('function backend(){return document.getElementById("backendUrl")', source)


    def test_editor_logic_is_loaded_as_same_origin_external_script(self):
        html = Path("site/editor.html").read_text(encoding="utf-8")
        script = Path("site/editor.js").read_text(encoding="utf-8")
        self.assertIn('<script src="./editor.js" defer></script>', html)
        self.assertNotRegex(html, r"<script>(?s:.*?)</script>")
        self.assertIn('const TRUSTED_API_ORIGIN="https://cape-oreo-backend-3.onrender.com"', script)

    def test_published_editor_uses_signed_owner_session(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        self.assertIn('"X-Owner-Token":ownerToken', source)
        self.assertIn('"/api/owner/verify"', source)
        self.assertIn("ownerToken=j.ownerToken", source)
        self.assertNotIn('"X-Owner-Hash"', source)

    def test_plan_fallback_keeps_values_from_canonical_plan_endpoint(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        self.assertIn("min:p.min_deposit", source)
        self.assertIn("duration:p.duration||", source)
        self.assertIn("roi:p.target_return||", source)

    def test_publish_checks_saved_homepage_plan_ranges(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        self.assertIn("var publicPlans=check.snapshot.editorPlans", source)
        self.assertIn("var expectedMax=source.max==null", source)
        self.assertIn("Number(source.max)", source)
        self.assertIn("actualMax!==expectedMax", source)
        self.assertIn("Homepage plan names or reference ranges do not match the editor draft.", source)

    def test_publish_does_not_rewrite_plans_twice(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        publish = source[source.index("async function publishAll()"):source.index("async function loadClients()")]
        self.assertIn('"/api/editor/publish"', publish)
        self.assertNotIn('"/api/plans",{method:"POST"', publish)

    def test_editor_exposes_all_seven_tabs_and_routes_each_tab(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        for tab in ("live", "visual", "plans", "payouts", "wallets", "clients", "click"):
            self.assertIn('id="tab-' + tab + '"', source)
            self.assertIn('data-tab="' + tab + '"', source)
        self.assertIn('document.getElementById("tab-"+n).classList.toggle("hidden",n!==name)', source)

    def test_client_status_controls_do_not_interpolate_email_into_inline_javascript(self):
        source = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        self.assertIn('data-owner-email=', source)
        self.assertIn('data-owner-status="Success"', source)
        self.assertIn('button.addEventListener("click"', source)
        self.assertNotIn('onclick="setStatus(', source)
        self.assertIn('esc(v.status||"Pending")', source)

    def test_click_to_edit_message_handshake_exists_on_both_sides(self):
        editor = Path("site/editor.html").read_text(encoding="utf-8") + Path("site/editor.js").read_text(encoding="utf-8")
        homepage = Path("site/js/cape-inline-4.js").read_text(encoding="utf-8")
        self.assertIn('type:"CAPE_OREO_ENABLE_CLICK_EDIT"', editor)
        self.assertIn('type !== "CAPE_OREO_ENABLE_CLICK_EDIT"', homepage)
        self.assertIn('type:"CAPE_OREO_TEXT_CLICK"', homepage)
        self.assertIn('type!=="CAPE_OREO_TEXT_CLICK"', editor)

    def test_homepage_plan_cards_are_derived_from_published_editor_snapshot(self):
        source = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertIn('e.editorPlans)&&e.editorPlans.length?e.editorPlans.map', source)
        self.assertIn("Pl=p.useMemo(()=>Sn.map", source)
        self.assertIn("z>0?", source)
        self.assertIn("X.showPlans&&f(\"section\",{id:\"section-plans\"", source)

    def test_homepage_allows_only_same_origin_visual_editor_preview(self):
        headers = Path("site/_headers").read_text(encoding="utf-8")
        editor = Path("site/editor.html").read_text(encoding="utf-8")
        self.assertIn('id="previewFrame" src="./"', editor)
        self.assertRegex(headers, r"(?m)^/\\s+Content-Security-Policy:.*frame-ancestors 'self'$")
        self.assertRegex(headers, r"(?m)^/index\\.html\\s+Content-Security-Policy:.*frame-ancestors 'self'$")
        self.assertRegex(headers, r"(?m)^/verify-email\\.html\\s+Content-Security-Policy:.*frame-ancestors 'none'$")
        self.assertRegex(headers, r"(?m)^/reset-password\\.html\\s+Content-Security-Policy:.*frame-ancestors 'none'$")

    def test_editor_has_no_inline_script_or_event_handlers(self):
        html = Path("site/editor.html").read_text(encoding="utf-8")
        script = Path("site/editor.js").read_text(encoding="utf-8")
        self.assertNotRegex(html, r"<script>(?s:.*?)</script>")
        self.assertNotRegex(html + script, r"\son(?:click|input)=[\"]")
        self.assertIn('document.addEventListener("click"', script)
        self.assertIn('document.addEventListener("input"', script)


if __name__ == "__main__":
    unittest.main()
