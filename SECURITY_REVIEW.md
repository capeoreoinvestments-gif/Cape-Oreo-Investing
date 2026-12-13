# Security review — 2026-12-13

## Executive decision

**NO-GO for production funds or real customer identity documents.** The deployed Worker is an application scaffold with authentication and request workflows, not a production custody, deposit-monitoring, or withdrawal system. Do not publish deposit addresses, accept customer deposits, or represent withdrawals as executable until the blockers below are resolved and independently tested.

## Critical findings

1. **Deposit events are trusted assertions, not independently verified chain activity.** `POST /api/v1/chain/deposit-event` trusts caller-supplied transaction hash, destination, asset, amount, confirmation count, required-confirmation count, and block height. The shared secret authenticates the caller but does not prove the blockchain event. A caller holding the secret can submit fabricated deposits. The endpoint can credit a deposit without an RPC/node proof.
2. **No actual blockchain monitor is deployed.** There is no service polling Bitcoin, Ethereum, or Tron, no provider configuration, no cursor/reorg handling, and no independent confirmation policy.
3. **Withdrawal approval is not a funds-safe workflow.** The API accepts requests without checking available balance, reserving funds, or enforcing per-chain address validation. Admin approval only changes a status; there is no custody signer, transaction construction, broadcast, or confirmation tracking. No real withdrawal can be executed safely.
4. **Ledger accounting is incomplete.** Deposit credit writes a single credit entry; there is no complete balanced double-entry accounting model or authoritative available-balance calculation/hold model. This cannot be used as a customer balance ledger.
5. **KYC upload is not safe to activate yet.** The handler creates the submission record before validating all required files. Missing or invalid files can leave incomplete submissions, and a later upload failure can leave partial objects. File MIME types are client-provided and are not verified against file signatures; there is no malware scanning or retention/deletion workflow.

## High findings

6. **No rate limiting or abuse controls** on registration, login, bootstrap, KYC, or withdrawal endpoints. Add per-IP and per-account limits, credential-stuffing protection, and alerting.
7. **No email verification or MFA** for customers or administrators. Admin access should require MFA and stronger session controls.
8. **Bootstrap race condition:** the endpoint checks the admin count and then inserts separately. Concurrent first-use requests could race. Make bootstrap atomic using a transaction/unique singleton guard and disable/remove the bootstrap path after initialization.
9. **Chain event retry edge case:** the chain deposit is inserted before ledger writes. If ledger posting fails, a retry can hit the duplicate row and return without repairing the uncredited deposit. Implement a durable idempotent state machine and reconciliation.
10. **No destination validation** for BTC, TRON, or EVM address formats/checksums, and no chain-specific amount/precision policy.
11. **Operational observability is disabled** for the Worker. Enable structured redacted logs, alerts, audit monitoring, and incident response.
12. **No independent custody architecture.** Private keys/seed phrases must never be stored in Worker variables, D1, KV, GitHub, or chat. Use a reputable custody provider or HSM/MPC/multisig design with dual control and withdrawal limits.

## Storage recommendation

Cloudflare Workers KV has a Free-plan allowance of 1 GB stored data, 100,000 reads/day, 1,000 writes/day, and 25 MiB maximum value size. It can be bound privately to a Worker and used for low-volume encrypted test files, but it is globally distributed key-value storage, not a purpose-built KYC document vault. Do **not** move real identity documents into KV until data residency, privacy obligations, encryption/key management, retention, and deletion requirements have been reviewed. R2 is the appropriate Cloudflare object-storage product, but the account has not enabled it.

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

Reviewed repository source `src/index.ts`, D1 migrations `0001_initial.sql` and `0002_auth_and_wallet_requests.sql`, and API documentation. This is a code/configuration review, not a penetration test, legal opinion, compliance certification, or proof of runtime correctness.
