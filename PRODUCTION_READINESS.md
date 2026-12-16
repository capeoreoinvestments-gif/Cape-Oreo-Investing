# Production readiness — 2026-12-13

## Current infrastructure

- Production API Worker: Cloudflare Worker 11investor.
- Customer and administrator portals: Render static site, publish directory public/.
- Database: Cloudflare D1, cape-oreo-investments-db.
- KYC storage: private Supabase Storage S3-compatible bucket cape-oreo-kyc-private, 5 MB limit, JPEG/PNG/PDF.
- Supabase project region: eu-central-1.
- KYC storage credentials are server-side Cloudflare secrets only. Never expose their values in source code, the browser, or support messages.

## KYC storage verification

The production Worker uses the Supabase S3-compatible endpoint with AWS Signature Version 4. The administrator-only synthetic storage test performs upload, download, content-hash verification, and deletion. The test passed in production. Customer KYC upload and the administrator review flow were also exercised; the KYC decision and audit record were persisted.

The bucket is private. Malware scanning, retention/deletion automation, privacy notices, and data-residency review remain outstanding before broad production use of real identity documents.

## Customer portal and notifications

The live customer portal includes:
- Customer notifications inbox, unread count, mark-one-read and mark-all-read.
- KYC status, review date, and administrator rejection feedback.
- Wallet address list and wallet request form.
- Available/reserved balance summary.
- Deposit activity, transaction history, and withdrawal history views.

Notifications are in-app only; outbound email delivery is not configured.

## Self-custody ledger and withdrawal changes

Migration 0004_self_custody_ledger.sql was committed and applied to production D1. It adds:
- wallet_balances with exact integer atomic-unit strings for available and reserved amounts.
- Ledger transaction metadata for customer, asset, network, amount, description, and transaction hash.
- Withdrawal idempotency support and indexes.

The production Worker 11investor was updated and read back from Cloudflare. The customer withdrawal route now requires approved KYC, an assigned wallet, a network-compatible destination address, valid decimal precision, and sufficient available balance. It uses a D1 atomic batch to reserve funds and create the double-entry reservation. A concurrent balance change causes the request to fail rather than overspend.

The administrator workflow now:
- Approves a request for manual signing only; it does not broadcast.
- Releases reserved funds to available balance if a pending request is rejected.
- Records a transaction hash only after an operator has broadcast from the self-custody wallet process.
- Leaves funds reserved until independent node confirmation.

The customer portal displays the requested amount in asset units. No private key, seed phrase, or signing share is stored in Cloudflare, Render, the browser, or D1.

### Bitcoin Testnet4 staging monitor (not a production deposit service)

- Alchemy Testnet4 RPC connectivity was confirmed with the administrator-only `getblockcount` test.
- Worker `11investor` now includes a bounded block scanner using `getblockhash` and `getblock` verbosity 2. A one-minute Cron Trigger is configured, with at most two blocks scanned per invocation.
- BTC address assignment on this environment now requires a Bitcoin Testnet4 address and registers it with a scan activation height.
- Matched outputs are recorded in a dedicated Testnet4 monitor table and confirmations are tracked at six blocks. A short reorg window is retained; a deeper reorg causes the monitor to stop for manual review.
- The monitor does not post ledger entries or credit customer balances. It is hosted-provider based, not a private Bitcoin Core node. No Bitcoin wallet accounts, watchlist addresses, or matched outputs existed at the deployment check.
- The administrator dashboard now exposes monitor status and a manual **Run scan now** control. The first successful scheduled/manual scan still needs runtime observation.

## Production deposit crediting remains disabled

There is a Bitcoin Testnet4 staging monitor, but no production chain monitor connected to the operator's Bitcoin Core, Ethereum execution/consensus nodes, or a TRON node. No customer balances are credited. The chain deposit event endpoint remains disabled. Testnet activity is not customer funds and must not be represented as withdrawable value.

