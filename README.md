# Cape Oreo Securities & Crypto

This is the designated source repository for the Cape Oreo Securities & Crypto KYC, customer account, wallet-monitoring and administration system.

## Production services

- **API Worker:** Cloudflare Worker `11investor` — https://11investor.capeoreoinvestments.workers.dev
- **Customer portal:** https://cape-oreo-securities-crypto.onrender.com
- **Administrator console:** https://cape-oreo-securities-crypto.onrender.com/admin.html
- **Database:** Cloudflare D1 database `cape-oreo-investments-db`
- **Private KYC file storage:** Supabase Storage bucket `cape-oreo-kyc-private`

The Render static-site service publishes `public/`. Browser code calls the API Worker. Privileged storage credentials and administrator bootstrap credentials stay in server-side Worker secrets.

## Repository layout

- `src/` — Worker API, authentication, KYC, ledger and blockchain-monitor code.
- `public/` — customer portal, administrator console and browser controllers.
- `migrations/` — ordered Cloudflare D1 schema migrations.
- `test/` and `tests/` — Worker, migration and portal regression tests.
- `.github/workflows/` — KYC/Worker validation and build checks.
- `wrangler.11investor.toml` — explicit configuration for the production API Worker.
- `API.md`, `SECURITY_REVIEW.md`, `PRODUCTION_READINESS.md` and `SELF_CUSTODY_RUNBOOK.md` — technical and operational documentation.

There is intentionally no generic `wrangler.toml`. Every Wrangler command must specify `wrangler.11investor.toml` so the deployment target is explicit.

## Local development and validation

Requires Node.js 22 and Python 3.

```sh
npm install
npm run typecheck
npm test
python3 -m unittest discover -s tests -v
npm run dev
```

Deploy the API only after reviewing pending D1 migrations and passing all checks:

```sh
npx wrangler d1 migrations apply cape-oreo-investments-db --remote --config wrangler.11investor.toml
npm run deploy
```

The Render portal deploys from `main` with `public/` as its root/publish directory.

## Security and operating limits

- KYC documents are stored in a private bucket; never expose storage credentials or administrator secrets in browser code or Git.
- The customer portal must never receive private keys, seed phrases, keystore passwords or signing shares.
- Bitcoin Testnet4 monitoring is staging-only and does not credit balances.
- The Bitcoin Mainnet monitor is monitoring-only. It does not credit balances or sign/broadcast transactions.
- Customer deposit crediting remains disabled until independent chain verification, idempotent ledger posting/reversal and reconciliation are complete.
- Withdrawals remain review/manual-signing only. Automated custody and signing are not configured.
- Malware scanning, documented retention/deletion, privacy/data-residency review, MFA and additional operational controls remain release gates.

Do not describe this platform as ready to accept or settle customer funds until the production-readiness blockers have been independently tested and approved.
