import sqlite3
import unittest
from pathlib import Path


class EthereumTronMonitorMigrationTests(unittest.TestCase):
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
              VALUES ('eth1','u1','ETH','ETHEREUM'),
                     ('erc1','u1','USDT','ERC20'),
                     ('tron1','u1','USDT','TRC20');
            INSERT INTO deposit_addresses(id,wallet_account_id,network,address)
              VALUES ('a1','eth1','ETHEREUM','0x' || printf('%040d',1)),
                     ('a2','erc1','ERC20','0x' || printf('%040d',2)),
                     ('a3','tron1','TRC20','T' || printf('%033d',1));
        """)
        migration = (
            Path(__file__).parents[1] / "migrations" / "0008_ethereum_tron_monitor.sql"
        ).read_text()
        self.db.executescript(migration)

    def tearDown(self):
        self.db.close()

    def test_creates_isolated_monitor_state_and_transfer_tables(self):
        tables = {
            row[0] for row in self.db.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        self.assertTrue({
            "chain_monitor_watchlist",
            "ethereum_monitor_state",
            "ethereum_scanned_blocks",
            "ethereum_transfers",
            "tron_monitor_state",
            "tron_scanned_blocks",
            "tron_transfers",
        }.issubset(tables))

    def test_watchlist_registers_supported_networks_separately(self):
        self.db.executemany(
            "INSERT INTO chain_monitor_watchlist(wallet_account_id,network,address,activation_height) VALUES(?,?,?,?)",
            [
                ("eth1", "ETHEREUM", "0x" + "1" * 40, 100),
                ("erc1", "ERC20", "0x" + "2" * 40, 101),
                ("tron1", "TRC20", "T" + "1" * 33, 102),
            ],
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM chain_monitor_watchlist").fetchone()[0], 3
        )

    def test_duplicate_watch_addresses_on_same_network_are_rejected(self):
        self.db.execute(
            "INSERT INTO chain_monitor_watchlist(wallet_account_id,network,address,activation_height) VALUES('eth1','ETHEREUM',?,100)",
            ("0x" + "1" * 40,),
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO chain_monitor_watchlist(wallet_account_id,network,address,activation_height) VALUES('eth1','ETHEREUM',?,101)",
                ("0x" + "1" * 40,),
            )

    def test_ethereum_transfers_are_idempotent_by_transaction_and_log_reference(self):
        self.db.execute(
            "INSERT INTO ethereum_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract,amount_atomic,block_height,block_hash) "
            "VALUES('t1','erc1','ERC20','USDT','0xhash','erc20:0','0x' || printf('%040d',2),'0x' || printf('%040d',3),'1200000',100,'0xblock')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO ethereum_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract,amount_atomic,block_height,block_hash) "
                "VALUES('t2','erc1','ERC20','USDT','0xhash','erc20:0','0x' || printf('%040d',2),'0x' || printf('%040d',3),'1200000',100,'0xblock')"
            )

    def test_tron_transfers_are_isolated_and_idempotent(self):
        self.db.execute(
            "INSERT INTO tron_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract,amount_atomic,block_height,block_hash) "
            "VALUES('tt1','tron1','TRC20','USDT','txhash','log:0','T' || printf('%033d',1),'T' || printf('%033d',2),'5000000',200,'blockhash')"
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO tron_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract,amount_atomic,block_height,block_hash) "
                "VALUES('tt2','tron1','TRC20','USDT','txhash','log:0','T' || printf('%033d',1),'T' || printf('%033d',2),'5000000',200,'blockhash')"
            )

    def test_transfer_amounts_must_be_integer_atomic_units(self):
        for table, network, asset, wallet, tx_hash, reference, address, contract in [
            ("ethereum_transfers", "ERC20", "USDT", "erc1", "bad1", "erc20:bad", "0x" + "2" * 40, "0x" + "3" * 40),
            ("tron_transfers", "TRC20", "USDT", "tron1", "bad2", "log:bad", "T" + "1" * 33, "T" + "2" * 33),
        ]:
            with self.subTest(table=table):
                with self.assertRaises(sqlite3.IntegrityError):
                    self.db.execute(
                        f"INSERT INTO {table}(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract,amount_atomic,block_height,block_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                        ("bad", wallet, network, asset, tx_hash, reference, address, contract, "-1", 1, "hash"),
                    )


if __name__ == "__main__":
    unittest.main()
