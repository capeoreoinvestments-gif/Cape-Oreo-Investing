# Cape Oreo Investing

This repository contains the **1investor / Cape Oreo Investing** customer-facing frontend. It is the separate investing-platform project and must not be confused with the Cape Oreo Securities and Crypto transaction-processing/KYC project.

## Deployment

- Customer website / Cloudflare Worker: `https://1investor.capeoreoinvestments.workers.dev`
- Worker name: `1investor`
- Worker configuration: `wrangler.toml`
- Static asset directory: `site/`
- Frontend repository: `capeoreoinvestments-gif/Cape-Oreo-Investing`, branch `main`
- Backend API: `https://cape-oreo-backend-3.onrender.com`
- Backend repository: `capeoreoinvestments-gif/Cape-oreo-backend`, branch `main`
- Render backend service: `Cape-oreo-backend-3`

## Owner portal

The owner-only portal is a separate, unlinked page in the frontend:

- Owner portal: `https://1investor.capeoreoinvestments.workers.dev/owner.html`
- Files: `site/owner.html` and `site/owner.js`
- Access is protected by the backend owner-passcode hash. The passcode itself must never be committed to the repository or shared in chat.
- The portal uses the 1investor backend API at `https://cape-oreo-backend-3.onrender.com`.

## Platform scope

Cape Oreo Investing is the investing-platform project. Its frontend includes market-information, account, plan, dashboard and risk-disclosure experiences. Do not describe it as the separate crypto-only KYC transaction-processing system.

## Backend and operational safeguards

The backend is maintained in the separate `Cape-oreo-backend` repository and deployed as the Render service above. Deposits and withdrawals are controlled by backend feature flags and must remain disabled until the corresponding operational and compliance integrations have been reviewed and explicitly enabled. Owner review and audit records are part of the administrative workflow.

## Important project separation

The following belong to a different project and must not be configured or documented as the 1investor deployment:

- Cape Oreo Securities and Crypto
- Worker name `11investor`
- Any separate Render-hosted Cape Oreo Securities and Crypto customer/admin portal
- Any D1/Supabase KYC transaction-processing deployment dedicated to that separate project

Keep repository, Worker, backend service, secrets, databases, domains and deployment changes scoped to the correct project.
