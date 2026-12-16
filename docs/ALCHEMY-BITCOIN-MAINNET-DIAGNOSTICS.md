# Alchemy Bitcoin Mainnet diagnostics

## Existing production configuration

The Cloudflare Worker `11investor` has a secret binding named `BITCOIN_ALCHEMY_API_KEY`. Its code uses the documented Bitcoin Mainnet RPC endpoint:

`https://bitcoin-mainnet.g.alchemy.com/v2/<API_KEY>`

The key value must remain in Cloudflare Secrets. Never copy it into source, GitHub, logs, or chat.

## Interpreting provider failures

The Bitcoin RPC client now maps a small set of known provider error messages to safe diagnostic codes without returning or logging raw response bodies:

- `bitcoin_rpc_capacity_limit`: Alchemy reports monthly capacity exceeded.
- `bitcoin_rpc_app_inactive`: the Alchemy app is inactive.
- `bitcoin_rpc_origin_not_allowed`: the app's allowlist rejects the request origin.
- `bitcoin_rpc_utxo_not_enabled`: Bitcoin UTXO support is not enabled for the app.
- `bitcoin_rpc_invalid_api_key`: provider rejects the API key.
- `bitcoin_rpc_http_<status>`: unclassified HTTP failure.

Alchemy's published error reference identifies HTTP 403 cases including monthly capacity exhaustion and inactive apps. Its Bitcoin-family UTXO support article documents the distinct HTTP 401 message when the UTXO add-on is not enabled. Verify the exact message in the Alchemy dashboard rather than rotating a key speculatively.

## Safe operating sequence

1. Run the authenticated, read-only Bitcoin Mainnet RPC test.
2. If it reports a specific diagnostic, correct the Alchemy app setting or capacity issue first.
3. Re-run the RPC test and verify chain identity and tip block shape.
4. Only after successful verification, separately review the monitor migration and watchlist.
5. Keep `BITCOIN_MAINNET_MONITOR_ENABLED=false` until monitoring has been validated. Ledger crediting must remain disabled.

This diagnostic change does not enable monitoring, alter database rows, rotate secrets, or broadcast transactions.
