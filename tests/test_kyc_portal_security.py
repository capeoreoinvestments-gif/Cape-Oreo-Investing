from html.parser import HTMLParser
from pathlib import Path
import unittest


PUBLIC = Path("public")


class PortalMarkup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.inline_scripts = []
        self.event_handlers = []
        self.external_scripts = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if any(name.lower().startswith("on") for name, _ in attrs.items()):
            self.event_handlers.append(tag)
        if tag.lower() == "script":
            src = attrs.get("src")
            if src:
                self.external_scripts.append(src)
            else:
                self.inline_scripts.append(tag)


class KycPortalSecurityTests(unittest.TestCase):
    def inspect_page(self, filename, expected_script):
        path = PUBLIC / filename
        html = path.read_text(encoding="utf-8")
        parser = PortalMarkup()
        parser.feed(html)

        self.assertIn("Content-Security-Policy", html, filename)
        self.assertIn("script-src 'self'", html, filename)
        self.assertNotIn("script-src 'self' 'unsafe-inline'", html, filename)
        self.assertEqual(parser.inline_scripts, [], filename)
        self.assertEqual(parser.event_handlers, [], filename)
        self.assertIn(expected_script, parser.external_scripts, filename)
        self.assertTrue((PUBLIC / expected_script.lstrip("/")).is_file(), expected_script)

    def test_customer_portal_has_external_script_and_strict_script_policy(self):
        self.inspect_page("index.html", "/app.js")

    def test_admin_setup_has_external_script_and_strict_script_policy(self):
        self.inspect_page("admin-setup.html", "/admin-setup.js")

    def test_admin_console_has_external_script_and_strict_script_policy(self):
        self.inspect_page("admin.html", "/admin.js")

    def test_registration_persists_and_displays_full_name(self):
        app = (PUBLIC / "app.js").read_text(encoding="utf-8")
        api = (Path("src") / "index.ts").read_text(encoding="utf-8")
        migration = (Path("migrations") / "0007_user_full_name.sql").read_text(encoding="utf-8")
        admin = (PUBLIC / "admin.js").read_text(encoding="utf-8")
        self.assertIn("full_name:$('fullName').value.trim()", app)
        self.assertIn("INSERT INTO users(id,email,full_name,password_hash)", api)
        self.assertIn("SELECT u.id,u.email,u.full_name,u.role FROM auth_sessions", api)
        self.assertIn("ALTER TABLE users ADD COLUMN full_name TEXT", migration)
        self.assertIn("x.full_name||'—'", admin)


if __name__ == "__main__":
    unittest.main()
