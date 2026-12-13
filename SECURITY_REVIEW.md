# Security review — 2026-12-13

## Executive decision

**NO-GO for production funds or real customer identity documents.** The deployed Worker is an application scaffold with authentication and request workflows, not a production custody, deposit-monitoring, or withdrawal system. Do not publish deposit addresses, accept customer deposits, or represent withdrawals as executable until the blockers below are resolved and independently tested.

## Critical findings

1. **Deposit events are trusted assertions, not independently verified chain activity.** `POST /api/v1/chain/deposit-event` trusts caller-supplied transaction hash, destination, asset, amount, confirmation count, required-confirmation count, and block height. The shared secret authenticates the caller but does not prove the blockchain event. A caller holding the secret can submit fabricated deposits. The endpoint can credit a deposit without an RPC/node proof.
2. **No actual blockchain monitor is deployed.** There is no service polling Bitcoin, Ethereum, or Tron, no provider configuration, no cursor/reorg handling, and no independent confirmation policy.
3. **Withdrawal approval is not a funds-safe workflow.** The API accepts requests without checking available balance, reserving funds, or enforcing per-chain address validation. Admin approval only changes a status; there is no custody signer, transaction construction, broadcast, or confirmation tracking. No real withdrawal can be executed safely.
4. **Ledger accounting is incomplete.** Deposit credit writes a single credit entry; there is no complete balanced double-entry accounting model or authoritative available-balance calculation/hold model. This cannot be used as a customer balance ledger.
5. **KYC storage is configured but not yet end-to-end verified.** The handler validates required files before creating the submission, checks JPEG/PNG/PDF file signatures, applies a 5 MB limit, and attempts cleanup of uploaded objects and database rows if an upload fails. Documents are routed to the private Supabase Storage bucket `cape-oreo-kyc-private`. The production Worker `11investor` now has the `SUPABASE_SECRET_KEY` binding and its health endpoint reports private storage configured. A synthetic upload and authenticated admin download have not yet been successfully exercised. Malware scanning, formal retention/deletion controls, and a documented data-residency/privacy assessment remain outstanding.

6. **Password hashing work factor is constrained by the Worker runtime.** The previous 310,000-iteration PBKDF2-SHA256 configuration failed because Cloudflare Workers rejects PBKDF2 iteration counts above 100,000. The Worker is now set to 100,000 so registration can execute, but this is below current OWASP PBKDF2-SHA256 recommendations. Migrate to Argon2id or a dedicated authentication service with a stronger work factor before production onboarding.

## High findings

6. **No rate limiting or abuse controls** on registration, login, bootstrap, KYC, or withdrawal endpoints. Add per-IP and per-account limits, credential-stuffing protection, and alerting.
7. **No email verification or MFA** for customers or administrators. Admin access should require MFA and stronger session controls.
8. **Bootstrap race condition:** the endpoint checks the admin count and then inserts separately. Concurrent first-use requests could race. Make bootstrap atomic using a transaction/unique singleton guard and disable/remove the bootstrap path after initialization.
9. **Chain event retry edge case:** the chain deposit is inserted before ledger writes. If ledger posting fails, a retry can hit the duplicate row and return without repairing the uncredited deposit. Implement a durable idempotent state machine and reconciliation.
10. **No destination validation** for BTC, TRON, or EVM address formats/checksums, and no chain-specific amount/precision policy.
11. **Operational observability is disabled** for the Worker. Enable structured redacted logs, alerts, audit monitoring, and incident response.
12. **No independent custody architecture.** Private keys/seed phrases must never be stored in Worker variables, D1, KV, GitHub, or chat. Use a reputable custody provider or HSM/MPC/multisig design with dual control and withdrawal limits.

## Storage configuration

A private Supabase Storage bucket named `cape-oreo-kyc-private` has been created in the `Cape Oreo Investing` project. It is non-public, accepts JPEG, PNG and PDF files, and enforces a 5 MB per-file limit. The Worker source uses the Supabase Storage API with a server-side `SUPABASE_SECRET_KEY`; the production `11investor` Worker has this secret binding configured. No browser client key is used for KYC document access. Storage RLS is not opened to anonymous or authenticated browser clients; the Worker secret is privileged and must remain server-side.

The integration is a storage transport, not a complete KYC compliance program. Malware scanning, data-residency/privacy assessment, retention and deletion schedules, access logging, and incident response still require implementation and review.

## Required remediation before production

- Choose a compliant private document-storage provider and define data residency/retention; add encryption with a dedicated key-management design.
- Fix KYC upload validation/atomicity, file signature checks, size limits, malware scanning, access logging, and deletion.
- Build chain-specific monitors using trusted node/provider APIs; monitor Bitcoin, Tron, and EVM independently; verify destination, token contract, amount, confirmations, finality, and reorgs server-side.
- Never accept caller-supplied confirmation thresholds as authoritative. Keep network policy on the server.
- Implement idempotent deposit state transitions and balanced double-entry accounting with reconciliation.
- Implement withdrawal balance holds, risk checks, address validation, approval separation, signing policy, broadcast, and confirmation tracking through a custody/HSM/MPC provider.
- Add admin MFA, email verification, rate limits, CSRF/CORS policy for any browser session design, security headers, structured redacted logs, alerts, backups, restore tests, and incident runbooks.
- Run automated tests and independent penetration/security review against staging with synthetic data.

## Scope of this review

Reviewed repository source `src/index.ts`, D1 migrations `0001_initial.sql` and `0002_auth_and_wallet_requests.sql`, and API documentation. The Wrangler configuration targets Worker `11investor` and its existing D1 database. This is a code/configuration review, not a penetration test, legal opinion, compliance certification, or proof of runtime correctness.
