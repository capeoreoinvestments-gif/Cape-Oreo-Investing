export interface EthereumMonitorEnv {
  DB: D1Database;
  ETHEREUM_RPC_URL?: string;
  ETHEREUM_USDT_CONTRACT?: string;
}

interface WatchRow {
  wallet_account_id: string;
  network: "ETHEREUM" | "ERC20";
  address: string;
  activation_height: number;
  asset: "ETH" | "USDT";
}
interface MonitorState {
  last_scanned_height: number;
  last_scanned_hash: string;
}
interface EthereumBlock {
  number?: unknown;
  hash?: unknown;
  parentHash?: unknown;
  transactions?: Array<{
    hash?: unknown;
    to?: unknown;
    value?: unknown;
    transactionIndex?: unknown;
  }>;
}
interface EthereumLog {
  address?: unknown;
  topics?: unknown;
  data?: unknown;
  transactionHash?: unknown;
  logIndex?: unknown;
}
export interface EthereumScanResult {
  network: "Ethereum Mainnet";
  tip_height: number;
  last_scanned_height: number;
  blocks_scanned: number;
  watched_addresses: number;
  transfers_detected: number;
  transfers: { detected: number; confirming: number; confirmed: number; orphaned: number };
  confirmations_required: 12;
  ledger_crediting: "disabled";
}

export const ETHEREUM_RPC_DEFAULT = "https://ethereum-rpc.publicnode.com";
export const ETHEREUM_USDT_DEFAULT = "0xdac17f958d2ee523a2206206994597c13d831ec7";
export const ERC20_TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const CONFIRMATIONS_REQUIRED = 12;

export function isEthereumAddress(address: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(address.trim());
}

export function normalizeEthereumAddress(address: string): string {
  return address.trim().toLowerCase();
}

export function parseEthereumQuantity(value: unknown): number {
  if (typeof value !== "string" || !/^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value)) {
    throw new Error("ethereum_rpc_invalid_quantity");
  }
  const parsed = BigInt(value);
  if (parsed > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("ethereum_rpc_quantity_out_of_range");
  return Number(parsed);
}

function quantity(value: number): string {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("ethereum_block_height_invalid");
  return "0x" + value.toString(16);
}

function validHash(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);
}

function amountFromHex(value: unknown): string {
  if (typeof value !== "string" || !/^0x[0-9a-f]+$/i.test(value)) {
    throw new Error("ethereum_rpc_invalid_amount");
  }
  return BigInt(value).toString();
}

function topicAddress(address: string): string {
  return "0x" + normalizeEthereumAddress(address).slice(2).padStart(64, "0");
}

function addressFromTopic(topic: string): string | null {
  if (!/^0x[0-9a-f]{64}$/i.test(topic)) return null;
  return "0x" + topic.slice(-40).toLowerCase();
}

async function rpcRequest(env: EthereumMonitorEnv, method: string, params: unknown[] = []): Promise<unknown> {
  const endpoint = env.ETHEREUM_RPC_URL || ETHEREUM_RPC_DEFAULT;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new Error("ethereum_rpc_url_invalid");
  }
  if (url.protocol !== "https:") throw new Error("ethereum_rpc_https_required");
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(15_000)
    });
  } catch {
    throw new Error("ethereum_rpc_unreachable");
  }
  if (!response.ok) throw new Error("ethereum_rpc_http_" + response.status);
  let payload: { jsonrpc?: unknown; id?: unknown; error?: unknown; result?: unknown };
  try {
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 8 * 1024 * 1024) throw new Error("ethereum_rpc_response_too_large");
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > 8 * 1024 * 1024) {
      throw new Error("ethereum_rpc_response_too_large");
    }
    payload = JSON.parse(text) as typeof payload;
  } catch (error) {
    if (error instanceof Error && error.message === "ethereum_rpc_response_too_large") throw error;
    throw new Error("ethereum_rpc_invalid_json");
  }
  if (!payload || payload.jsonrpc !== "2.0" || payload.id !== 1) {
    throw new Error("ethereum_rpc_invalid_envelope");
  }
  if (payload.error) throw new Error("ethereum_rpc_method_or_provider_error");
  if (!Object.prototype.hasOwnProperty.call(payload, "result")) {
    throw new Error("ethereum_rpc_missing_result");
  }
  return payload.result;
}