There is no production chain monitor connected to Bitcoin Core, Ethereum execution/consensus nodes, or a TRON node. The chain deposit event endpoint remains disabled. No customer balances are credited from manually entered transaction hashes or administrator assertions.

The current D1 verification returned zero rows in wallet_accounts, wallet_balances, withdrawal_requests, chain_deposits, ledger_transactions, and ledger_entries at the time of the check. There are therefore no ledger-funded withdrawals available to process.

To enable deposits, the operator must provision a private monitor that verifies network identity, contract/event data, destination address, exact atomic amount, confirmation/finality, duplicate references, and reorgs using the operator's own nodes. Its server-to-server authentication and RPC endpoints are not configured yet. The supported network list also needs confirmation against the chains actually operated.

## Validation already performed

- D1 migration and required columns/indexes applied successfully.
- Worker 11investor deployment accepted by Cloudflare and read-back verified for balance, reservation, release, and manual-broadcast routes.
- Render static-site deployments for customer and admin UI changes reached live status.
- Supabase security/performance/health issue scan returned no findings at the time of the check.

## Remaining release blockers

- No chain monitor or chain-crediting flow.
- No independent outgoing-transaction reconciliation or reorg reversal process.
- No offline signing integration, multisignature policy, hot-wallet limit, sweep process, or operational fee schedule.
- Customer and administrator UI changes still require browser-based staging tests for ownership isolation, idempotency, concurrent reservations, rejection/release, and broadcast recording.
- KYC Worker source parity was restored for the deployed Bitcoin Testnet4 monitor, its administrator endpoints, and BTC watchlist registration. The TypeScript project check now passes in GitHub Actions.
- CI regression coverage now passes 10 tests across Bitcoin address/height/value validation and bounded multipart parsing, including oversized requests without a Content-Length header.
- The KYC customer portal and administrator bootstrap page now load same-origin external scripts under a strict script CSP; inline script blocks and inline event-handler attributes were removed from those pages.
- The KYC multipart parser now enforces the 22 MiB request limit while consuming the request stream, even when Content-Length is missing. Existing 5 MiB per-file and MIME/signature checks remain in place.
- The December 15 KYC hardening release is already present in the production Worker and portal. The current Bitcoin Mainnet monitor work is a separate draft change in PR #30; it has passed CI but has not been merged, deployed, or migrated into production D1.
- Email verification, MFA, login throttling, security monitoring, incident response, and operational runbooks need further completion.
- KYC malware scanning, retention/deletion automation, privacy and data-residency review are outstanding.

**NO-GO for accepting customer deposits, crediting balances, or paying withdrawals until the private node monitor, custody controls, fee policy, reconciliations, and end-to-end staging tests are implemented and verified.**


## Repository and deployment scope — December 16, 2026

This repository is the designated source for Cape Oreo Securities & Crypto. The legacy website, owner/editor portal, unrelated scripts and their build/deployment files are removed from the project tree. The KYC/crypto API and portal are the only application maintained here.

- `wrangler.11investor.toml` is the sole Wrangler configuration and explicitly targets Worker `11investor`.
- The Render customer/admin portal publishes only the `public/` directory.
- Login failures are rate-limited per account/IP (8 per account/IP combination and 30 per IP per 15 minutes); registration is limited to five attempts per IP per hour; admin bootstrap is limited to five attempts per IP per hour.
- KYC uploads are limited to three attempts per customer per day. Each document remains capped at 5 MiB and is checked against JPEG, PNG or PDF MIME type and file signature. The total multipart request is capped at 22 MiB.
- Password verification uses a dummy hash for unknown accounts and constant-time digest comparison. Administrator sessions are limited to 12 hours; sessions for users not marked active are rejected. JSON request bodies are capped at 64 KiB.
- API responses include HSTS, frame denial, content-type protection, no-referrer and permissions-policy headers. Customer/admin pages use a restrictive same-origin script CSP and external browser controllers.
- D1 migration `0002_security_rate_limits.sql` provides per-scope rate-limit counters.
- Cloudflare Worker observability is enabled with 10% sampled logs, 5% sampled traces and query-string redaction.
- First-administrator creation uses a single conditional database insert so concurrent bootstrap requests cannot create multiple initial administrators.

