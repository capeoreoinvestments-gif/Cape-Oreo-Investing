from pathlib import Path
import unittest


class OwnerPortalSecurityTests(unittest.TestCase):
    def test_analytics_values_are_html_escaped_before_inner_html(self):
        source = Path("site/owner.js").read_text(encoding="utf-8")
        self.assertIn('esc(JSON.stringify(a.by_event||[]))', source)
        self.assertIn('esc(JSON.stringify(a.by_page||[]))', source)
        self.assertNotIn('"<br>By event: " + JSON.stringify(a.by_event||[])', source)
        self.assertNotIn('"<br>By page: " + JSON.stringify(a.by_page||[])', source)


if __name__ == "__main__":
    unittest.main()
