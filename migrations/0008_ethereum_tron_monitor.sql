-- Read-only Ethereum (ETH/ERC20-USDT) and TRON (TRC20-USDT) monitoring.
-- Monitoring records are separate from customer balances and the accounting ledger.
CREATE TABLE IF NOT EXISTS chain_monitor_watchlist (
  wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
  network TEXT NOT NULL CHECK (network IN ('ETHEREUM','ERC20','TRC20')),
  address TEXT NOT NULL,
  activation_height INTEGER NOT NULL CHECK (activation_height >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (wallet_account_id, network, address),
  UNIQUE (network, address)
);
CREATE INDEX IF NOT EXISTS idx_chain_monitor_watchlist_status
  ON chain_monitor_watchlist(network,status,activation_height);

CREATE TABLE IF NOT EXISTS ethereum_monitor_state (
  id TEXT PRIMARY KEY CHECK (id='ethereum-mainnet'),
  last_scanned_height INTEGER NOT NULL,
  last_scanned_hash TEXT NOT NULL,
  last_tip_height INTEGER NOT NULL,
  last_success_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS ethereum_scanned_blocks (
  height INTEGER PRIMARY KEY,
  block_hash TEXT NOT NULL UNIQUE,
  previous_block_hash TEXT,
  scanned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS ethereum_transfers (
  id TEXT PRIMARY KEY,
  wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
  network TEXT NOT NULL CHECK (network IN ('ETHEREUM','ERC20')),
  asset TEXT NOT NULL CHECK (asset IN ('ETH','USDT')),
  tx_hash TEXT NOT NULL,
  output_reference TEXT NOT NULL,
  address TEXT NOT NULL,
  token_contract TEXT,
  amount_atomic TEXT NOT NULL CHECK (length(amount_atomic)>0 AND amount_atomic NOT GLOB '*[^0-9]*'),
  block_height INTEGER NOT NULL,
  block_hash TEXT NOT NULL,
  confirmations INTEGER NOT NULL DEFAULT 0 CHECK (confirmations>=0),
  status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected','confirming','confirmed','orphaned')),
  detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT,
  UNIQUE(tx_hash,output_reference)
);
CREATE INDEX IF NOT EXISTS idx_ethereum_transfers_status
  ON ethereum_transfers(status,block_height);
CREATE INDEX IF NOT EXISTS idx_ethereum_transfers_wallet
  ON ethereum_transfers(wallet_account_id,detected_at DESC);

CREATE TABLE IF NOT EXISTS tron_monitor_state (
  id TEXT PRIMARY KEY CHECK (id='tron-mainnet'),
  last_scanned_height INTEGER NOT NULL,
  last_scanned_hash TEXT NOT NULL,
  last_tip_height INTEGER NOT NULL,
  last_success_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_error TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS tron_scanned_blocks (
  height INTEGER PRIMARY KEY,
  block_hash TEXT NOT NULL UNIQUE,
  previous_block_hash TEXT,
  scanned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS tron_transfers (
  id TEXT PRIMARY KEY,
  wallet_account_id TEXT NOT NULL REFERENCES wallet_accounts(id),
  network TEXT NOT NULL CHECK (network='TRC20'),
  asset TEXT NOT NULL CHECK (asset='USDT'),
  tx_hash TEXT NOT NULL,
  output_reference TEXT NOT NULL,
  address TEXT NOT NULL,
  token_contract TEXT NOT NULL,
  amount_atomic TEXT NOT NULL CHECK (length(amount_atomic)>0 AND amount_atomic NOT GLOB '*[^0-9]*'),
  block_height INTEGER NOT NULL,
  block_hash TEXT NOT NULL,
  confirmations INTEGER NOT NULL DEFAULT 0 CHECK (confirmations>=0),
  status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected','confirming','confirmed','orphaned')),
  detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  confirmed_at TEXT,
  UNIQUE(tx_hash,output_reference)
);
CREATE INDEX IF NOT EXISTS idx_tron_transfers_status
  ON tron_transfers(status,block_height);
CREATE INDEX IF NOT EXISTS idx_tron_transfers_wallet
  ON tron_transfers(wallet_account_id,detected_at DESC);
