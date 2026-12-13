# Cape Oreo Investments — Infrastructure Foundation

This repository is the new implementation workspace for Cape Oreo Investments.

## Deployment layout

- **Cloudflare Worker `11investor`**: public API edge and request validation.
- **Cloudflare D1**: application records, KYC workflow metadata, deposit/withdrawal state, ledger and audit trail.
- **Cloudflare R2 (private bucket)**: encrypted-at-rest KYC document objects; never expose public object URLs.
- **Render**: planned background chain-monitoring and reconciliation service, isolated from the public API.
- **GitHub**: source of truth for this project.

The old `11investor` Worker was removed at the user's direction. The separate `1investor` Worker was left untouched.

## Safety gates

This first commit is a foundation, not a live financial service. It deliberately does not:
- accept or store wallet private keys, seed phrases, signing shares or exchange credentials;
- credit deposits based only on client-supplied transaction hashes;
- broadcast withdrawals or sign blockchain transactions;
- approve KYC or withdrawals automatically;
- expose KYC documents through public URLs.

Real-money operations remain disabled until authentication, admin authorization, database/storage bindings, chain-specific verification, monitoring, reconciliation, backup/restore and security review are completed.

## Local development

Requirements: Node.js 20+.

```sh
npm install
npm run typecheck
npm test
npm run dev
```

## Cloudflare setup (not yet provisioned)

Create a D1 database and private R2 bucket in the intended Cloudflare account. Apply `migrations/0001_initial.sql`, then bind them as `DB` and `KYC_DOCUMENTS` in the Worker configuration. Do not put credentials in Git.

## Current implementation status

- Worker health endpoint and safe feature-disabled responses: initial scaffold.
- KYC schema and state-transition constraints: initial scaffold.
- Ledger, deposit, withdrawal and audit schema: initial scaffold.
- Authentication, admin console, document upload workflow, chain indexers and signing infrastructure: not yet enabled.
