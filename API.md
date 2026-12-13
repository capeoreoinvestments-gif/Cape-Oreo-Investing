# API configuration — Cape Oreo Securities & Crypto

## Production Worker

- Worker: `11investor`
- Base URL: `https://11investor.capeoreoinvestments.workers.dev`
- Database: Cloudflare D1 (`DB`)
- KYC storage: private Supabase bucket `cape-oreo-kyc-private`
- Supabase project region: `eu-central-1`

## KYC storage authentication — S3 Signature V4

The Worker now uses the Supabase S3-compatible endpoint with AWS Signature Version 4. The project endpoint is:

`https://gigpuswnmzycqbsuxjxk.storage.supabase.co/storage/v1/s3`

Enable the S3 protocol in Supabase Storage configuration and generate an S3 access-key pair. Configure the following **Cloudflare Worker secrets** on production Worker `11investor`:

1. `SUPABASE_S3_ACCESS_KEY_ID` — S3 Access Key ID.
2. `SUPABASE_S3_SECRET_ACCESS_KEY` — S3 Secret Access Key.

The signing region is `eu-central-1`. Do not put these credentials in GitHub, frontend code, chat, or public documentation. Supabase S3 access keys grant full S3 access across all buckets and bypass Storage RLS; they are server-only credentials. Restrict the Worker code to the KYC bucket and rotate the pair if exposed.

The former `SUPABASE_SECRET_KEY` and `SUPABASE_SERVICE_ROLE_JWT` values are no longer used by this storage implementation. They can be removed from Worker settings after the S3 connection is validated.

## KYC upload flow

The Worker accepts authenticated multipart form data at `POST /api/v1/kyc`. Required parts are `document_country`, `document_type`, `id_front`, `id_back`, and `selfie_with_id`. `proof_of_address` is optional. Files are limited to 5 MB and JPEG, PNG, or PDF; file signatures are checked before storage. Objects are written to the private bucket through S3 `PutObject`; metadata is recorded in D1. Admin-only routes list and download documents; review actions require an administrator session.

The health endpoint reports storage configured only when both S3 credentials are present. This is configuration status, not proof that the key pair is valid or an upload succeeded.

## Production safety gates

- Keep the KYC bucket private.
- Use only synthetic documents for integration testing.
- Do not accept real identity documents until upload, retrieval, access isolation, malware scanning, retention/deletion controls, and privacy/data-residency review are complete.
- Deposit credit remains disabled until a trusted chain monitor is implemented.
- Withdrawals remain manual-review only; automated signing is disabled.


## Customer notifications

Authenticated customer routes:

- `GET /api/v1/notifications` — returns the signed-in user's latest 50 notifications and unread count.
- `POST /api/v1/notifications/{id}/read` — marks one notification as read, scoped to the signed-in user.
- `POST /api/v1/notifications/read-all` — marks all of the signed-in user's notifications as read.

KYC workflow events create in-app notifications:
- Successful document submission creates a pending-review notice.
- Administrator approval creates an approval notice.
- Administrator rejection creates a notice with the administrator's reason when provided.

Notifications are stored in D1 table `user_notifications`, with deduplication keys to prevent repeated events from creating duplicate notices. The customer portal displays an unread badge, inbox, individual mark-as-read actions, and mark-all-as-read. These are **in-app notifications only**; email delivery is not configured.
