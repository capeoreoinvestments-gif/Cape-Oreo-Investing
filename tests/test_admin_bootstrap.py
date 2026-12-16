import sqlite3
import unittest

BOOTSTRAP_SQL = """
INSERT INTO users(id,email,password_hash,role)
SELECT ?,?,?, 'admin'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE role='admin')
"""

class AdminBootstrapTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("""
            CREATE TABLE users (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL
            )
        """)

    def tearDown(self):
        self.db.close()

    def test_only_one_first_admin_can_be_created(self):
        first = self.db.execute(BOOTSTRAP_SQL, ("admin-1", "first@example.test", "hash-1"))
        self.db.commit()
        second = self.db.execute(BOOTSTRAP_SQL, ("admin-2", "second@example.test", "hash-2"))
        self.db.commit()
        self.assertEqual(first.rowcount, 1)
        self.assertEqual(second.rowcount, 0)
        count = self.db.execute("SELECT COUNT(*) FROM users WHERE role='admin'").fetchone()[0]
        self.assertEqual(count, 1)

    def test_bootstrap_does_not_insert_when_an_admin_already_exists(self):
        self.db.execute("INSERT INTO users VALUES (?,?,?,?)", ("existing", "existing@example.test", "hash", "admin"))
        self.db.commit()
        result = self.db.execute(BOOTSTRAP_SQL, ("new", "new@example.test", "hash-2"))
        self.db.commit()
        self.assertEqual(result.rowcount, 0)
        count = self.db.execute("SELECT COUNT(*) FROM users WHERE role='admin'").fetchone()[0]
        self.assertEqual(count, 1)

if __name__ == "__main__":
    unittest.main()
