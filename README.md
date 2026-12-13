# Cape Oreo Investing — 1investor

This repository is the customer-facing **1investor / Cape Oreo Investing** website. It is a separate project from Cape Oreo Securities and Crypto.

## Production deployment

- Customer website: https://1investor.capeoreoinvestments.workers.dev/
- Cloudflare Worker: `1investor`
- Worker configuration: `wrangler.toml`
- Static assets: `site/`
- Frontend repository: `capeoreoinvestments-gif/Cape-Oreo-Investing`, branch `main`
- Backend API: https://cape-oreo-backend-3.onrender.com
- Backend repository: `capeoreoinvestments-gif/Cape-oreo-backend`, branch `main`
- Render service: `Cape-oreo-backend-3`

The Cloudflare Worker serves the website and its static owner-only pages. The Render service is the API backend; it is not the customer-facing website.

## Owner interfaces

Both owner interfaces are separate, unlinked pages served by the same Cloudflare Worker:

- **Full Owner Portal:** https://1investor.capeoreoinvestments.workers.dev/owner.html
  - Files: `site/owner.html`, `site/owner.js`
  - Includes administrative areas such as users, deposits, withdrawals, KYC, tickets, settings, audit and security.
- **Visual Editor:** https://1investor.capeoreoinvestments.workers.dev/editor.html
  - File: `site/editor.html`
  - Used for visual site content, plans, wallets and editor publishing.

Both interfaces call the Render API at `https://cape-oreo-backend-3.onrender.com` and require owner authentication. Do not link either page from the public homepage.

## Platform scope and safeguards

Cape Oreo Investing is the investing-platform project, with market information, account tools, plans, dashboard experiences and risk disclosures. It is not the separate crypto-only KYC transaction-processing project.

Deposits and withdrawals are controlled by backend feature flags and must remain disabled until the relevant receiving, custody, settlement and payout workflows have been independently reviewed and approved. Do not represent a pending request as a completed blockchain transfer.

## Project separation — important

The following belong to a different project and must not be configured, deployed or documented as 1investor:

- Cape Oreo Securities and Crypto
- Cloudflare Worker `11investor`
- Its separate Render customer/admin portal
- Its dedicated KYC transaction-processing database, secrets and deployment

Keep repositories, Workers, services, domains, secrets, databases and deployment changes scoped to the correct project.
