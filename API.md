# API configuration — Cape Oreo Securities & Crypto

## Production Worker

- Worker: `11investor`
- Base URL: `https://11investor.capeoreoinvestments.workers.dev`
- Database: Cloudflare D1 (`DB`)
- KYC storage: private Supabase bucket `cape-oreo-kyc-private`
- Supabase project region: `eu-central-1`

## KYC storage authentication — S3 Signature V4

The Worker now uses the Supabase S3-compatible endpoint with AWS Signature Version 4. The project endpoint is:

`https://gigpuswnmzycqbsuxjxk.storage.supabase.co/storage/v1/s3`

Enable the S3 protocol in Supabase Storage configuration and generate an S3 access-key pair. Configure the following **Cloudflare Worker secrets** on production Worker `11investor`:

1. `SUPABASE_S3_ACCESS_KEY_ID` — S3 Access Key ID.
2. `SUPABASE_S3_SECRET_ACCESS_KEY` — S3 Secret Access Key.

The signing region is `eu-central-1`. Do not put these credentials in GitHub, frontend code, chat, or public documentation. Supabase S3 access keys grant full S3 access across all buckets and bypass Storage RLS; they are server-only credentials. Restrict the Worker code to the KYC bucket and rotate the pair if exposed.

The former `SUPABASE_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_JWT` values are no longer used by this storage implementation. They can be removed from Worker settings after the S3 connection is validated.

## KYC upload flow

The Worker accepts authenticated multipart form data at `POST /api/v1/kyc`. Required parts are `document_country`, `document_type`, `id_front`, `id_back`, and `selfie_with_id`. `proof_of_address` is optional. Files are limited to 5 MB and JPEG, PNG, or PDF; file signatures are checked before storage. Objects are written to the private bucket through S3 `PutObject`; metadata is recorded in D1. Admin-only routes list and download documents; review actions require an administrator session.

The health endpoint reports storage configured only when both S3 credentials are present. This is configuration status, not proof that the key pair is valid or an upload succeeded.

## Production safety gates

- Keep the KYC bucket private.
- Use only synthetic documents for integration testing.
- Do not accept real identity documents until upload, retrieval, access isolation, malware scanning, retention/deletion controls, and privacy/data-residency review are complete.
- Deposit credit remains disabled until a trusted chain monitor is implemented.
- Withdrawals remain manual-review only; automated signing is disabled.


## Customer notifications

Authenticated customer routes:

- `GET /api/v1/notifications` — returns the signed-in user's latest 50 notifications and unread count.
- `POST /api/v1/notifications/{id}/read` — marks one notification as read, scoped to the signed-in user.
- `POST /api/v1/notifications/read-all` — marks all of the signed-in user's notifications as read.

KYC workflow events create in-app notifications:
- Successful document submission creates a pending-review notice.
- Administrator approval creates an approval notice.
- Administrator rejection creates a notice with the administrator's reason when provided.

Notifications are stored in D1 table `user_notifications`, with deduplication keys to prevent repeated events from creating duplicate notices. The customer portal displays an unread badge, inbox, individual mark-as-read actions, and mark-all-as-read. These are **in-app notifications only**; email delivery is not configured.


## Customer balance, deposit, and transaction APIs

- GET /api/v1/wallet/balances — returns the signed-in customer's assigned wallet accounts, available balance, and reserved balance. Amounts are returned in display units and exact atomic-unit strings.
- GET /api/v1/deposits — returns deposit records attributed to the signed-in customer's wallet accounts.
- GET /api/v1/transactions — returns up to 100 ledger transactions for the signed-in customer.
- GET /api/v1/withdrawals — returns the customer's withdrawal requests and status.
- POST /api/v1/withdrawals — accepts asset, network, destination_address, amount (decimal asset units; legacy amount_atomic is also accepted), and optional idempotency_key. It requires approved KYC, an assigned wallet account, a valid destination format, correct asset precision, and enough available balance. The D1 batch reserves funds and posts a double-entry ledger transaction. Client-supplied fees are ignored; the current fee is zero until a fee schedule is configured.

The wallet balance is created as zero when an administrator assigns a deposit address. No customer balance can be funded by entering a transaction hash in the portal.

## Admin withdrawal controls

- GET /api/v1/admin/withdrawals — lists requests for administrative review.
- POST /api/v1/admin/withdrawals/{id}/review with status=approved — approves the request for manual signing. Funds remain reserved. This does not sign or broadcast.
- POST /api/v1/admin/withdrawals/{id}/review with status=rejected — rejects the request and atomically returns its reservation to available balance with a reversing ledger pair.
- POST /api/v1/admin/withdrawals/{id}/broadcast with tx_hash — records a transaction hash after an operator has already broadcast it from the self-custody wallet process. It does not broadcast and does not prove chain finality.

## Bitcoin Testnet4 monitor (staging only)

The Worker has an Alchemy-backed Bitcoin Testnet4 monitor. It is not a private Bitcoin Core node and it is not Bitcoin mainnet.

- `GET /api/v1/admin/chain/bitcoin-monitor` — administrator-only monitor status.
- `POST /api/v1/admin/chain/bitcoin-scan` — administrator-only manual scan, bounded to at most two blocks per invocation.
- A Cloudflare Cron Trigger is configured for every minute; each scheduled run scans at most two blocks.
- BTC address assignment on this environment accepts Bitcoin Testnet4 address formats only and registers the address with an activation height. The testnet watchlist is separate from the main asset/network ledger mapping.
- Matching outputs are stored in `bitcoin_testnet4_outputs`, with block height/hash, transaction ID, output index, exact satoshi amount, and confirmation count. Six confirmations are recorded as confirmed.
- The monitor retains a short block-hash window for reorg checks. If it cannot find a common ancestor within the configured 12-block search window, it stops and reports manual review rather than proceeding.
- This monitor detects and confirms outputs only. It does **not** credit `wallet_balances`, write customer ledger entries, or enable deposits. The chain deposit event route remains disabled.

The administrator dashboard's Wallet Requests tab includes the RPC test, monitor status, and a **Run scan now** control. The RPC connectivity test has passed. The first monitor scan still needs to be observed in the admin dashboard after the Cron Trigger propagates or by using the manual scan control.
## Self-custody and chain monitoring gate

The new D1 wallet_balances table stores available and reserved values as exact integer atomic-unit strings. Ledger transactions include customer, asset, network, amount, description, and transaction-hash metadata. Ledger posting and balance reservation use D1 batch transactions, which run statements in order within one SQLite transaction and roll back the batch if a statement fails. [Cloudflare D1 batch documentation](https://developers.cloudflare.com/d1/worker-api/d1-database/).

Deposit credit is still disabled. A hosted Alchemy-backed Bitcoin Testnet4 staging monitor is now deployed, but there is no production-grade private monitor connected to the operator's Bitcoin Core, Ethereum execution/consensus nodes, or a TRON node. The Testnet4 monitor detects and confirms matched outputs only; it does not credit balances. The chain deposit event route remains unavailable until a production-grade monitor can verify chain events and authenticate server-to-server. Do not enable customer deposits or automated withdrawals until the node monitor, finality/reorg handling, fee schedule, offline signing procedure, and reconciliations have passed staging tests.

See SELF_CUSTODY_RUNBOOK.md for the operational workflow and remaining configuration requirements.
