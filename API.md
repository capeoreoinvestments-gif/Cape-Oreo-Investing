# API configuration — Cape Oreo Securities & Crypto

## Production Worker

- Worker: `11investor`
- Base URL: `https://11investor.capeoreoinvestments.workers.dev`
- Database: Cloudflare D1 (`DB`)
- KYC storage: private Supabase bucket `cape-oreo-kyc-private`

## Required Cloudflare Worker secrets

Configure these secrets on the **production** Worker `11investor`:

1. `SUPABASE_SECRET_KEY`: a complete current `sb_secret_...` key from Supabase Project Settings → API Keys → Secret keys. This is sent only as the `apikey` header.
2. `SUPABASE_SERVICE_ROLE_JWT`: the legacy JWT-based `service_role` key from Supabase Project Settings → API Keys → Legacy anon, service_role API keys. This is sent only as `Authorization: Bearer ...` because Storage's JWT authorization layer requires a JWT. Do not use the `sb_secret_...` value in the Bearer header; it is not a JWT.
3. `ADMIN_BOOTSTRAP_SECRET`: used only for first administrator bootstrap.

Never place any of these values in GitHub, frontend code, a public document, or chat. If a key has been pasted into chat or source control, rotate it.

## KYC Storage upload flow

The Worker accepts authenticated multipart form data at `POST /api/v1/kyc`. Required parts are `document_country`, `document_type`, `id_front`, `id_back`, and `selfie_with_id`. `proof_of_address` is optional. Files are limited to 5 MB and JPEG, PNG, or PDF; file signatures are checked before storage. Objects are uploaded into the private Supabase bucket and metadata is recorded in D1. Admin-only routes list and download documents; review actions require an administrator session.

The health endpoint reports KYC storage configured only when both Supabase secrets are present. It does not by itself prove that the keys are valid or that an upload succeeded.

## Production safety gates

- Keep the KYC bucket private.
- Use only synthetic documents for integration testing.
- Do not accept real identity documents until upload, retrieval, access isolation, malware scanning, retention/deletion controls, and privacy/data-residency review are complete.
- Deposit credit remains disabled until a trusted chain monitor is implemented.
- Withdrawals remain manual-review only; automated signing is disabled.
