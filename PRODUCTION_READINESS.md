# Production readiness — 2026-12-13

## Current infrastructure

- Production API Worker: `11investor`.
- Customer/admin frontend: Render.
- Database: Cloudflare D1 (`cape-oreo-investments-db`).
- KYC object storage: private Supabase bucket `cape-oreo-kyc-private`, 5 MB limit, JPEG/PNG/PDF.
- Supabase project region: `eu-central-1`.

## KYC upload root-cause findings

The REST upload attempts were rejected by Supabase before objects were created:
- The new `sb_secret_...` API key was logged as `bad_checksum`.
- The legacy JWT used as the Bearer credential failed JWT signature verification.
- Earlier requests were also rejected when the required Authorization header was absent.

These are credential-validation failures, not bucket MIME or file-size failures. D1 and Supabase showed zero persisted KYC records/objects after the failed attempts.

## Current remediation deployed

The production Worker `11investor` now uses Supabase's S3-compatible interface with AWS Signature Version 4 for KYC object operations:
- `PUT` for upload.
- `GET` for administrator document retrieval.
- `DELETE` for cleanup after a partial failed submission.
- The project region is configured as `eu-central-1`, with direct storage hostname `gigpuswnmzycqbsuxjxk.storage.supabase.co`.
- The Worker requires `SUPABASE_S3_ACCESS_KEY_ID` and `SUPABASE_S3_SECRET_ACCESS_KEY`.
- The deployed bundle was checked for the S3 signer and no longer references the old Supabase JWT/API key bindings for KYC storage.

The code deployment is complete, but S3 credentials have not yet been added and the upload test has not passed. Supabase S3 access keys are high-privilege credentials that bypass RLS across all buckets; keep them only in Cloudflare Worker secrets.

## Required next steps

1. In Supabase Storage → Configuration → S3, enable the S3 protocol and generate an Access Key ID / Secret Access Key pair. Save the secret access key when it is shown.
2. Add `SUPABASE_S3_ACCESS_KEY_ID` and `SUPABASE_S3_SECRET_ACCESS_KEY` as secrets on the production Cloudflare Worker `11investor`. Do not send either value in chat.
3. Confirm `/health` reports `privateDocumentStorageProvider: "supabase_storage_s3"` and `privateDocumentStorageConfigured: true`.
4. Upload synthetic test documents. Verify D1 metadata and Supabase object count.
5. Test administrator retrieval and verify that non-admin users cannot access KYC document routes.
6. After successful validation, remove the obsolete `SUPABASE_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_JWT` bindings.

## Other release blockers

- Full customer and administrator journeys need staging tests.
- KYC malware scanning, retention/deletion policy, privacy and data-residency review remain outstanding.
- Email verification, MFA, rate limiting, security monitoring and operational runbooks remain outstanding.
- Trusted chain-monitor service is not implemented; deposit credit remains disabled.
- Withdrawals remain manual review only; no automated signing or custody key management.
- **NO-GO for production funds or real customer identity documents** until the security review and end-to-end staging tests pass.
