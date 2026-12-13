# Cape Oreo Securities and Crypto — Transaction Processing and KYC

This repository contains the new implementation for Cape Oreo Securities and Crypto. It is separate from the legacy backend repository.

## Live infrastructure

- Customer portal: https://cape-oreo-securities-crypto.onrender.com
- Administrator console: https://cape-oreo-securities-crypto.onrender.com/admin.html
- Static frontend deployment: Render, automatic deploy from `main`

- Cloudflare Worker: `11investor`
- API base URL: https://11investor.capeoreoinvestments.workers.dev
- Cloudflare D1: `cape-oreo-investments-db`
- D1 binding: `DB`
- Region: Western Europe
- SQL schema: applied (customer accounts, auth sessions, KYC, wallet accounts, deposit addresses, chain deposits, withdrawals, ledger and audit log).
- Worker deployment: active with 100% traffic allocation.

## Platform scope

This platform is limited to crypto transaction processing, wallet and deposit-address requests, KYC verification, deposit monitoring, withdrawal review, reconciliation, and administrative audit. It is not an investment-return, stock-trading, or forex-trading platform.

## Implemented API workflows

- Customer registration, login, logout and 7-day bearer sessions.
- Password hashing with PBKDF2-SHA256; only session-token hashes are stored.
- One-time admin bootstrap endpoint protected by a Cloudflare Worker secret.
- KYC submission/status and admin review endpoints; private document storage requires the R2 binding.
- KYC approval gate for wallet address requests and withdrawal requests.
- Admin-controlled assignment of deposit addresses.
- Server-to-server deposit event ingestion protected by a monitor secret, idempotent on transaction/output reference, and confirmation-threshold gated by the trusted monitor.
- Withdrawal request queue and manual admin review.
- Double-entry style ledger records and admin audit log.

See [API.md](./API.md) for endpoint details and configuration.

## Outstanding activation requirements

1. **R2 is not enabled on the Cloudflare account yet.** Enable R2 in the Cloudflare Dashboard, create a private bucket named `cape-oreo-kyc-private` in the EU region, and bind it as `KYC_DOCUMENTS` on Worker `11investor`. Until then, KYC document upload/download is unavailable.
2. Set Worker secrets `ADMIN_BOOTSTRAP_SECRET` and `CHAIN_MONITOR_SECRET` in Workers & Pages → 11investor → Settings → Variables and Secrets.
3. Call the one-time admin bootstrap endpoint using the secret, then sign in as the administrator.
4. Operate a trusted blockchain monitor that independently verifies on-chain transactions before calling the deposit event endpoint.
5. Assign deposit addresses only from a reviewed custody setup. This application does not generate private keys.
6. Withdrawals are review-only. No private key storage, transaction signing, or blockchain broadcasting is implemented.

## Security and production readiness

This is an implementation foundation requiring deployment hardening before handling real customer funds or identity documents. Add email verification, MFA, rate limiting, monitoring/alerting, backups and restore drills, independent security review, and a separately secured HSM/offline/multisig custody and signing process. Never put seed phrases or private keys in this Worker, D1, GitHub, or chat.

## Local development

Node.js 20+:

```sh
npm install
npm run typecheck
npm test
npm run dev
```
