# Production-readiness test status — 2026-12-13

## Live infrastructure observations

- API Worker: `11investor` at https://11investor.capeoreoinvestments.workers.dev.
- Worker entry point: `src/index.ts`; Wrangler configuration targets `11investor`, not `1investor`.
- D1: `cape-oreo-investments-db` is bound as `DB`; application tables are present.
- Worker secret bindings confirmed by name only: `ADMIN_BOOTSTRAP_SECRET` and `SUPABASE_SECRET_KEY`. Secret values were not read or exposed.
- Supabase Storage bucket: `cape-oreo-kyc-private`; private, JPEG/PNG/PDF, 5 MB limit.
- The live `/health` response reports database configured, private document storage configured, authentication enabled, and KYC enabled.
- Chain credit remains disabled until a trusted chain monitor is implemented.
- Withdrawals remain manual-review only; automated signing is disabled.
- D1 inspection after failed registration attempts found no customer/admin user rows and no auth sessions.

## Tests completed

- Confirmed production Worker `11investor` is deployed and its health endpoint returned `status: ok`.
- Confirmed Worker bindings by name and D1 database identity.
- Confirmed the private Supabase bucket configuration.
- Confirmed the current deployed bundle includes the PBKDF2 password-hashing implementation and registration error diagnostics.
- Confirmed deployment of the current Worker bundle through the Cloudflare API.

## Tests not yet passed

- Customer registration and login: previously failed during password hashing with a Web Crypto `NotSupportedError`. The current algorithm parameter format has been updated, but a successful live registration/login test has not yet been demonstrated.
- KYC upload and authenticated administrator download: not yet end-to-end tested with synthetic files.
- Admin bootstrap and full customer/admin journeys: not yet tested end-to-end.
- Automated typecheck/test suite: not executed in this environment.

## Blocking prerequisites

1. Resolve and pass live registration/login using a synthetic test account before customer onboarding.
2. Pass KYC upload, private storage verification, and authenticated admin download using synthetic documents.
3. Verify admin bootstrap and access controls in a controlled test.
4. Establish staging fixtures and test the remaining customer journeys before production use.
5. Implement a trusted chain-monitor service before enabling deposit-event ingestion.

## Required end-to-end test cases

- Registration: valid user, duplicate email, malformed email, weak password, rate limiting.
- Login: correct/incorrect password, expired/revoked session, brute-force throttling, logout.
- KYC: required files, optional proof of address, oversized file, MIME spoof, corrupt file, partial upload rollback, ownership checks, admin-only document access, approval/rejection.
- Wallet: KYC gating, supported/unsupported asset-network combinations, duplicate requests, unique address assignment, ownership isolation.
- Deposits: provider-derived event, wrong destination, wrong asset/network, under-confirmed event, duplicate transaction/output, reorg, provider outage, retry after partial ledger failure.
- Withdrawals: KYC gating, invalid destination, insufficient balance, duplicate submission, concurrent requests, approval/rejection, hold/release, signer outage, broadcast failure, confirmation/reversal.
- Accounting: balanced journal entries, idempotency, reconciliation to provider/custody balances, audit trail integrity.

## Release gate

**NO-GO for production funds or real customer identity documents.** The application is not approved for live deposits or withdrawals until all critical findings in `SECURITY_REVIEW.md` are remediated and the required tests pass in staging.
