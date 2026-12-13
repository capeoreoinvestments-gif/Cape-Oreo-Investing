# Production-readiness test status — 2026-12-13

## Live infrastructure observations

- API Worker: `11investor` at https://11investor.capeoreoinvestments.workers.dev.
- D1 database: `cape-oreo-investments-db`, bound as `DB`.
- Secret bindings confirmed by name only: `ADMIN_BOOTSTRAP_SECRET` and `SUPABASE_SECRET_KEY`.
- Private Supabase Storage bucket: `cape-oreo-kyc-private`; JPEG/PNG/PDF, 5 MB maximum.
- No customer or admin user records and no auth sessions existed at the last read-only D1 inspection.
- Chain credit remains disabled; withdrawals remain manual-review only; automated signing is disabled.

## Registration failure diagnosis and fix

The registration failure was traced to the password hashing cost, not to a missing database binding or Supabase configuration.

- The Worker was configured for PBKDF2-SHA256 with 310,000 iterations.
- Cloudflare's Workers runtime rejects PBKDF2 calls above 100,000 iterations. A direct runtime test returned: `Pbkdf2 failed: iteration counts above 100000 are not supported (requested 310000).`
- The password helper wrapped the underlying exception in a generic `Error`, which caused the browser to display the unhelpful `password_hash_failed_Error`.
- Updated the password hashing parameters to the Workers-supported ceiling of 100,000 iterations and restored the standard Web Crypto algorithm identifiers.
- Improved the error code so a future failure reports its safe stage/reason instead of only `Error`.
- Deployed Worker version 24 (100% traffic) at 2026-12-13 15:54 UTC.
- Verified in the Cloudflare execution environment that 100,000-iteration PBKDF2 derives a 256-bit hash, accepts the correct password, and rejects a wrong password.
- Verified the deployed Worker bundle contains the 100,000 iteration setting, and confirmed its D1, Supabase and admin-secret bindings remain present.

## Tests still outstanding

- The actual HTTP registration and login routes have not yet been exercised end-to-end from the public portal. The hashing primitive now passes the runtime test, but this does not by itself prove the complete registration/login transaction.
- KYC upload and authenticated administrator download have not yet been tested with synthetic files.
- Admin bootstrap and full customer/admin journeys remain untested.
- Automated TypeScript typecheck and Vitest suite have not been run.

## Security qualification

100,000 PBKDF2-SHA256 iterations is the Cloudflare Workers runtime ceiling, but it is below current OWASP PBKDF2-SHA256 recommendations. Treat this as a compatibility fix to restore functionality, not the final production password-storage design. Before production onboarding, migrate password hashing to Argon2id or a dedicated authentication service that supports a stronger work factor, with a safe versioned hash migration.

## Release gate

**NO-GO for production funds or real customer identity documents.** Complete end-to-end auth tests, KYC tests, security controls, independent review and staging validation before onboarding customers.
