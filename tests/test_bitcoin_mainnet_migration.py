import sqlite3
import unittest
from pathlib import Path


class BitcoinMainnetMigrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.executescript("""
            CREATE TABLE users (id TEXT PRIMARY KEY);
            CREATE TABLE wallet_accounts (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              asset TEXT NOT NULL,
              network TEXT NOT NULL
            );
            CREATE TABLE deposit_addresses (
              id TEXT PRIMARY KEY,
              wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
              network TEXT NOT NULL,
              address TEXT NOT NULL,
              status TEXT NOT NULL DEFAULT 'active',
              UNIQUE(network, address),
              UNIQUE(wallet_account_id, address)
            );
            INSERT INTO users(id) VALUES ('u1');
            INSERT INTO wallet_accounts(id,user_id,asset,network)
              VALUES ('btc1','u1','BTC','BITCOIN'), ('usdt1','u1','USDT','TRC20');
            INSERT INTO deposit_addresses(id,wallet_account_id,network,address)
              VALUES ('a1','btc1','BITCOIN','tb1qtest'), ('a2','usdt1','TRC20','TTest');
        """)
        sql = (Path(__file__).parents[1] / "migrations" / "0006_bitcoin_mainnet_monitor.sql").read_text()
        self.db.executescript(sql)

    def tearDown(self):
        self.db.close()

    def test_only_existing_bitcoin_addresses_are_labelled_testnet4(self):
        rows = dict(self.db.execute("SELECT id, chain FROM deposit_addresses"))
        self.assertEqual(rows["a1"], "testnet4")
        self.assertIsNone(rows["a2"])

    def test_mainnet_address_can_coexist_with_testnet_address_for_same_wallet(self):
        self.db.execute(
            "INSERT INTO deposit_addresses(id,wallet_account_id,network,address,chain) "
            "VALUES ('a3','btc1','BITCOIN','bc1qmain','mainnet')"
        )
        self.db.execute(
            "INSERT INTO bitcoin_mainnet_watchlist(wallet_account_id,address,activation_height) "
            "VALUES ('btc1','bc1qmain',900000)"
        )
        row = self.db.execute(
            "SELECT chain FROM deposit_addresses WHERE address='bc1qmain'"
        ).fetchone()
        self.assertEqual(row[0], "mainnet")
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM bitcoin_mainnet_watchlist WHERE wallet_account_id='btc1'").fetchone()[0],
            1,
        )

    def test_invalid_chain_labels_are_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO deposit_addresses(id,wallet_account_id,network,address,chain) "
                "VALUES ('a4','btc1','BITCOIN','bc1qbad','devnet')"
            )

    def test_mainnet_outputs_prevent_duplicate_transaction_outputs(self):
        self.db.execute(
            "INSERT INTO bitcoin_mainnet_outputs(id,wallet_account_id,tx_hash,output_index,address,amount_sats,block_height,block_hash) "
            "VALUES ('o1','btc1','tx1',0,'bc1qmain','1200',900001,'block1')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO bitcoin_mainnet_outputs(id,wallet_account_id,tx_hash,output_index,address,amount_sats,block_height,block_hash) "
                "VALUES ('o2','btc1','tx1',0,'bc1qmain','1200',900001,'block1')"
            )

    def test_empty_or_non_numeric_output_amounts_are_rejected(self):
        for index, amount in enumerate(("", "1.5", "-1")):
            with self.subTest(amount=amount):
                with self.assertRaises(sqlite3.IntegrityError):
                    self.db.execute(
                        "INSERT INTO bitcoin_mainnet_outputs(id,wallet_account_id,tx_hash,output_index,address,amount_sats,block_height,block_hash) VALUES (?,?,?,?,?,?,?,?)",
                        (f"bad-{index}", "btc1", f"bad-{index}", 0, "bc1qmain", amount, 900001, "block1"),
                    )

    def test_watchlist_allows_multiple_mainnet_addresses_for_one_wallet(self):
        self.db.execute(
            "INSERT INTO bitcoin_mainnet_watchlist(wallet_account_id,address,activation_height) "
            "VALUES ('btc1','bc1qone',900000), ('btc1','bc1qtwo',900001)"
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM bitcoin_mainnet_watchlist WHERE wallet_account_id='btc1'").fetchone()[0],
            2,
        )


if __name__ == "__main__":
    unittest.main()
