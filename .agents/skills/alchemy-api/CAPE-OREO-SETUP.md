# Cape Oreo Alchemy setup notes

This repository uses Alchemy in the deployed Cloudflare Worker. The canonical Alchemy API agent skill is in this directory; these notes explain the existing project's credential bindings.

## Existing Cloudflare bindings

The production Worker `11investor` already has these secret bindings:

- `BITCOIN_ALCHEMY_API_KEY` — Bitcoin Mainnet Alchemy key used by `src/bitcoin-mainnet.ts`.
- `ETHEREUM_RPC_URL` — full Ethereum JSON-RPC endpoint URL used by `src/ethereum-monitor.ts`.

Do not rename these bindings or introduce a second generic `ALCHEMY_API_KEY` without a deliberate migration. Do not copy production secrets into Git, source files, issues, logs, or chat. Never print or return secret values.

The skill's generic `ALCHEMY_API_KEY` preflight applies to new local app integrations. For this deployed Worker, verify the existing Cloudflare bindings through secret *names/status* only; do not attempt to read secret values.

## Bitcoin Mainnet RPC troubleshooting

The Worker currently calls:

`https://bitcoin-mainnet.g.alchemy.com/v2/<BITCOIN_ALCHEMY_API_KEY>`

The Worker converts non-2xx responses to a status-only error. For an HTTP 403, first inspect the Alchemy app's status, Bitcoin Mainnet entitlement/endpoint, app-level allowlists, and usage/capacity. Improve diagnostics only by safely parsing and redacting provider response bodies; never log URLs containing API keys or provider response data that may echo credentials.

The Alchemy API skill covers the broader API surface but its standard Node RPC examples are EVM-focused. Do not assume its EVM network list or endpoint examples describe Bitcoin RPC.

## Operational safety

- Keep ledger crediting disabled until deposit detection, confirmation, reorg, and reconciliation behavior is independently validated.
- Do not enable Bitcoin monitoring flags or change production secrets as part of skill installation.
- Use testnet or read-only RPC checks first; never broadcast transactions as a connectivity test.
