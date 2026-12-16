-- Isolated Bitcoin Mainnet monitoring schema.
-- Existing Bitcoin addresses are explicitly classified as Testnet4.
-- No balances, ledger entries, deposits, or withdrawals are changed.

ALTER TABLE deposit_addresses
  ADD COLUMN chain TEXT
  CHECK (chain IS NULL OR chain IN ('testnet4', 'mainnet'));

-- Only Bitcoin addresses are chain-labelled; TRON and EVM addresses stay NULL.
UPDATE deposit_addresses
SET chain = 'testnet4'
WHERE network = 'BITCOIN';

CREATE TABLE IF NOT EXISTS bitcoin_mainnet_monitor_state (
  id TEXT PRIMARY KEY CHECK (id = 'bitcoin-mainnet'),
  last_scanned_height INTEGER NOT NULL,
  last_scanned_hash TEXT NOT NULL,
  last_tip_height INTEGER NOT NULL,
  last_success_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS bitcoin_mainnet_scanned_blocks (
  height INTEGER PRIMARY KEY,
  block_hash TEXT NOT NULL UNIQUE,
  previous_block_hash TEXT,
  scanned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS bitcoin_mainnet_watchlist (
  wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
  address TEXT NOT NULL UNIQUE,
  activation_height INTEGER NOT NULL CHECK (activation_height >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (wallet_account_id, address)
);

CREATE TABLE IF NOT EXISTS bitcoin_mainnet_outputs (
  id TEXT PRIMARY KEY,
  wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
  tx_hash TEXT NOT NULL,
  output_index INTEGER NOT NULL CHECK (output_index >= 0),
  address TEXT NOT NULL,
  amount_sats TEXT NOT NULL CHECK (length(amount_sats) > 0 AND amount_sats NOT GLOB '*[^0-9]*'),
  block_height INTEGER NOT NULL,
  block_hash TEXT NOT NULL,
  confirmations INTEGER NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
  status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected','confirming','confirmed','orphaned')),
  detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT,
  UNIQUE(tx_hash, output_index)
);

CREATE INDEX IF NOT EXISTS idx_bitcoin_mainnet_outputs_status
  ON bitcoin_mainnet_outputs(status, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_bitcoin_mainnet_outputs_wallet
  ON bitcoin_mainnet_outputs(wallet_account_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_bitcoin_mainnet_watch_status
  ON bitcoin_mainnet_watchlist(status, activation_height);
