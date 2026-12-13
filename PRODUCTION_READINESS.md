# Production readiness — 2026-12-13

## Current infrastructure

- Production API Worker: `11investor`.
- Frontend: Render static site.
- Database: Cloudflare D1.
- KYC object storage: private Supabase bucket `cape-oreo-kyc-private` (5 MB, JPEG/PNG/PDF).
- Existing Worker binding names include `SUPABASE_SECRET_KEY`, `ADMIN_BOOTSTRAP_SECRET`, and `DB`.

## KYC upload failure diagnosis

A synthetic KYC upload reached Supabase Storage but was rejected before object creation. Supabase logs showed:
- Storage upload returned HTTP 400 / AccessDenied.
- The new `sb_secret_...` API key was reported with `bad_checksum`.
- The same non-JWT secret key was also being sent in the `Authorization: Bearer` header, where Supabase reports `Invalid Compact JWS`.

The Worker was updated to separate the credentials:
- `SUPABASE_SECRET_KEY` is sent in the `apikey` header.
- `SUPABASE_SERVICE_ROLE_JWT` is sent in the `Authorization: Bearer` header.
- KYC is reported as configured only when both bindings exist.

The updated Worker is deployed, but the upload test is **not yet passed**. The currently configured secret key must be replaced with a complete valid key, and the legacy service-role JWT must be added as a separate Cloudflare secret.

## Required next steps

1. In Supabase Project Settings → API Keys, create/copy a complete new `sb_secret_...` key and set it as Cloudflare Worker secret `SUPABASE_SECRET_KEY`.
2. In the Legacy anon, service_role API keys tab, copy the JWT-based `service_role` key and set it as Cloudflare Worker secret `SUPABASE_SERVICE_ROLE_JWT`.
3. Save/deploy Worker `11investor`. Do not send either key in chat.
4. Confirm `/health` reports `privateDocumentStorageConfigured:true`.
5. Retry the three synthetic test documents. Verify D1 metadata and Supabase object count; then test authenticated admin download and ensure non-admin access is denied.

## Other release blockers

- Full customer and administrator journeys need staging tests.
- KYC malware scanning, retention/deletion policy, privacy and data-residency review remain outstanding.
- Email verification, MFA, rate limiting, security monitoring and operational runbooks remain outstanding.
- Trusted chain-monitor service is not implemented; deposit credit remains disabled.
- Withdrawals remain manual review only; no automated signing or custody key management.
- **NO-GO for production funds or real customer identity documents** until the security review and end-to-end staging tests pass.
