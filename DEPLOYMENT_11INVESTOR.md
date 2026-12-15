# 11investor KYC API deployment

This repository also contains the separate 1investor static-site deployment. **Do not change the root `wrangler.toml`** for KYC API work: it is intentionally retained for the 1investor site.

The KYC and crypto API is the Cloudflare Worker `11investor`. Its isolated Wrangler configuration is `wrangler.11investor.toml` and binds only the Cape Oreo D1 database.

Deploy only with:

```sh
npx wrangler deploy --config wrangler.11investor.toml
```

Set existing secrets through Cloudflare or Wrangler secret management; never store secret values in this repository or in browser code. Required secrets include `ADMIN_BOOTSTRAP_SECRET`, `BITCOIN_ALCHEMY_API_KEY`, `SUPABASE_S3_ACCESS_KEY_ID`, and `SUPABASE_S3_SECRET_ACCESS_KEY`. Any additional Supabase service credentials must remain server-side.

Before deployment:
1. Apply the checked-in D1 migrations to the `cape-oreo-investments-db` database.
2. Run `npm run typecheck` and the test suite.
3. Confirm the health endpoint and scheduled Testnet4 monitor.
4. Verify the admin dashboard against the KYC API.

The production KYC bucket is private. Customer deposit crediting and automated withdrawal signing remain disabled; this API is not approved for live asset settlement until Mainnet monitoring, reconciliation, and custody controls are completed.
