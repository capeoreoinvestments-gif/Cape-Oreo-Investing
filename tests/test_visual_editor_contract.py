from pathlib import Path
import re
import subprocess
import unittest


class VisualEditorContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = Path("site/editor.html").read_text(encoding="utf-8")
        cls.script = Path("site/editor.js").read_text(encoding="utf-8")
        cls.source = cls.html + cls.script
        cls.homepage_click_bridge = Path("site/js/cape-inline-4.js").read_text(encoding="utf-8")
        cls.homepage_app = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        cls.plan_publishing = Path("site/js/plan-publishing.js").read_text(encoding="utf-8")
        cls.homepage_index = Path("site/index.html").read_text(encoding="utf-8")

    def test_editor_uses_same_origin_worker_proxy_for_secure_cookies(self):
        self.assertIn('const API_ORIGIN = window.location.origin', self.script)
        self.assertIn('credentials: "same-origin"', self.script)
        self.assertIn('cache: "no-store"', self.script)
        self.assertNotRegex(self.script, r"API_ORIGIN\s*=\s*document")
        self.assertNotIn('fetch(document.getElementById("backendUrl").value', self.script)

    def test_editor_logic_is_loaded_as_same_origin_external_script(self):
        self.assertIn('<script src="./editor.js?v=20261227-readback-fix" defer></script>', self.html)
        self.assertNotRegex(self.html, r"<script>(?s:.*?)</script>")


    def test_editor_never_auto_restores_a_cookie_session(self):
        self.assertNotIn('"/api/editor/session"', self.script)
        self.assertNotIn("resumeEditorSession", self.script)
        self.assertIn('byId("loginGate").classList.remove("hidden")', self.script)
        self.assertIn('byId("editorApp").classList.add("hidden")', self.script)
        self.assertIn('scope: "editor"', self.script)

    def test_editor_uses_mfa_and_http_only_editor_scoped_session(self):
        self.assertIn('"/api/owner/verify"', self.script)
        self.assertIn("ownerHash: await sha256Hex(passcode)", self.script)
        self.assertIn('otp: (byId("ownerOtp").value || "").trim()', self.script)
        self.assertIn('scope: "editor"', self.script)
        self.assertIn('state.authenticated = true', self.script)
        self.assertNotIn('X-Owner-Token', self.script)
        self.assertNotIn("sessionStorage", self.script)
        self.assertNotIn("localStorage.setItem", self.script)
        self.assertIn('id="ownerOtp"', self.html)

    def test_live_site_settings_are_the_import_source(self):
        self.assertIn('api("/api/site/settings")', self.script)
        self.assertIn("const rawSnapshot = result.snapshot || result.settings || result", self.script)
        self.assertIn("createEffectiveSnapshot(rawSnapshot)", self.script)
        self.assertIn("state.baseline = clone(state.copyMigrationBaseline || snapshot)", self.script)
        self.assertIn('id="importButton"', self.html)
        self.assertIn("importLiveSettings()", self.script)

    def test_import_merges_the_live_renderer_default_text_catalogue(self):
        import json
        defaults_path = Path("site/editor-defaults.json")
        defaults = json.loads(defaults_path.read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(defaults), 250)
        self.assertEqual(defaults["homeHeroBadge"], "GOLD + DIGITAL ASSETS • EXPLAINED CLEARLY")
        self.assertEqual(defaults["homeHeroTitle"], "Explore the markets. Understand the risks.")
        self.assertEqual(defaults["homePayoutsTitle"], "Payout History")
        self.assertEqual(defaults["homePayoutsSubtitle"], "Every record below links to its transaction on the explorer, showing the amount and timing. Open one and check it for yourself.")
        self.assertIn('fetch("/editor-defaults.json?v=20261227-tier-explainer-v2", { cache: "no-store" })', self.script)
        self.assertIn("snapshot.texts = Object.assign({}, state.defaults, rawTexts || {})", self.script)
        self.assertIn('state.defaults = defaults', self.script)

    def test_payout_copy_is_editable_and_bound_to_the_live_homepage(self):
        self.assertNotIn("rendererPinnedTextKeys", self.script)
        self.assertIn('homePayoutsTitle: ["payoutsTitle"]', self.script)
        self.assertIn('homePayoutsSubtitle: ["payoutsSubtitle"]', self.script)
        self.assertIn("texts.homePayoutsTitle || site.payoutsTitle", self.plan_publishing)
        self.assertIn("texts.homePayoutsSubtitle || site.payoutsSubtitle", self.plan_publishing)
        self.assertIn('id="publishedPayoutsTitle"', self.homepage_index)
        self.assertIn('id="publishedPayoutsSubtitle"', self.homepage_index)
        self.assertIn("DEDICATED_FAQ_TEXT_KEYS", self.script)

    def test_choose_your_level_explainer_is_shared_and_visual_editor_editable(self):
        import json
        defaults = json.loads(Path("site/editor-defaults.json").read_text(encoding="utf-8"))
        self.assertEqual(defaults["plansTierExplainerTitle"], "What your tier unlocks")
        self.assertEqual(defaults["plansTierExplainerIntro"], "Selecting a tier opens you up to opportunities matched to your starting capital. Your choice carries into registration, and you create your account.")
        self.assertEqual(defaults["plansTierExplainerBody"], "From your dashboard, you can view your balances, make deposits, request withdrawals and view market information. Always verify the asset and network before making a deposit or withdrawal. Returns can rise and fall, so no return is guaranteed.")
        self.assertIn('plansTierExplainerTitle: ["tierExplainerTitle"]', self.script)
        self.assertIn('plansTierExplainerIntro: ["tierExplainerIntro"]', self.script)
        self.assertIn('plansTierExplainerBody: ["tierExplainerBody"]', self.script)
        self.assertIn('tierExplainerTitle:"plansTierExplainerTitle"', self.homepage_app)
        self.assertIn('tierExplainerIntro:"plansTierExplainerIntro"', self.homepage_app)
        self.assertIn('tierExplainerBody:"plansTierExplainerBody"', self.homepage_app)
        self.assertIn('tierExplainerTitle:"What your tier unlocks"', self.homepage_app)
        self.assertIn('tierExplainerIntro:"Selecting a tier opens you up to opportunities matched to your starting capital. Your choice carries into registration, and you create your account."', self.homepage_app)
        self.assertIn('tierExplainerBody:"From your dashboard, you can view your balances, make deposits, request withdrawals and view market information. Always verify the asset and network before making a deposit or withdrawal. Returns can rise and fall, so no return is guaranteed."', self.homepage_app)
        self.assertIn('{key:"plansTierExplainerTitle",label:"Tier Explainer Title"', self.homepage_app)
        self.assertIn('children:X.tierExplainerTitle||"What your tier unlocks"', self.homepage_app)
        self.assertIn('children:X.tierExplainerIntro||"Selecting a tier opens you up to opportunities matched to your starting capital.', self.homepage_app)
        self.assertIn('children:X.tierExplainerBody||"From your dashboard, you can view your balances', self.homepage_app)
        self.assertNotIn("What selecting a tier does", self.homepage_app)
        self.assertNotIn("Selecting a tier carries your choice into account registration", self.homepage_app)
        self.assertNotIn("Use your dashboard to access assigned digital-asset receiving addresses", self.homepage_app)

    def test_text_settings_are_searchable_and_collapsible(self):
        self.assertIn('<details class="text-group"', self.script)
        self.assertIn("group-count", self.script)
        self.assertIn("!DEDICATED_FAQ_TEXT_KEYS.has(key)", self.script)
        self.assertIn('id="textSearch"', self.html)
        self.assertIn("Search by section, label or current wording", self.html)

    def test_render_text_settings_uses_a_value_scoped_to_each_field(self):
        harness = r"""
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("site/editor.js", "utf8");
const start = source.indexOf("  function renderTextSettings() {");
const end = source.indexOf("  function renderAll()", start);
if (start < 0 || end < 0) throw new Error("renderTextSettings function not found");
const captured = [];
const container = { innerHTML: "" };
const context = {
  state: {
    defaults: { headline: "Default headline", buttonCount: 2 },
    snapshot: { texts: { headline: "Live headline", buttonCount: 3 } }
  },
  DEDICATED_FAQ_TEXT_KEYS: new Set(),
  byId: (id) => id === "textSearch" ? { value: "" } : container,
  labelFor: (key) => key,
  escapeHtml: (value) => String(value),
  textGroupFor: () => "Test",
  renderScalarField: (path, key, value) => { captured.push({ key, value }); return ""; }
};
vm.runInNewContext(source.slice(start, end) + "\nrenderTextSettings();", context);
if (captured.length !== 2) throw new Error("Expected both text fields to render");
if (!captured.some((field) => field.key === "headline" && field.value === "Live headline")) throw new Error("Live text value was not rendered");
if (!captured.some((field) => field.key === "buttonCount" && field.value === 3)) throw new Error("Numeric text value was not rendered");
"""
        result = subprocess.run(["node", "-e", harness], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_plan_cards_are_collapsible_and_preview_is_optional(self):
        self.assertIn('<details class="plan"', self.script)
        self.assertIn('class="plan-summary"', self.script)
        self.assertIn('id="togglePreviewButton"', self.html)
        self.assertIn('aria-controls="previewPanel"', self.html)
        self.assertIn(".layout.preview-open .preview", self.html)
        self.assertIn('byId("togglePreviewButton").addEventListener("click"', self.script)

    def test_editor_text_catalogue_includes_all_imported_primitive_fields_and_risk_copy_is_connected(self):
        self.assertIn('...Object.keys(state.defaults || {})', self.script)
        self.assertIn('...Object.keys(state.snapshot.texts || {})', self.script)
        self.assertIn('homeRiskDisclosure: ["footerText"]', self.script)
        self.assertIn('id="publishedRiskDisclosure"', self.homepage_index)
        self.assertIn('setCopy("publishedRiskDisclosure", site.footerText)', self.plan_publishing)
        self.assertIn('site.referralSubtitle !== "Your permanent account referral code is available in the signed-in dashboard and can be copied to share."', self.plan_publishing)

    def test_stale_live_copy_is_migrated_once_and_marked_for_publication(self):
        self.assertIn("const LEGACY_COPY_MIGRATIONS", self.script)
        self.assertIn("state.copyMigrationBaseline = clone(snapshot)", self.script)
        self.assertIn("state.copyDefaultsMigrated = migrateLegacyCopy(snapshot)", self.script)
        self.assertIn("planDefaultsAdded || state.copyDefaultsMigrated", self.script)
        self.assertIn('referralStep3Title: { from: "Rewards are not active", to: "Earn weekly rewards" }', self.script)
        self.assertIn('referralStep3Text: {', self.script)

    def test_payout_heading_text_is_not_hardcoded_over_editor_settings(self):
        bundle = Path("site/js/cape-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn('z.homePayoutsTitle="Payout History"', bundle)
        self.assertNotIn('v.payoutsTitle="Payout History"', bundle)
        self.assertNotIn("rendererPinnedTextKeys", self.script)

    def test_preview_is_an_overlay_and_does_not_resize_the_editor(self):
        self.assertIn('position:fixed;z-index:30', self.html)
        self.assertIn('id="closePreviewButton"', self.html)
        self.assertIn('byId("closePreviewButton").addEventListener("click"', self.script)
        self.assertIn('.layout.preview-open{grid-template-columns:220px minmax(0,1fr)}', self.html)

    def test_plan_renderer_falls_back_to_the_live_section_and_updates_payout_copy(self):
        self.assertIn('document.getElementById("section-plans")', self.plan_publishing)
        self.assertIn('plansSection.querySelector(".grid")', self.plan_publishing)
        self.assertIn('payoutsSection.querySelector("h2")', self.plan_publishing)
        self.assertIn('payoutsSection.querySelector("p:not(.eyebrow)")', self.plan_publishing)

    def test_text_and_number_fields_are_generated_from_imported_settings(self):
        self.assertIn('renderObjectFields("siteFields", uniqueSiteFields', self.script)
        self.assertIn("function renderTextSettings()", self.script)
        self.assertIn("Object.keys(state.defaults || {})", self.script)
        self.assertIn("...Object.keys(state.snapshot.texts || {})", self.script)
        self.assertIn('renderScalarField(["texts", key], key, fieldValue)', self.script)
        self.assertIn('Object.entries(object || {})', self.script)
        self.assertIn('const numeric = valueType === "number"', self.script)
        self.assertIn('(numeric ? "number" : "text")', self.script)
        self.assertIn('data-value-type="', self.script)
        self.assertIn('data-value-type="number"', self.script)
        self.assertIn('setPath(state.snapshot, path, value)', self.script)

    def test_homepage_plan_amounts_are_imported_and_editable(self):
        self.assertIn('snapshot.editorPlans = completePlanRanges(snapshot.editorPlans)', self.script)
        self.assertIn("const list = state.snapshot.editorPlans || []", self.script)
        self.assertIn("container.innerHTML = list.map((plan, index)", self.script)
        self.assertIn('path("min")', self.script)
        self.assertIn('path("max")', self.script)
        self.assertIn('JSON.stringify(["editorPlans", index, key])', self.script)

    def test_plan_editor_exposes_every_visible_card_text_control(self):
        for field in ("roi", "description", "features", "popular", "badgeText", "buttonText"):
            with self.subTest(field=field):
                self.assertIn('path("' + field + '")', self.script)
        self.assertIn('data-value-type="lines"', self.script)
        self.assertIn('data-value-type="boolean"', self.script)
        self.assertNotIn("isSafePlanReturnWording", self.script)
        self.assertNotIn("This must remain clear that returns are not promised or guaranteed.", self.source)
        self.assertNotIn("return wording must clearly say", self.script)

    def test_plan_card_renderer_uses_every_published_editor_field(self):
        for field in (
            'returnText:e.roi||"No fixed return promised."',
            'desc:e.description||"No fixed return promised."',
            "features:Array.isArray(e.features)",
            "badgeText:e.badgeText||",
            "buttonText:(e.buttonText||",
            "children:e.badgeText",
            "children:e.buttonText",
            "X.plansEyebrow",
            "X.plansCompareText",
        ):
            with self.subTest(field=field):
                self.assertIn(field, self.homepage_app)
        self.assertIn('features.map((o)=>f("li"', self.homepage_app)

    def test_plan_amount_ranges_show_usd_symbols_on_both_plan_card_sections(self):
        self.assertIn('range:z>0?`$${v.toLocaleString()} — $${z.toLocaleString()}`:`$${v.toLocaleString()}+`', self.homepage_app)
        self.assertIn("children:e.range", self.homepage_app)

    def test_popular_white_plan_card_uses_high_contrast_text_and_icons(self):
        self.assertIn('e.popular?"text-slate-700":"text-white/85"', self.homepage_app)
        self.assertIn('e.popular?"text-cyan-700 shrink-0":"text-[#00E5FF] shrink-0"', self.homepage_app)
        self.assertIn('e.popular?"text-amber-800":"text-[#FFD700]"', self.homepage_app)
        page = self.homepage_app.split('A==="plans"&&', 1)[1].split('A==="referral"&&', 1)[0]
        self.assertIn('e.popular?"text-slate-700":"text-white/85"', page)
        self.assertIn('e.popular?"text-cyan-700 shrink-0":"text-[#00E5FF] shrink-0"', page)

    def test_choose_your_level_uses_the_same_visual_editor_plan_copy_as_homepage(self):
        page = self.homepage_app.split('A==="plans"&&', 1)[1].split('A==="referral"&&', 1)[0]
        for field in (
            "children:e.returnText",
            "children:e.desc",
            "children:e.badgeText",
            "children:e.buttonText",
            "children:e.features.map((feature)",
        ):
            with self.subTest(field=field):
                self.assertIn(field, page)
        self.assertIn("editorPlans", self.script)
        for field in ("roi", "description", "features", "popular", "badgeText", "buttonText"):
            self.assertIn('path("' + field + '")', self.script)

    def test_static_plan_fallback_uses_the_same_saved_plan_copy(self):
        for field in (
            'features.map((feature)',
            'escapeHtml(badgeText)',
            'escapeHtml(buttonText)',
            'setCopy("publishedPlansTitle", site.plansTitle)',
            'setCopy("publishedPlansSubtitle", site.plansSubtitle)',
            'const returnNote = String(plan.roi || "No fixed return promised.").trim()',
            'escapeHtml(returnNote)',
        ):
            with self.subTest(field=field):
                self.assertIn(field, self.plan_publishing)
        self.assertIn('id="publishedPlansTitle"', self.homepage_index)
        self.assertIn('id="publishedPlansEyebrow"', self.homepage_index)
        self.assertIn('id="publishedPlansCompareText"', self.homepage_index)

    def test_plan_heading_and_compare_text_are_editable_site_settings(self):
        defaults = __import__("json").loads(Path("site/editor-defaults.json").read_text(encoding="utf-8"))
        self.assertEqual(defaults["homePlansEyebrow"], "PLANS")
        self.assertEqual(defaults["homePlansCompareText"], "Compare all plans →")
        self.assertIn('homePlansEyebrow: ["plansEyebrow"]', self.script)
        self.assertIn('homePlansCompareText: ["plansCompareText"]', self.script)

    def test_text_edits_sync_to_the_configuration_fields_used_by_the_public_site(self):
        self.assertIn("const TEXT_SITE_FIELDS = {", self.script)
        self.assertIn('homeHeroTitle: ["heroTitle"]', self.script)
        self.assertIn('homeHeroBadge: ["announcement", "heroBadge"]', self.script)
        self.assertIn('homeHeroButton1: ["heroButton1", "heroButtonText"]', self.script)
        self.assertIn("function syncSiteFieldsFromTexts(snapshot)", self.script)
        self.assertIn('snapshot.site.heroStats = [1, 2, 3].map', self.script)
        self.assertIn('snapshot.site.trustItems = [1, 2, 3, 4].map', self.script)
        self.assertIn('syncSiteFieldsFromTexts(state.snapshot)', self.script)
        self.assertIn('syncSiteFieldsFromTexts(snapshot)', self.script)

    def test_duplicate_site_alias_controls_are_hidden_to_keep_one_source_of_truth(self):
        self.assertIn("const DUPLICATE_SITE_KEYS = new Set", self.script)
        self.assertIn("filter(([key]) => !DUPLICATE_SITE_KEYS.has(key))", self.script)
        self.assertIn('function renderTextSettings()', self.script)

    def test_faq_content_is_imported_editable_and_deletable(self):
        self.assertIn('snapshot.faqItems = Array.isArray(snapshot.faqItems) ? snapshot.faqItems : []', self.script)
        self.assertIn("const list = state.snapshot.faqItems || []", self.script)
        self.assertIn("container.innerHTML = list.map((item, index)", self.script)
        self.assertIn('JSON.stringify(["faqItems", index, "q"])', self.script)
        self.assertIn('JSON.stringify(["faqItems", index, "a"])', self.script)
        self.assertIn('data-remove-faq="', self.script)
        self.assertIn("function removeFaq(index)", self.script)
        self.assertIn('byId("faqsList").addEventListener("click"', self.script)

    def test_default_faqs_import_when_backend_snapshot_omits_faq_array(self):
        self.assertIn("const hasExplicitFaqItems = Boolean(input && typeof input === \"object\" && Array.isArray(input.faqItems))", self.script)
        self.assertIn("if (!hasExplicitFaqItems)", self.script)
        self.assertIn('q: String(snapshot.texts["faqQ" + number] || "")', self.script)
        self.assertIn('a: String(snapshot.texts["faqA" + number] || "")', self.script)
        self.assertIn("function syncFaqTextFromItems(snapshot)", self.script)
        self.assertIn('snapshot.texts["faqQ" + number] = ""', self.script)
        self.assertIn('snapshot.texts["faqA" + number] = ""', self.script)
        self.assertIn("syncFaqTextFromItems(state.snapshot)", self.script)
        self.assertIn('if (state.clickMatches.length === 1) select.value = "0"', self.script)
        self.assertIn("faqQ1", self.script)

    def test_explicitly_empty_faq_list_is_preserved_by_homepage_and_editor(self):
        self.assertIn('let y=Array.isArray(e.faqItems)?e.faqItems.map', self.homepage_app)
        self.assertIn("if (!hasExplicitFaqItems)", self.script)

    def test_publish_uses_existing_versioned_snapshot_api_contract(self):
        self.assertIn('api("/api/editor/publish"', self.script)
        self.assertIn("snapshot: state.snapshot", self.script)
        self.assertIn('note: "Published from the 1investor Visual Editor"', self.script)
        self.assertNotIn('settings: state.snapshot', self.script)
        self.assertNotIn('api("/api/plans", { method: "POST"', self.script)

    def test_plan_publish_error_identifies_the_fields_that_need_correction(self):
        self.assertNotIn("isSafePlanReturnWording", self.script)
        self.assertNotIn("return wording must clearly say", self.script)
        self.assertIn('problems.push("add 1–5 feature lines")', self.script)
        self.assertIn('setMessage("Plan " + (invalidPlan + 1) + ": " + problems.join("; ") + ".", "warn")', self.script)

    def test_custom_plan_return_wording_is_preserved_without_a_publisher_policy_gate(self):
        harness = r"""
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("site/editor.js", "utf8");
const start = source.indexOf("  function completePlanRanges(plans) {");
const end = source.indexOf("  function normalizeSnapshot(input)", start);
if (start < 0 || end < 0) throw new Error("completePlanRanges function not found");
const context = {
  PLAN_RANGE_DEFAULTS: { starter: { min: 1000, max: 4999 } },
  PLAN_PRESENTATION_DEFAULTS: { starter: { description: "Default", features: ["Feature"], popular: false } }
};
vm.runInNewContext(source.slice(start, end) + "\nresult = completePlanRanges([{name:'Starter',min:1000,max:4999,roi:'up to 120% roi',description:'Custom description',features:['Feature'],popular:false,badgeText:'Badge',buttonText:'Choose'}]);", context);
if (context.result[0].roi !== "up to 120% roi") throw new Error("Custom plan wording was rewritten");
"""
        result = subprocess.run(["node", "-e", harness], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_plan_values_are_validated_before_publishing(self):
        publish = self.script[self.script.index("async function publishChanges()"):self.script.index("function applyRawSnapshot()")]
        self.assertIn('const invalidPlan = (state.snapshot.editorPlans || []).findIndex', publish)
        self.assertIn('minimum <= 0', publish)
        self.assertIn('maximum <= minimum', publish)
        self.assertNotIn("isSafePlanReturnWording", publish)
        self.assertIn("features.length > 5", publish)
        self.assertIn('showView("plans")', publish)

    def test_publish_reads_live_settings_back_before_confirming_success(self):
        start = self.script.index("async function publishChanges()")
        end = self.script.index("function applyRawSnapshot()", start)
        publish = self.script[start:end]
        self.assertIn('api("/api/site/settings")', publish)
        self.assertIn("const compareKeys = Object.keys(state.snapshot).filter((key) => key !== \"savedAt\")", publish)
        self.assertIn("const mismatches = compareKeys.flatMap", publish)
        self.assertIn("function collectDifferences(expected, actual, path, output)", self.script)
        self.assertIn("Published successfully. The live website settings were read back", publish)
        self.assertIn("Read-back mismatch", publish)

    def test_plan_editor_normalizes_to_the_public_readback_shape_and_limits_fields(self):
        normalizer = self.script[self.script.index("function completePlanRanges(plans)"):self.script.index("function normalizeSnapshot(input)")]
        self.assertIn('item.roi = String(item.roi || item.target_return || "").trim() || "No fixed return promised."', normalizer)
        self.assertIn('item.duration = String(item.duration || "").trim()', normalizer)
        self.assertIn('if (item.max == null || item.max === "") delete item.max', normalizer)
        renderer = self.script[self.script.index("function renderPlans()"):self.script.index("function renderFaqs()")]
        for limit in ('maxlength="80"', 'maxlength="120"', 'maxlength="500"', 'maxlength="404"', 'maxlength="32"', 'maxlength="60"'):
            self.assertIn(limit, renderer)
        self.assertIn('String(item.duration || "").trim().length > 80', self.script)
        self.assertIn('String(item.roi || "").length > 120', self.script)
        self.assertIn('String(item.description || "").length > 500', self.script)

    def test_editor_bundle_version_is_refreshed_for_readback_fix(self):
        self.assertIn('editor.js?v=20261227-readback-fix', self.html)

    def test_unsaved_editor_changes_do_not_change_public_site(self):
        self.assertIn("Changes stay in this editor until you publish", self.html)
        self.assertIn("You have unpublished changes. The public website has not been changed yet.", self.script)
        self.assertIn("Publish changes", self.html)
        self.assertNotIn('fetch(API_ORIGIN + "/api/site/settings", { method: "POST"', self.script)

    def test_incomplete_plan_ranges_are_completed_from_current_homepage_tiers(self):
        self.assertIn("const PLAN_RANGE_DEFAULTS", self.script)
        self.assertIn('starter: { min: 1000, max: 4999 }', self.script)
        self.assertIn('growth: { min: 5000, max: 19999 }', self.script)
        self.assertIn('premium: { min: 20000, max: 99999 }', self.script)
        self.assertIn('elite: { min: 100000, max: null }', self.script)
        self.assertIn("function hasIncompletePlanRanges(plans)", self.script)
        self.assertIn("function completePlanRanges(plans)", self.script)
        self.assertIn("setDraftDirty(updatesReady)", self.script)
        self.assertIn("Review the plans, then publish when ready", self.script)

    def test_public_homepage_displays_only_a_complete_published_plan_set(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        renderer = Path("site/js/plan-publishing.js").read_text(encoding="utf-8")
        self.assertIn('id="publishedPlansGrid"', homepage)
        self.assertIn('<script src="/js/plan-publishing.js?v=20261227-plan-copy-editable-v2"></script>', homepage)
        self.assertIn('"/api/site/settings"', renderer)
        self.assertIn("snapshot && snapshot.editorPlans", renderer)
        self.assertIn("if (!ready) return", renderer)
        self.assertIn('cache: "no-store"', renderer)
        self.assertIn("Keep the existing published homepage cards as a safe fallback", renderer)

    def test_owner_portal_does_not_offer_manual_deposit_address_editing(self):
        owner = Path("site/owner.js").read_text(encoding="utf-8")
        wallet_start = owner.index('} else if(tab==="wallets"){')
        wallet_end = owner.index('} else if(tab==="bank"){', wallet_start)
        wallet_tab = owner[wallet_start:wallet_end]
        self.assertIn("Manual deposit-address editing has been removed", wallet_tab)
        self.assertNotIn("co-wl-addr", wallet_tab)
        self.assertNotIn('api("/api/wallets"', wallet_tab)

    def test_deposit_addresses_are_excluded_from_editor_import_and_drafts(self):
        self.assertNotIn("snapshot.depositWallets", self.script)
        self.assertNotIn("snapshot.wallets", self.script)
        self.assertIn("DEPOSIT_ADDRESS_SETTING_KEYS", self.script)
        self.assertIn('"toaddress"', self.script)
        self.assertIn('"fystackwallet"', self.script)
        self.assertIn("containsDepositAddressSettings(input)", self.script)
        self.assertIn("function stripEmptyLegacyDepositSettings(value)", self.script)
        self.assertIn('if (["wallets", "depositwallets"].includes(normalized) && Array.isArray(child) && child.length === 0)', self.script)
        self.assertIn("cannot be imported or edited in the Visual Editor", self.script)
        self.assertIn("Deposit addresses are fetched directly from Fystack", self.script)
        self.assertNotRegex(self.html, r"""data-view=["']wallets["']""")

    def test_market_quotes_are_not_made_manually_editable(self):
        self.assertIn("Market quotes and other live financial data remain connected to their market-data feeds", self.html)

    def test_click_to_edit_is_same_origin_and_maps_to_imported_values(self):
        self.assertIn('type: "CAPE_OREO_ENABLE_CLICK_EDIT"', self.script)
        self.assertIn('event.data.type !== "CAPE_OREO_TEXT_CLICK"', self.script)
        self.assertIn('event.origin !== window.location.origin', self.script)
        self.assertIn('event.source !== frame.contentWindow', self.script)
        self.assertIn("findValueMatches(state.snapshot, text, [], state.clickMatches)", self.script)
        self.assertIn('path[0] === "site" && DUPLICATE_SITE_KEYS.has(path[1])', self.script)
        self.assertIn('type !== "CAPE_OREO_ENABLE_CLICK_EDIT"', self.homepage_click_bridge)
        self.assertIn('type:"CAPE_OREO_TEXT_CLICK"', self.homepage_click_bridge)

    def test_preview_remains_same_origin_and_uses_public_homepage(self):
        self.assertIn('id="previewFrame" src="/"', self.html)
        self.assertTrue(Path("site/editor-defaults.json").exists())
        headers = Path("site/_headers").read_text(encoding="utf-8")
        self.assertRegex(headers, r"(?m)^/\s+Content-Security-Policy:.*frame-ancestors 'self'$")
        self.assertRegex(headers, r"(?m)^/index\.html\s+Content-Security-Policy:.*frame-ancestors 'self'$")
        self.assertRegex(headers, r"(?m)^/verify-email\.html\s+Content-Security-Policy:.*frame-ancestors 'none'$")
        self.assertRegex(headers, r"(?m)^/reset-password\.html\s+Content-Security-Policy:.*frame-ancestors 'none'$")

    def test_page_navigation_clears_saved_scroll_and_resets_after_render(self):
        self.assertIn('Of.current=null;let e=window.setTimeout(()=>resetNavigationScroll(),0)', self.homepage_app)
        self.assertIn('stopHomeSectionRestore=()=>{Do.current=!0,io("top"),Of.current=null}', self.homepage_app)
        self.assertNotIn('window.scrollTo({top:e,behavior:"instant"}),350', self.homepage_app)
        self.assertIn('FA=(e)=>{stopHomeSectionRestore(),Of.current=null,MA(!1),hA(null)', self.homepage_app)
        self.assertIn('XA=(e)=>{if(cA&&yn){or("back"),Xe(!0);return}stopHomeSectionRestore();Of.current=null;', self.homepage_app)
        self.assertIn('window.scrollTo({top:0,left:0,behavior:"instant"})', self.homepage_app)

    def test_editor_has_no_inline_script_or_event_handlers(self):
        self.assertNotRegex(self.html, r"<script>(?s:.*?)</script>")
        self.assertNotRegex(self.source, r"\son(?:click|input|change)=[\"']")
        self.assertIn('addEventListener("click"', self.script)
        self.assertIn('addEventListener("input"', self.script)

    def test_editor_does_not_link_from_public_homepage(self):
        homepage = Path("site/index.html").read_text(encoding="utf-8")
        self.assertNotRegex(homepage, r'href=["\'][^"\']*editor(?:\.html)?["\']')

    def test_imported_snapshot_keeps_unedited_fields(self):
        self.assertIn("const snapshot = stripEmptyLegacyDepositSettings(clone(input))", self.script)
        self.assertIn("snapshot.site = snapshot.site", self.script)
        self.assertIn("snapshot.texts = snapshot.texts", self.script)
        self.assertIn("const rawTexts = snapshot.texts", self.script)
        self.assertIn("syncSiteFieldsFromTexts(snapshot)", self.script)
        self.assertIn("return snapshot;", self.script)
        self.assertIn("JSON.stringify(state.snapshot, null, 2)", self.script)
        self.assertIn("createEffectiveSnapshot(parsed)", self.script)


if __name__ == "__main__":
    unittest.main()
