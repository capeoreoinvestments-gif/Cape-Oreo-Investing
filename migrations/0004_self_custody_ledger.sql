-- Self-custody accounting foundation. No private keys or seed phrases are stored here.
CREATE TABLE IF NOT EXISTS wallet_balances (
  wallet_account_id TEXT PRIMARY KEY REFERENCES wallet_accounts(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  asset TEXT NOT NULL CHECK (asset IN ('USDT','BTC','ETH')),
  network TEXT NOT NULL CHECK (network IN ('TRC20','ERC20','BITCOIN','ETHEREUM')),
  available_atomic TEXT NOT NULL DEFAULT '0' CHECK (available_atomic NOT GLOB '*[^0-9]*'),
  reserved_atomic TEXT NOT NULL DEFAULT '0' CHECK (reserved_atomic NOT GLOB '*[^0-9]*'),
  version INTEGER NOT NULL DEFAULT 0,
  last_operation_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id,asset,network)
);
ALTER TABLE ledger_transactions ADD COLUMN user_id TEXT REFERENCES users(id);
ALTER TABLE ledger_transactions ADD COLUMN asset TEXT;
ALTER TABLE ledger_transactions ADD COLUMN network TEXT;
ALTER TABLE ledger_transactions ADD COLUMN amount_atomic TEXT;
ALTER TABLE ledger_transactions ADD COLUMN description TEXT;
ALTER TABLE ledger_transactions ADD COLUMN tx_hash TEXT;
ALTER TABLE withdrawal_requests ADD COLUMN idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_withdrawal_idempotency ON withdrawal_requests(user_id,idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ledger_user_created ON ledger_transactions(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_balances_user ON wallet_balances(user_id,asset,network);
