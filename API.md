# API guide — KYC and crypto wallet workflows

Base URL: `https://11investor.capeoreoinvestments.workers.dev`

All authenticated requests use `Authorization: Bearer <token>`. Responses are JSON unless a KYC document is downloaded. Tokens expire after 7 days. Passwords are PBKDF2-SHA256 hashed; session tokens are stored as SHA-256 hashes.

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

KYC file upload and document download require a private R2 bucket binding named `KYC_DOCUMENTS`. R2 is not enabled on the Cloudflare account yet, so these document operations currently return a configuration error.

## Wallets and deposits
- `POST /api/v1/wallet/address-requests` — JSON `{ "asset": "USDT", "network": "TRC20" }` (also USDT/ERC20, BTC/BITCOIN, ETH/ETHEREUM). Requires approved KYC.
- `GET /api/v1/wallet/addresses`
- Admin: `POST /api/v1/admin/wallet/assign-address` — JSON `{ "user_id": "...", "asset": "USDT", "network": "TRC20", "address": "..." }`. An admin manually assigns an address generated and custody-controlled outside this application.
- `POST /api/v1/chain/deposit-event` — server-to-server only; requires `x-chain-monitor-secret`. The trusted chain monitor must independently verify the transaction, destination, asset, amount and confirmation threshold before sending the event. Duplicate transaction/output references are ignored.

## Withdrawals
- `POST /api/v1/withdrawals` — JSON `{ "asset": "USDT", "network": "TRC20", "destination_address": "...", "amount_atomic": "1000000", "fee_atomic": "0" }`. Amounts are integer atomic units as strings. Requires approved KYC.
- `GET /api/v1/withdrawals`
- Admin: `GET /api/v1/admin/withdrawals`
- Admin: `POST /api/v1/admin/withdrawals/{withdrawal_id}/review` — JSON `{ "status": "approved" }` or `{ "status": "rejected" }`.

Approval records an administrative decision only. This service does not generate private keys, sign, or broadcast transactions. A separately secured custody/signing process and independent controls are required before real withdrawals.

## Required Cloudflare configuration before activation
1. Enable R2 in the Cloudflare Dashboard, create a private bucket named `cape-oreo-kyc-private` in the EU region, then bind it as `KYC_DOCUMENTS` on Worker `11investor`.
2. Set Worker secrets `ADMIN_BOOTSTRAP_SECRET` and `CHAIN_MONITOR_SECRET` using long random values in Workers & Pages → 11investor → Settings → Variables and Secrets.
3. Call `POST /api/v1/admin/bootstrap` once with header `x-bootstrap-secret: <ADMIN_BOOTSTRAP_SECRET>` and JSON `{ "email": "...", "password": "at least 16 characters" }`. The endpoint refuses to create another admin once one exists.
4. Implement and operate a trusted chain-monitor service before enabling deposit-event ingestion. Never expose the monitor secret in browser code.
5. Before production: add email verification, MFA, rate limiting, alerting, independent security review, operational runbooks, and a reviewed custody/signing design. Do not place seed phrases or private keys in this Worker, D1, GitHub or chat.