## Remaining release blockers

- KYC malware scanning, documented retention/deletion automation, privacy-notice review and data-residency review remain outstanding.
- Bitcoin Testnet4 monitoring is staging-only. A production Mainnet monitor and independent deposit reconciliation have not been proven.
- Customer deposit crediting remains disabled. Automated withdrawal signing/custody is not configured; withdrawals remain manual-review/manual-signing only.
- Do not accept customer funds or represent balances as settled until the chain-monitoring, reconciliation, custody, payout and end-to-end controls have been tested and approved.


## Bitcoin Mainnet monitor implementation — staged build

The isolated build branch `build/11investor-bitcoin-mainnet-monitor` adds a separate Bitcoin Mainnet scanner and administrator controls for Worker `11investor`.

- `src/bitcoin-mainnet.ts` uses Alchemy's Bitcoin Mainnet JSON-RPC endpoint. It verifies `getblockchaininfo.chain === "main"`, reads block height/hash and full block transactions, and validates registered addresses with `validateaddress`.
- Mainnet state is kept in separate `bitcoin_mainnet_*` tables. It does not reuse Testnet4 scan state or output records.
- Migration `0006_bitcoin_mainnet_monitor.sql` adds an explicit `chain` label to deposit addresses (existing records default to `testnet4`) and creates separate Mainnet watchlist, scanned-block, monitor-state and output tables.
- The Worker configuration defaults `BITCOIN_MAINNET_MONITOR_ENABLED = "false"`. The scheduled Mainnet scanner is therefore off until the migration is approved/applied, the Mainnet RPC probe passes, and an operator explicitly enables it.
- The admin dashboard now has a Mainnet RPC probe, monitor state, manual scan control, output history and a control to register an externally generated Mainnet address to an existing BTC wallet account. The customer portal displays the address chain so Testnet4 and Mainnet are not confused.
- Mainnet scanning only detects and tracks outputs. It does not credit balances, approve withdrawals, sign transactions or broadcast funds.
- Before migration 0006 is applied, the customer address API falls back to the existing Testnet4 label. The Mainnet scan and address-registration endpoints return a safe disabled/schema-pending response.

This branch has not been merged or deployed. Migration 0006 has not been applied to production D1. No Mainnet addresses have been registered and no real funds have been accepted or moved.

### Mainnet activation gates

1. Pass the isolated Worker typecheck, unit tests, portal security tests and Wrangler dry run.
2. Apply migration 0006 to the existing production D1 database after explicit approval.
3. Deploy only with `wrangler.11investor.toml`; the repository intentionally has no generic Wrangler configuration.
4. Run the administrator-only Mainnet RPC test and confirm the provider reports chain `main`, the current tip, block hash and verbosity-2 block data.
5. Register an externally generated address from the operator's approved custody process, then verify a controlled Mainnet transaction and confirmation/reorg behavior.
6. Keep customer crediting disabled until independent deposit reconciliation, ledger posting/reversal tests, and a separately configured custody/signing and payout process are completed.

Alchemy's standard Bitcoin JSON-RPC methods used here are separate from its indexed UTXO API add-on. This build does not depend on the paid indexed UTXO endpoints.


## Verified release snapshot — 2026-12-16 16:40 UTC

This section supersedes older deployment-status statements above where they conflict with the verified state below.

### API deployment and automated validation