export const ethereumRpc = rpcRequest;

async function getBlock(env: EthereumMonitorEnv, height: number, full: boolean): Promise<EthereumBlock> {
  const block = await rpcRequest(env, "eth_getBlockByNumber", [quantity(height), full]) as EthereumBlock | null;
  if (!block || parseEthereumQuantity(block.number) !== height || !validHash(block.hash) || (full && !Array.isArray(block.transactions))) {
    throw new Error("ethereum_rpc_unexpected_block_shape");
  }
  return block;
}

async function getTip(env: EthereumMonitorEnv): Promise<number> {
  const chainId = await rpcRequest(env, "eth_chainId");
  if (parseEthereumQuantity(chainId) !== 1) throw new Error("ethereum_rpc_wrong_network");
  return parseEthereumQuantity(await rpcRequest(env, "eth_blockNumber"));
}
export async function getEthereumTipHeight(env: EthereumMonitorEnv): Promise<number> {
  return getTip(env);
}

async function getLogs(env: EthereumMonitorEnv, height: number, recipients: string[]): Promise<EthereumLog[]> {
  if (!recipients.length) return [];
  const contract = normalizeEthereumAddress(env.ETHEREUM_USDT_CONTRACT || ETHEREUM_USDT_DEFAULT);
  if (!isEthereumAddress(contract)) throw new Error("ethereum_usdt_contract_invalid");
  const found: EthereumLog[] = [];
  for (let offset = 0; offset < recipients.length; offset += 100) {
    const batch = recipients.slice(offset, offset + 100).map(topicAddress);
    const result = await rpcRequest(env, "eth_getLogs", [{
      fromBlock: quantity(height),
      toBlock: quantity(height),
      address: contract,
      topics: [ERC20_TRANSFER_TOPIC, null, batch]
    }]);
    if (!Array.isArray(result)) throw new Error("ethereum_rpc_invalid_logs");
    found.push(...result as EthereumLog[]);
  }
  return found;
}

async function saveStatements(db: D1Database, statements: D1PreparedStatement[]): Promise<void> {
  for (let i = 0; i < statements.length; i += 80) {
    await db.batch(statements.slice(i, i + 80));
  }
}

