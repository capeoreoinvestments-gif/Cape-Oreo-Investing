# Production readiness — 2026-12-13

## Current infrastructure

- Production API Worker: `11investor`.
- Customer/admin frontend: Render static site.
- Database: Cloudflare D1 (`cape-oreo-investments-db`).
- KYC object storage: private Supabase bucket `cape-oreo-kyc-private`, 5 MB limit, JPEG/PNG/PDF.
- Supabase project region: `eu-central-1`.

## KYC upload root-cause findings

The earlier REST upload attempts were rejected by Supabase before objects were created:
- The new `sb_secret_...` API key was reported as `bad_checksum`.
- The legacy JWT Bearer credential failed JWT signature verification.
- Earlier requests were also rejected when the required Authorization header was absent.

These were authentication failures, not bucket MIME or file-size failures. No KYC rows or objects were persisted from those attempts.

## Current remediation deployed

The production Worker `11investor` uses Supabase's S3-compatible interface with AWS Signature Version 4:
- `PUT` for object upload.
- `GET` for administrator retrieval.
- `DELETE` for cleanup and test-object deletion.
- Project region: `eu-central-1`.
- Direct storage hostname: `gigpuswnmzycqbsuxjxk.storage.supabase.co`.
- Required Worker secrets: `SUPABASE_S3_ACCESS_KEY_ID` and `SUPABASE_S3_SECRET_ACCESS_KEY`.

Both S3 secret **binding names** are now present on the production Worker. Secret values are not read by the management connection, so their validity is not independently confirmed yet. The obsolete API key/JWT storage implementation is absent from the deployed KYC module, although the old secret bindings remain in Worker settings and are not used by this KYC code.

An administrator-only storage self-test has been deployed at `POST /api/v1/admin/kyc/storage-test`. The Admin Console now has a **Test storage** button under Identity reviews. It creates a small synthetic object in a `system-checks/` prefix, reads it back, verifies the content hash, and deletes it. It does not create a customer KYC submission or use actual identity information.

The Worker code deployment and Render static-site deployment are live. The storage self-test has not yet been run, and Supabase currently reports zero stored objects.

## Required next steps

1. Sign in to the Admin Console at https://cape-oreo-securities-crypto.onrender.com/admin.html.
2. Under Identity reviews, click **Test storage**. A successful result must show upload, download, content verification, and cleanup as passed.
3. If the test fails, capture the displayed S3 error code. The Worker records safe status/code diagnostics without logging credential values.
4. After the storage test passes, submit the three synthetic KYC test files and verify D1 metadata, Supabase object count, administrator downloads, and denial for non-admin access.
5. Remove the obsolete `SUPABASE_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_JWT` bindings after confirming no other Worker routes use them.

## Other release blockers

- Full customer and administrator journeys, including notification rendering and ownership-isolation tests, still need browser-based staging verification.
- KYC malware scanning, retention/deletion policy, privacy and data-residency review remain outstanding.
- Email verification, MFA, rate limiting, security monitoring and operational runbooks remain outstanding.
- Trusted chain-monitor service is not implemented; deposit credit remains disabled.
- Withdrawals remain manual review only; no automated signing or custody key management.
- **NO-GO for production funds or real customer identity documents** until the security review and end-to-end staging tests pass.