- The integrated application API is deployed to Cloudflare Worker `11investor`, production version 74 (version ID `a706ec0c-bc41-4ede-8bad-7b5bfd4c68de`), at 100% traffic allocation.
- The deployed source is commit `99375219840924a1e89bfe92a6370c648b695464` on `fix/alchemy-bitcoin-rpc-diagnostics`.
- GitHub Actions run `49848723532` completed successfully. It passed dependency installation, TypeScript typecheck, unit tests, Python migration/security regression tests, browser JavaScript syntax checks, target isolation checks, Bitcoin Mainnet gating checks, Wrangler dry-run bundle validation, deployment to `11investor`, and the production health/safety smoke test.
- The smoke test checked the production `/health` response and verified: API status is `ok`; automated signing is false; chain crediting remains disabled pending Mainnet reconciliation; Bitcoin Mainnet monitor is not configured/enabled; Ethereum monitor flag is true; TRON monitor flag is false.
- Cloudflare version metadata confirms the existing D1 binding and secret bindings remain present. No secret values are included in this repository or this report.

### Network and settlement boundary

- Bitcoin Mainnet monitoring remains disabled. Do not enable it solely because scanner code or a migration exists; the RPC probe, chain identity, watchlist, block continuity, confirmation/reorg handling and operational monitoring must be independently reviewed.
- Ethereum monitoring is configured on, but this does not establish that deposits are safely credited or that Ethereum settlement is production-approved.
- TRON monitoring remains disabled.
- Automated signing and customer ledger crediting remain disabled. Manual withdrawal approval is not signing or broadcasting.
- The production health check proves the reported API health and safety flags, not end-to-end chain correctness, custody safety, or customer-funds readiness.

### Portal deployment status

- The Render static portal service is `cape-oreo-securities-crypto`, configured to deploy branch `main` with root directory `public`.
- The latest Render deployment attempt failed because `public/` does not exist on the configured `main` branch. The previously live portal deployment remains in place; it has not been overwritten by the failed attempt.
- The integrated portal exists on development branch `fix/alchemy-bitcoin-rpc-diagnostics`. The Render branch mismatch must be corrected through a supported Render service configuration change before the current portal source can be deployed. No speculative service recreation or unsafe branch merge was performed.

### Source-of-truth release decision

**API deployment: successful. Portal source alignment: blocked. Overall product: NOT READY for real customer funds or broad real-identity collection.** Outstanding controls include browser-based end-to-end tests, malware scanning and KYC retention/privacy controls, administrator MFA, verified production blockchain reconciliation, custody/signing controls, payout limits and operational incident/backup procedures.


## Release and hosting follow-up — 2026-12-16 16:55 UTC

- GitHub Actions run `49851791370` for commit `2fc74a219206d06e381ccb99d495766c49aba02a` completed successfully. All workflow steps passed, including dependency installation, typecheck, unit tests, Python security/migration tests, browser JavaScript syntax checks, exclusive `11investor` target validation, Bitcoin Mainnet gating, Wrangler bundle validation, deployment to `11investor`, and the production health/safety smoke test.
- The customer portal now hides TRC20 from the customer network selector while TRON is disabled and clearly warns that customer deposits are not approved for production crediting. This is a customer-safety disclosure, not activation of deposit support.
- The correct Render workspace has been confirmed as **Cape Oreo Infrastructure** (workspace ID `tea-dcf8u60m7kps73djlcd0`). The existing static site `cape-oreo-securities-crypto` is in that workspace and remains configured to deploy from Git branch `main`, root directory `public`.
- The workspace also contains a separate paused Blueprint named `Cape Oreo KYC Portal` using branch `fix/kyc-render-rootdir-isolation`. It is not the active static site and has not been modified.
- The Render static site's configured Git branch still does not contain the integrated portal's `public/` directory. The portal deployment remains blocked pending a supported update of that existing service's branch configuration to the branch containing the integrated portal. No new Render service was created, no paused Blueprint was resumed, and no unrelated project was changed.


### API-side network enforcement — 2026-12-16

- The API now rejects TRC20 wallet-address requests, admin address assignments and withdrawal requests unless the TRON monitor flag is explicitly enabled and its API credential is present.
- This closes the direct-API path as well as hiding TRC20 in the customer interface. The current production setting remains disabled; this change does not enable TRON.
- Commit: `81c79a812eb7f9fe73a9ba18a279a3c3f860d16c`. CI/deployment verification is pending; do not treat this change as production-active until the workflow completes successfully.