export async function scanEthereumMainnet(env: EthereumMonitorEnv, maxBlocks = 10): Promise<EthereumScanResult> {
  if (!Number.isInteger(maxBlocks) || maxBlocks < 1 || maxBlocks > 20) {
    throw new Error("ethereum_scan_block_limit_invalid");
  }
  const tip = await getTip(env);
  const rows = await env.DB.prepare(
    "SELECT w.wallet_account_id,w.network,w.address,w.activation_height,wa.asset " +
    "FROM chain_monitor_watchlist w JOIN wallet_accounts wa ON wa.id=w.wallet_account_id " +
    "JOIN deposit_addresses d ON d.wallet_account_id=w.wallet_account_id AND d.network=w.network " +
    "AND d.address=w.address AND d.status='active' WHERE w.network IN ('ETHEREUM','ERC20') " +
    "AND w.status='active' ORDER BY w.activation_height"
  ).all<WatchRow>();
  const watch = (rows.results || []).filter(row => isEthereumAddress(row.address));
  const nativeWatch = new Map(watch.filter(row => row.network === "ETHEREUM").map(row => [normalizeEthereumAddress(row.address), row]));
  const tokenWatch = new Map(watch.filter(row => row.network === "ERC20").map(row => [normalizeEthereumAddress(row.address), row]));

  let state = await env.DB.prepare(
    "SELECT last_scanned_height,last_scanned_hash FROM ethereum_monitor_state WHERE id='ethereum-mainnet'"
  ).first<MonitorState>();
  if (!state) {
    const activation = watch.length ? Math.min(...watch.map(row => Number(row.activation_height))) : tip + 1;
    const base = Math.max(0, Math.min(tip, activation - 1));
    const baseBlock = await getBlock(env, base, false);
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO ethereum_scanned_blocks(height,block_hash,previous_block_hash) VALUES(?,?,NULL)")
        .bind(base, String(baseBlock.hash).toLowerCase()),
      env.DB.prepare(
        "INSERT INTO ethereum_monitor_state(id,last_scanned_height,last_scanned_hash,last_tip_height,last_error) " +
        "VALUES('ethereum-mainnet',?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET " +
        "last_scanned_height=excluded.last_scanned_height,last_scanned_hash=excluded.last_scanned_hash," +
        "last_tip_height=excluded.last_tip_height,last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP"
      ).bind(base, String(baseBlock.hash).toLowerCase(), tip)
    ]);
    state = { last_scanned_height: base, last_scanned_hash: String(baseBlock.hash).toLowerCase() };
  }

  let cursor = Number(state.last_scanned_height);
  const canonical = await getBlock(env, Math.min(cursor, tip), false);
  if (cursor > tip || String(canonical.hash).toLowerCase() !== String(state.last_scanned_hash).toLowerCase()) {
    const anchor = Math.min(cursor, tip);
    const history = await env.DB.prepare(
      "SELECT height,block_hash FROM ethereum_scanned_blocks WHERE height>=? AND height<? ORDER BY height DESC"
    ).bind(Math.max(0, anchor - 12), anchor).all<{ height: number; block_hash: string }>();
    let common: { height: number; hash: string } | null = null;
    for (const row of history.results || []) {
      const block = await getBlock(env, Number(row.height), false);
      if (String(block.hash).toLowerCase() === row.block_hash.toLowerCase()) {
        common = { height: Number(row.height), hash: row.block_hash.toLowerCase() };
        break;
      }
    }
    if (!common) throw new Error("ethereum_deep_reorg_manual_review");
    await env.DB.batch([
      env.DB.prepare("UPDATE ethereum_transfers SET status='orphaned',confirmations=0,confirmed_at=NULL WHERE block_height>? AND status<>'orphaned'")
        .bind(common.height),
      env.DB.prepare("DELETE FROM ethereum_scanned_blocks WHERE height>?").bind(common.height),
      env.DB.prepare(
        "UPDATE ethereum_monitor_state SET last_scanned_height=?,last_scanned_hash=?,last_tip_height=?," +
        "last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='ethereum-mainnet'"
      ).bind(common.height, common.hash, tip)
    ]);
    cursor = common.height;
  }

  let blocksScanned = 0;
  let transfersDetected = 0;
  const recipients = Array.from(tokenWatch.keys());
  const tokenContract = normalizeEthereumAddress(env.ETHEREUM_USDT_CONTRACT || ETHEREUM_USDT_DEFAULT);
  for (let height = cursor + 1; height <= tip && blocksScanned < maxBlocks; height++) {
    const needsNativeTransactions = Array.from(nativeWatch.values()).some(wallet => Number(wallet.activation_height) <= height);
    const block = await getBlock(env, height, needsNativeTransactions);
    const statements: D1PreparedStatement[] = [];
    const txs = Array.isArray(block.transactions) ? block.transactions : [];
    for (let index = 0; index < txs.length; index++) {
      const tx = txs[index];
      if (!tx || typeof tx.hash !== "string" || typeof tx.to !== "string") continue;
      const address = normalizeEthereumAddress(tx.to);
      const wallet = nativeWatch.get(address);
      if (!wallet || Number(wallet.activation_height) > height) continue;
      const amount = amountFromHex(tx.value);
      if (BigInt(amount) <= 0n) continue;
      const txIndex = typeof tx.transactionIndex === "string" ? parseEthereumQuantity(tx.transactionIndex) : index;
      statements.push(env.DB.prepare(
        "INSERT INTO ethereum_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract," +
        "amount_atomic,block_height,block_hash,confirmations,status) VALUES(?,?,'ETHEREUM','ETH',?,?,?,NULL,?,?,?,0,'detected') " +
        "ON CONFLICT(tx_hash,output_reference) DO UPDATE SET wallet_account_id=excluded.wallet_account_id,address=excluded.address," +
        "amount_atomic=excluded.amount_atomic,block_height=excluded.block_height,block_hash=excluded.block_hash,confirmations=0,status='detected',confirmed_at=NULL"
      ).bind(crypto.randomUUID(), wallet.wallet_account_id, tx.hash.toLowerCase(), "native:" + txIndex, address, amount, height, String(block.hash).toLowerCase()));
    }

    const logs = await getLogs(env, height, recipients);
    for (const log of logs) {
      if (normalizeEthereumAddress(String(log.address || "")) !== tokenContract || !Array.isArray(log.topics) || typeof log.data !== "string" || typeof log.transactionHash !== "string") continue;
      const topics = log.topics as unknown[];
      if (String(topics[0] || "").toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
      const recipient = typeof topics[2] === "string" ? addressFromTopic(topics[2]) : null;
      if (!recipient) continue;
      const wallet = tokenWatch.get(recipient);
      if (!wallet || Number(wallet.activation_height) > height) continue;
      const logIndex = typeof log.logIndex === "string" ? parseEthereumQuantity(log.logIndex) : statements.length;
      const amount = amountFromHex(log.data);
      if (BigInt(amount) <= 0n) continue;
      statements.push(env.DB.prepare(
        "INSERT INTO ethereum_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract," +
        "amount_atomic,block_height,block_hash,confirmations,status) VALUES(?,?,'ERC20','USDT',?,?,?,?,?,?,?,0,'detected') " +
        "ON CONFLICT(tx_hash,output_reference) DO UPDATE SET wallet_account_id=excluded.wallet_account_id,address=excluded.address," +
        "token_contract=excluded.token_contract,amount_atomic=excluded.amount_atomic,block_height=excluded.block_height," +
        "block_hash=excluded.block_hash,confirmations=0,status='detected',confirmed_at=NULL"
      ).bind(crypto.randomUUID(), wallet.wallet_account_id, log.transactionHash.toLowerCase(), "erc20:" + logIndex, recipient, tokenContract, amount, height, String(block.hash).toLowerCase()));
    }
    transfersDetected += statements.length;
    await saveStatements(env.DB, statements);
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO ethereum_scanned_blocks(height,block_hash,previous_block_hash) VALUES(?,?,?)")
        .bind(height, String(block.hash).toLowerCase(), String(block.parentHash || "").toLowerCase() || null),
      env.DB.prepare(
        "UPDATE ethereum_monitor_state SET last_scanned_height=?,last_scanned_hash=?,last_tip_height=?," +
        "last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='ethereum-mainnet'"
      ).bind(height, String(block.hash).toLowerCase(), tip)
    ]);
    blocksScanned++;
    cursor = height;
  }

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE ethereum_transfers SET confirmations=MAX(0,?-block_height+1)," +
      "status=CASE WHEN ?>=block_height+11 THEN 'confirmed' ELSE 'confirming' END," +
      "confirmed_at=CASE WHEN ?>=block_height+11 THEN COALESCE(confirmed_at,CURRENT_TIMESTAMP) ELSE NULL END " +
      "WHERE status IN ('detected','confirming','confirmed') AND block_height<=?"
    ).bind(tip, tip, tip, tip),
    env.DB.prepare(
      "UPDATE ethereum_monitor_state SET last_tip_height=?,last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='ethereum-mainnet'"
    ).bind(tip),
    env.DB.prepare("DELETE FROM ethereum_scanned_blocks WHERE height<?").bind(Math.max(0, tip - 24))
  ]);
  const countRows = await env.DB.prepare("SELECT status,COUNT(*) AS total FROM ethereum_transfers GROUP BY status").all<{ status: string; total: number }>();
  const transfers = { detected: 0, confirming: 0, confirmed: 0, orphaned: 0 };
  for (const row of countRows.results || []) if (row.status in transfers) transfers[row.status as keyof typeof transfers] = Number(row.total);
  return {
    network: "Ethereum Mainnet", tip_height: tip, last_scanned_height: cursor, blocks_scanned: blocksScanned,
    watched_addresses: watch.length, transfers_detected: transfersDetected, transfers,
    confirmations_required: CONFIRMATIONS_REQUIRED, ledger_crediting: "disabled"
  };
}

export async function testEthereumRpc(env: EthereumMonitorEnv) {
  const tip = await getTip(env);
  const block = await getBlock(env, tip, false);
  return {
    connectivity: "passed" as const,
    provider: env.ETHEREUM_RPC_URL ? "configured Ethereum JSON-RPC" : "PublicNode shared public RPC",
    network: "Ethereum Mainnet",
    chain_id: 1,
    block_height: tip,
    block_hash: String(block.hash).toLowerCase()
  };
}
