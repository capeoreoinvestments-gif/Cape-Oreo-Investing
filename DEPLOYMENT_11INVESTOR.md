# Production deployment — Cape Oreo Securities & Crypto

## Target services

- Cloudflare API Worker: `11investor`
- Wrangler configuration: `wrangler.11investor.toml`
- Customer/admin portal: Render static site, branch `main`, root directory `public`
- D1 database: `cape-oreo-investments-db`
- Private KYC storage: Supabase bucket `cape-oreo-kyc-private`

The Wrangler configuration explicitly names the API Worker. Do not run Wrangler without `--config wrangler.11investor.toml`.

## Pre-deployment checks

```sh
npm install
npm run typecheck
npm test
python3 -m unittest discover -s tests -v
npx wrangler deploy --dry-run --config wrangler.11investor.toml
```

Confirm that production D1 is the existing `cape-oreo-investments-db` and that the Worker has its required secrets configured server-side. Secret values must never be added to this repository, frontend code, build logs or support messages.

## Apply database migrations

Review migration history and pending SQL before applying it to production:

```sh
npx wrangler d1 migrations apply cape-oreo-investments-db --remote --config wrangler.11investor.toml
```

Migration `0006_bitcoin_mainnet_monitor.sql` adds a separate Mainnet monitor schema and chain labels. It does not credit customer balances or move funds. Verify earlier migrations are already present and review the SQL before applying pending migrations.

## Deploy the API

```sh
npm run deploy
```

This deploys only the Worker named in `wrangler.11investor.toml`. The Mainnet monitor flag remains `false` by default. Keep it disabled until the administrator-only Mainnet RPC test, controlled address registration, confirmation/reorg tests and operational review pass.

## Portal deployment and verification

The Render static-site service automatically deploys changes from `main` with `public/` as its root/publish directory. Verify:

- Customer portal loads and supports registration and sign-in.
- Admin console loads and accepts only an administrator session.
- KYC document access remains administrator-only.
- Customer records are visible only to the owning customer or an authorized administrator.
- The Worker health route reports configuration without disclosing secret values.
- Mainnet monitoring and customer deposit crediting remain disabled.

## Settlement safeguards

This application does not provide automated custody or signing. Approving a withdrawal is a manual operational review, not a broadcast. Do not accept customer funds or represent balances as withdrawable until trusted chain monitoring, deposit reconciliation, ledger credit/reversal logic and independently controlled signing/payout procedures are implemented and tested.
