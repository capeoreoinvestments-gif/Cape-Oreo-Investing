# Cape Oreo Investing — 1investor

This repository contains the customer-facing Cape Oreo Investing website and its Cloudflare static-assets Worker.

## Production

- Website: https://1investor.capeoreoinvestments.workers.dev/
- Cloudflare Worker: `1investor`
- Deployment configuration: `wrangler.toml`
- Published site directory: `site/`
- Backend API: https://cape-oreo-backend-3.onrender.com
- Backend source repository: `capeoreoinvestments-gif/Cape-oreo-backend`
- Render service: `Cape-oreo-backend-3`

The root `wrangler.toml` is the production configuration. It serves `site/` as static assets; do not repoint it to a different Worker entry point or database.

## Site structure

- `site/index.html` — public website and customer application shell.
- `site/js/` — application modules, registration, sign-in, dashboard, account and market-data flows.
- `site/verify-email.html` and `site/reset-password.html` — customer account verification and recovery.
- `site/owner.html` and `site/owner.js` — private Owner Portal.
- `site/editor.html` — private Visual Editor.
- `site/_headers` — security and caching response headers.
- `site/sw.js` — service-worker cache and offline shell behavior.
- `tests/` — regression tests for the customer account flows, Owner Portal and repository scope.
- `.github/workflows/` — 1investor security, syntax and frontend-only production smoke checks.

## Owner interfaces

- Full Owner Portal: https://1investor.capeoreoinvestments.workers.dev/owner.html
- Visual Editor: https://1investor.capeoreoinvestments.workers.dev/editor.html

Both interfaces require owner authentication and must not be linked from the public homepage.

## Platform safeguards

Customer registration is self-service and does not require owner approval. Email verification is required before sign-in.

Deposits, withdrawals, trading, custody, asset transfers and identity-verification workflows must remain disabled unless their required providers, controls, compliance reviews and end-to-end tests are independently completed. Never display an unposted request as a completed transaction or present unavailable asset holdings as real customer assets.

## Repository scope

This repository is dedicated to 1investor. Keep only its website, owner interfaces, site assets, backend integration documentation, tests and deployment/security configuration here.