# Self-custody operations runbook

## Scope and key handling

The platform uses a self-custody operating model. The customer portal, Cloudflare Worker, Render frontend, and D1 database must never receive seed phrases, private keys, keystore passwords, or signing shares.

Generate and keep signing material in an offline wallet, hardware wallet, or properly controlled multisignature setup. The web application stores only public deposit addresses and transaction metadata. An approved withdrawal is a review authorization only; it is not permission for the API to sign or broadcast.

## Supported network mapping

The current product configuration exposes these asset/network pairs:

| Asset | Network label | Node/monitor requirement |
|---|---|---|
| BTC | BITCOIN | Bitcoin Core mainnet node with watch-only address/descriptor visibility |
| ETH | ETHEREUM | Ethereum execution node plus consensus/finality source |
| USDT | ERC20 | Ethereum mainnet node and verified USDT contract/event filter |
| USDT | TRC20 | TRON FullNode/SolidityNode and verified TRC20 contract/event filter |

Do not assume that an address or token contract belongs to the intended network merely because a string looks valid. Confirm network identity and token contract from an authoritative source before enabling a chain.

## Deposit address assignment

1. Complete KYC approval.
2. Generate a fresh customer deposit address using the offline/watch-only wallet infrastructure.
3. Confirm that the address belongs to the intended asset and network.
4. Assign it in Admin Console under Wallet requests.
5. Never assign the same deposit address to two customer wallet accounts.
6. Keep a secure custody inventory linking each address to the internal wallet account. Do not expose extended private keys or derivation secrets.

The API currently stores externally generated addresses and maintains a zero-initialized available/reserved balance row for each assigned wallet account.

## Deposit monitoring: not yet enabled

The current API does not credit deposits based on screenshots, customer-submitted transaction hashes, admin-entered amounts, or a browser callback. The deposit-event endpoint remains disabled until a private monitor is deployed and authenticated.

A production monitor must:

- Poll the correct self-hosted node for each enabled chain.
- Verify chain ID/network, destination address, transaction inclusion, asset contract, exact atomic amount, and block reference.
- Enforce the chain's finality/confirmation policy; for Ethereum, prefer consensus-layer finalized blocks rather than a simple arbitrary confirmation count.
- Make events idempotent using transaction hash plus output/log reference.
- Persist block height and block hash so reorgs can be detected and credited ledger entries reversed safely.
- Authenticate to the Worker with a dedicated, rotated server-to-server credential. Never place that credential in the browser.
- Alert on node lag, missing blocks, duplicate events, reorgs, and monitor downtime.

Do not enable customer funding until this monitor has passed controlled tests for all enabled chains and assets.

## Withdrawal lifecycle

1. Customer must have approved KYC and an assigned wallet account.
2. API validates the network address and amount precision.
3. Available balance is checked using integer atomic units.
4. A D1 atomic batch reserves the requested amount and posts the double-entry reservation transaction. The client cannot set the fee.
5. Admin approval leaves funds reserved and changes the request to approved-for-manual-signing.
6. Operator signs and broadcasts from the offline/hardware/multisig wallet process.
7. Admin records the already-broadcast transaction hash from the admin queue.
8. Funds remain reserved until the independent chain monitor verifies the outgoing transaction and its finality.
9. Rejection releases the reservation back to available balance with a reversing ledger pair.

The broadcast-record endpoint does not broadcast a transaction and does not independently prove that a transaction was sent. The independent node monitor must reconcile it before any request is marked settled.

## Required configuration before real funds

- Confirm which chains are actually operated and remove unused asset/network choices from the UI.
- Provide reachable, authenticated, TLS-protected RPC endpoints from the monitor runtime.
- Configure a private chain-monitor credential in both the Worker and monitor runtime.
- Configure token contract addresses and chain IDs for each token/network.
- Define per-chain finality, minimum deposit, fee, sweep, and hot-wallet limits.
- Use a separate operational wallet with strict limits; keep treasury reserves offline.
- Add alerting, key rotation, incident response, reconciliation, backup/restore, and dual-control approval.
- Run staging transactions on each chain before permitting production deposits or withdrawals.

**Current release status:** ledger and withdrawal reservation controls are deployed. Deposit monitoring, chain crediting, transaction signing, and automated settlement are not enabled. Do not advertise deposits or withdrawals as live until the remaining gates are completed.
