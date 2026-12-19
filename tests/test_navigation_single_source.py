"""Regression guards for the 1investor responsive navigation owner.

React is the sole owner of the header menu. Compatibility scripts may retain
unrelated fallbacks, but must never create or toggle a second navigation panel.
"""
from pathlib import Path
import unittest


class NavigationSingleSourceTests(unittest.TestCase):
    def test_button_fallback_never_opens_a_parallel_menu(self):
        source = Path("site/button-fix.js").read_text(encoding="utf-8")
        self.assertIn('if(label==="menu") return;', source)
        self.assertIn("Navigation is rendered and state-managed by React", source)
        self.assertNotIn('if(label==="menu") {', source)
        self.assertNotIn("openMobileMenu(btn)", source)

    def test_header_compatibility_script_does_not_attach_menu_handler(self):
        source = Path("site/js/cape-inline-2.js").read_text(encoding="utf-8")
        self.assertIn("Menu is owned by the React application", source)
        self.assertNotIn("if(label==='Menu')", source)
        self.assertNotIn("co-menu-open", source)

    def test_legacy_custom_menu_is_not_invoked_from_fallback_paths(self):
        source = Path("site/button-fix.js").read_text(encoding="utf-8")
        self.assertNotIn("openMobileMenu(menu)", source)
        self.assertNotIn("openMobileMenu(btn)", source)
        self.assertIn('if(label==="menu") return;', source)


if __name__ == "__main__":
    unittest.main()
