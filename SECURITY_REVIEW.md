# Security review — 2026-12-16

## Release decision

**NO-GO for customer deposits, customer balance crediting, automated withdrawals, or broad collection of real identity documents.** The deployed system has KYC, authentication, rate-limiting, private-document storage and withdrawal-reservation controls, but it is not a production custody or settlement platform.

## Verified controls in the current KYC/crypto release

- Customer and administrator access uses bearer sessions stored as hashes in D1. Administrator sessions are limited to 12 hours; inactive accounts are rejected.
- Login attempts are limited to 8 per account/IP combination and 30 per IP per 15 minutes. Registration and first-administrator bootstrap are limited to five attempts per IP per hour.
- First-administrator creation uses one conditional D1 insert guarded by `NOT EXISTS`, avoiding the earlier count-then-insert race.
- Password verification uses a dummy hash for unknown accounts and constant-time digest comparison. Password derivation uses PBKDF2-SHA256 at 100,000 iterations, constrained by the Workers runtime; a stronger authentication/KDF option remains a hardening item.
- KYC upload attempts are limited to three per customer per day. Each file is limited to 5 MiB and checked for JPEG, PNG or PDF MIME type and file signature. The multipart request is capped at 22 MiB even when `Content-Length` is missing.
- KYC documents are stored in the private Supabase S3-compatible bucket using server-side Signature V4 credentials. Production-readiness checks previously verified synthetic upload, read-back, content hash and deletion. No storage credential is sent to the browser.
- Customer and admin pages use external same-origin scripts with a restrictive script CSP; inline scripts and event-handler attributes are rejected by regression tests.
- API responses include HSTS, frame denial, content-type protection, no-referrer and permissions-policy headers. CORS is limited to the Render portal origin.
- Cloudflare observability is configured with sampled logs/traces and query-string redaction.
- Withdrawals require approved KYC, an assigned wallet, chain-compatible address syntax, valid asset precision and sufficient available balance. D1 batches reserve funds and create double-entry reservation entries. An administrator can approve for manual signing or reject and release the reservation; the Worker does not sign or broadcast.

## Blockchain monitoring and settlement boundaries

- The Bitcoin Testnet4 monitor is deployed for staging. It scans bounded block ranges and tracks confirmations/reorgs, but never credits balances. Testnet coins are not customer funds.
- The Bitcoin Mainnet monitor code is staged and has not yet been deployed or migrated into production D1. It is configured off by default, and its outputs are monitoring records only.
- Ethereum/ERC-20 and TRON/TRC-20 production monitors are not configured.
- `POST /api/v1/chain/deposit-event` remains disabled and returns `trusted_chain_monitor_not_deployed`. Customer balances are not credited from customer-submitted hashes or administrator assertions.
- Withdrawal approval is not a broadcast. There is no configured custody signer, hardware-wallet integration, automated payout or independent outgoing-transaction reconciliation.

## Remaining high-priority risks

1. **KYC compliance controls:** malware scanning, formal retention/deletion automation, privacy notices, data-residency review and a documented incident/breach process remain outstanding. Do not accept broad volumes of real identity documents before these controls are approved.
2. **Authentication assurance:** email verification, MFA (especially for administrators), password reset/recovery controls and a stronger password hashing/authentication service remain outstanding.
3. **Settlement assurance:** production node/provider connectivity, network identity, contract/event verification, confirmation/finality policy, duplicate handling, reorg reversals, idempotent ledger posting and reconciliation are incomplete.
4. **Custody and withdrawals:** signing keys must remain outside the Worker, D1, Render, GitHub and browser. A separately controlled custody/HSM/MPC or hardware-wallet process, dual approval, withdrawal limits, fee policy, broadcast and confirmation process are required.
5. **Operational resilience:** complete alerting, audit-log review, backup/restore exercises, key rotation, access reviews, incident drills and browser-based staging tests for ownership isolation and concurrent reservations.
6. **Deployment assurance:** deploy only with `wrangler.11investor.toml`; review D1 migrations before applying them. Never add production secret values to source control or CI logs.

## Review scope and limitations

This is a source/configuration review and release-readiness snapshot, not a penetration test, legal opinion, compliance certification, custody audit or proof of live RPC connectivity. Runtime statements must be re-verified after each deployment.


## Verified deployment correction — 2026-12-16 16:40 UTC

The earlier statement above that the Bitcoin Mainnet monitor code is not deployed is stale. The current integrated Worker deployment is version 74 on Worker `11investor`; its production configuration explicitly keeps `BITCOIN_MAINNET_MONITOR_ENABLED=false`. GitHub Actions run `49848723532` passed the post-deployment health/safety smoke test. The D1 binding and seven secret bindings were retained in the deployed version metadata.

This correction does not change the release decision: Bitcoin Mainnet monitoring remains off; Ethereum monitoring is configured on; TRON remains off; automated signing and customer balance crediting remain disabled. A successful API health check is not a chain reconciliation, custody audit, penetration test, legal review, or approval to accept customer funds. The Render portal deployment is still blocked by its configured `main` branch lacking the configured `public/` root directory.
