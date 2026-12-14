-- Bitcoin Testnet4 monitor. Detection and confirmation only; this migration does not enable ledger credits.
CREATE TABLE IF NOT EXISTS bitcoin_testnet4_watchlist (
  wallet_account_id TEXT PRIMARY KEY REFERENCES wallet_accounts(id),
  address TEXT NOT NULL UNIQUE,
  activation_height INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_btc4_watchlist_status ON bitcoin_testnet4_watchlist(status,activation_height);
CREATE TABLE IF NOT EXISTS bitcoin_testnet4_monitor_state (
  id TEXT PRIMARY KEY CHECK (id='bitcoin-testnet4'),
  last_scanned_height INTEGER NOT NULL,
  last_scanned_hash TEXT NOT NULL,
  last_tip_height INTEGER NOT NULL,
  last_success_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS bitcoin_testnet4_scanned_blocks (
  height INTEGER PRIMARY KEY,
  block_hash TEXT NOT NULL UNIQUE,
  previous_block_hash TEXT,
  scanned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS bitcoin_testnet4_outputs (
  id TEXT PRIMARY KEY,
  wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
  tx_hash TEXT NOT NULL,
  output_index INTEGER NOT NULL,
  address TEXT NOT NULL,
  amount_sats TEXT NOT NULL CHECK (amount_sats NOT GLOB '*[^0-9]*'),
  block_height INTEGER NOT NULL,
  block_hash TEXT NOT NULL,
  confirmations INTEGER NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
  status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected','confirming','confirmed','orphaned')),
  detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT,
  UNIQUE(tx_hash,output_index)
);
CREATE INDEX IF NOT EXISTS idx_btc4_outputs_status ON bitcoin_testnet4_outputs(status,block_height);
CREATE INDEX IF NOT EXISTS idx_btc4_outputs_wallet ON bitcoin_testnet4_outputs(wallet_account_id,detected_at DESC);