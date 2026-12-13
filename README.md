# Cape Oreo Securities and Crypto

This repository contains the customer and administration portal plus the Cloudflare Worker API for Cape Oreo Securities and Crypto.

## Production services

- Customer portal: https://cape-oreo-securities-crypto.onrender.com
- Admin console: https://cape-oreo-securities-crypto.onrender.com/admin.html
- One-time admin setup: https://cape-oreo-securities-crypto.onrender.com/admin-setup.html
- API health: https://11investor.capeoreoinvestments.workers.dev/health
- API base: https://11investor.capeoreoinvestments.workers.dev
- Cloudflare Worker: `11investor` (the authoritative Worker for this project)
- Worker entry point: `src/index.ts`
- D1 database: `cape-oreo-investments-db`
- Supabase project: `Cape Oreo Investing`
- Private KYC bucket: `cape-oreo-kyc-private`

Do not deploy this project to Worker `1investor`. That name belongs to a separate deployment and must not be used by this repository's Wrangler configuration.

## Deployment

This repository's Wrangler configuration deploys the API Worker only. The Render-hosted static frontend is deployed separately from `public/`.

- Worker configuration: `wrangler.toml`
- Worker entry: `src/index.ts`
- D1 binding: `DB`
- D1 migrations: `migrations/`
- Frontend files: `public/`
- Worker deploy command: `npm run deploy`
- Type check: `npm run typecheck`
- Tests: `npm test`

Secrets are configured in Cloudflare Worker settings and must never be committed:
- `SUPABASE_SECRET_KEY` — server-side access to private KYC storage.
- `ADMIN_BOOTSTRAP_SECRET` — one-time administrator bootstrap.

Never place secrets, passwords, private keys, seed phrases, or real identity documents in GitHub or chat.

## Authentication and KYC

Customer authentication is handled by Worker routes under `/api/v1/auth/`. Passwords are hashed server-side using PBKDF2-SHA256. Session tokens are stored as SHA-256 hashes.

KYC files are stored in the private Supabase Storage bucket `cape-oreo-kyc-private`. The Worker uses the server-side `SUPABASE_SECRET_KEY`; the browser does not receive this key. The health endpoint currently reports private document storage configured and KYC enabled. Use synthetic files for integration tests until malware scanning, retention/deletion controls, privacy review and access monitoring are completed.

## Operational safeguards

- Deposit event ingestion remains disabled until a trusted blockchain monitor is independently implemented and verified.
- Wallet address assignment is admin-controlled.
- Withdrawals are manual-review only; this Worker does not sign or broadcast transactions.
- Do not accept real customer funds or represent the platform as production-ready until the security and operational blockers in `SECURITY_REVIEW.md` are resolved and independently tested.

## Project boundaries

The `11investor` Worker, this D1 database, the Supabase KYC bucket, and the Render portal above belong to Cape Oreo Securities and Crypto. Keep all changes scoped to this project. Do not modify Worker `1investor` or its separate site/backend.
