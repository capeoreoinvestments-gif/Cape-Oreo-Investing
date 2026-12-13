# API guide — KYC and crypto wallet workflows

Base URL: `https://11investor.capeoreoinvestments.workers.dev`

All authenticated requests use `Authorization: Bearer <token>`. Responses are JSON unless a KYC document is downloaded. Tokens expire after 7 days. Passwords are currently PBKDF2-SHA256 hashed at 100,000 iterations to stay within the Cloudflare Workers runtime limit; session tokens are stored as SHA-256 hashes. This is a temporary compatibility setting, not the final production password-storage standard. Migrate to Argon2id or a dedicated authentication service with a stronger work factor before production onboarding.

## Customer authentication
- `POST /api/v1/auth/register` — JSON `{ "email": "...", "password": "at least 12 characters" }`
- `POST /api/v1/auth/login` — JSON `{ "email": "...", "password": "..." }`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/logout`

## KYC
- `POST /api/v1/kyc` — authenticated multipart form. Required file fields: `id_front`, `id_back`, `selfie_with_id`; optional `proof_of_address`. Also accepts `document_country` and `document_type`. JPG, PNG or PDF only; maximum 5 MB per file.
- `GET /api/v1/kyc/status`

Admin:
- `GET /api/v1/admin/kyc`
- `GET /api/v1/admin/kyc/{submission_id}/documents`
- `GET /api/v1/admin/kyc/documents/{document_id}` — authenticated document download; no public object URLs.
- `POST /api/v1/admin/kyc/{submission_id}/review` — JSON `{ "status": "approved" }` or `{ "status": "rejected", "reason": "..." }`

KYC documents are stored in the private Supabase Storage bucket `cape-oreo-kyc-private` in the `Cape Oreo Investing` project. The Worker uses a server-side Supabase secret API key (`SUPABASE_SECRET_KEY`) and never exposes it to the browser. The bucket is private with a 5 MB per-file limit and JPEG, PNG and PDF restrictions. The production Worker has the server-side secret configured; the health endpoint confirms storage configuration. End-to-end upload and administrator retrieval still require synthetic integration testing.

## Wallets and deposits
- `POST /api/v1/wallet/address-requests` — JSON `{ "asset": "USDT", "network": "TRC20" }` (also USDT/ERC20, BTC/BITCOIN, ETH/ETHEREUM). Requires approved KYC.
- `GET /api/v1/wallet/addresses`
- Admin: `POST /api/v1/admin/wallet/assign-address` — JSON `{ "user_id": "...", "asset": "USDT", "network": "TRC20", "address": "..." }`. An admin manually assigns an address generated and custody-controlled outside this application.
- `POST /api/v1/chain/deposit-event` — currently disabled (`503`) until an independently verified blockchain monitor is deployed.

## Withdrawals
- `POST /api/v1/withdrawals` — JSON `{ "asset": "USDT", "network": "TRC20", "destination_address": "...", "amount_atomic": "1000000", "fee_atomic": "0" }`. Amounts are integer atomic units as strings. Requires approved KYC.
- `GET /api/v1/withdrawals`
- Admin: `GET /api/v1/admin/withdrawals`
- Admin: `POST /api/v1/admin/withdrawals/{withdrawal_id}/review` — JSON `{ "status": "approved" }` or `{ "status": "rejected" }`.

Approval records an administrative decision only. This service does not generate private keys, sign, or broadcast transactions. A separately secured custody/signing process and independent controls are required before real withdrawals.

## Required Cloudflare configuration before activation
1. The private Supabase bucket `cape-oreo-kyc-private` is already created. Generate a Supabase secret API key in Project Settings → API Keys and add it as `SUPABASE_SECRET_KEY` under Cloudflare Workers & Pages → `11investor` → Settings → Variables and Secrets. Do not use a publishable key for server-side storage access; never expose the secret key in browser code or GitHub.
2. Rotate or set `ADMIN_BOOTSTRAP_SECRET` in the same Worker settings. The one-time administrator setup page at https://cape-oreo-securities-crypto.onrender.com/admin-setup.html uses this secret directly in the browser and does not send it through chat.
3. Implement and operate a trusted chain-monitor service before enabling deposit-event ingestion. Deposit credits are currently disabled.
4. Before production: add email verification, MFA, rate limiting, alerting, independent security review, operational runbooks, and a reviewed custody/signing design. Do not place seed phrases or private keys in this Worker, D1, GitHub or chat.
