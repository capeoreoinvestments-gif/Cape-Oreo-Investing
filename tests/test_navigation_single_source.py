"""Regression guards for the 1investor responsive navigation owner.

The React application is the sole owner of the header menu. Legacy compatibility
scripts may retain unrelated search/modal fallbacks, but must never create or
toggle a second navigation panel.
"""
from pathlib import Path
import unittest


class NavigationSingleSourceTests(unittest.TestCase):
    def test_button_fallback_does_not_open_a_parallel_menu(self):
        source = Path("site/button-fix.js").read_text(encoding="utf-8")
        self.assertIn('if(label==="menu") return;', source)
        self.assertIn("Navigation is rendered and state-managed by React", source)
        self.assertNotIn('if(label==="menu") {', source)
        self.assertNotIn('openMobileMenu(btn)', source)

    def test_header_fallback_does_not_attach_a_second_menu_click_handler(self):
        source = Path("site/live-fix-v2.js").read_text(encoding="utf-8")
        self.assertIn("Menu is owned by the React application", source)
        self.assertNotIn("b.addEventListener('click', function(e)", source[source.find("querySelectorAll('button[aria-label]"):])
        self.assertNotIn("co-menu-open", source)

    def test_legacy_modal_menu_is_not_created_by_any_compatibility_script(self):
        for name in ("button-fix.js", "live-fix-v2.js"):
            source = Path("site", name).read_text(encoding="utf-8")
            with self.subTest(script=name):
                self.assertNotIn('createOverlay("co-mobile-menu"', source)
                self.assertNotIn('openMobileMenu(menu)', source)


if __name__ == "__main__":
    unittest.main()
