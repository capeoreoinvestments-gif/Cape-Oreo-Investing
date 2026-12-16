export interface TronMonitorEnv {
  DB: D1Database;
  TRON_SOLIDITY_API_URL?: string;
  TRON_API_KEY?: string;
  TRON_USDT_CONTRACT?: string;
}

interface WatchRow {
  wallet_account_id: string;
  address: string;
  activation_height: number;
}
interface MonitorState {
  last_scanned_height: number;
  last_scanned_hash: string;
}
interface TronBlock {
  blockID?: unknown;
  block_header?: { raw_data?: { number?: unknown; parentHash?: unknown } };
  transactions?: Array<{ txID?: unknown }>;
}
interface TronLog {
  address?: unknown;
  topics?: unknown;
  data?: unknown;
}
interface TronReceipt {
  id?: unknown;
  blockNumber?: unknown;
  receipt?: { result?: unknown };
  result?: unknown;
  log?: TronLog[];
}
export interface TronScanResult {
  network: "TRON Mainnet";
  tip_height: number;
  last_scanned_height: number;
  blocks_scanned: number;
  watched_addresses: number;
  transfers_detected: number;
  transfers: { detected: number; confirming: number; confirmed: number; orphaned: number };
  confirmation_source: "TRON SolidityNode";
  ledger_crediting: "disabled";
}

export const TRON_API_DEFAULT = "https://api.trongrid.io";
export const TRON_USDT_DEFAULT = "TXLAQ63Xg1NAzckPwKHvzw7CSEmLMEqcdj";
export const TRON_TRANSFER_TOPIC = "ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function decodeTronBase58(address: string): Uint8Array | null {
  const value = address.trim();
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value)) return null;
  let decoded = 0n;
  for (const char of value) {
    const digit = BASE58.indexOf(char);
    if (digit < 0) return null;
    decoded = decoded * 58n + BigInt(digit);
  }
  let hex = decoded.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const matched = hex.match(/.{2}/g);
  const bytes: string[] = matched ? [...matched] : [];
  while (bytes.length < 25) bytes.unshift("00");
  if (bytes.length !== 25 || bytes[0] !== "41") return null;
  return new Uint8Array(bytes.map(byte => Number.parseInt(byte, 16)));
}

export async function isTronAddress(address: string): Promise<boolean> {
  const bytes = decodeTronBase58(address);
  if (!bytes || bytes.length !== 25 || bytes[0] !== 0x41) return false;
  const payload = bytes.slice(0, 21);
  const first = await crypto.subtle.digest("SHA-256", payload);
  const second = await crypto.subtle.digest("SHA-256", first);
  const checksum = new Uint8Array(second).slice(0, 4);
  for (let i = 0; i < 4; i++) {
    if (bytes[21 + i] !== checksum[i]) return false;
  }
  return true;
}

export function tronAddressHex(address: string): string | null {
  const bytes = decodeTronBase58(address);
  if (!bytes) return null;
  return Array.from(bytes.slice(1, 21)).map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function normalizeTronHexAddress(value: string): string | null {
  const clean = value.replace(/^0x/i, "").toLowerCase();
  if (/^41[0-9a-f]{40}$/.test(clean)) return clean.slice(2);
  if (/^[0-9a-f]{40}$/.test(clean)) return clean;
  return null;
}

export function parseTronHeight(value: unknown): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error("tron_rpc_invalid_height");
  return parsed;
}

function blockHeight(block: TronBlock): number {
  return parseTronHeight(block.block_header?.raw_data?.number);
}
function blockHash(block: TronBlock): string {
  const value = block.blockID;
  if (typeof value !== "string" || !/^[0-9a-f]{64}$/i.test(value)) throw new Error("tron_rpc_invalid_block_hash");
  return value.toLowerCase();
}

async function tronPost(env: TronMonitorEnv, path: string, body: Record<string, unknown> = {}): Promise<unknown> {
  const base = env.TRON_SOLIDITY_API_URL || TRON_API_DEFAULT;
  let url: URL;
  try {
    url = new URL(path.replace(/^\//, ""), base.replace(/\/+$/, "") + "/");
  } catch {
    throw new Error("tron_rpc_url_invalid");
  }
  if (url.protocol !== "https:") throw new Error("tron_rpc_https_required");
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (env.TRON_API_KEY) headers["TRON-PRO-API-KEY"] = env.TRON_API_KEY;
  else if (/trongrid\.io$/i.test(url.hostname)) throw new Error("tron_api_key_required");
  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000)
    });
  } catch {
    throw new Error("tron_rpc_unreachable");
  }
  if (!response.ok) throw new Error("tron_rpc_http_" + response.status);
  let payload: unknown;
  try {
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 12 * 1024 * 1024) throw new Error("tron_rpc_response_too_large");
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > 12 * 1024 * 1024) throw new Error("tron_rpc_response_too_large");
    payload = JSON.parse(text);
  } catch (error) {
    if (error instanceof Error && error.message === "tron_rpc_response_too_large") throw error;
    throw new Error("tron_rpc_invalid_json");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("tron_rpc_unexpected_response");
  const record = payload as Record<string, unknown>;
  if (record.Error || record.error) throw new Error("tron_rpc_provider_error");
  return payload;
}

export const tronRpc = tronPost;

async function getSolidifiedBlock(env: TronMonitorEnv, height: number): Promise<TronBlock> {
  const block = await tronPost(env, "walletsolidity/getblockbynum", { num: height, visible: true }) as TronBlock;
  if (!block || blockHeight(block) !== height || (block.transactions !== undefined && !Array.isArray(block.transactions))) throw new Error("tron_rpc_unexpected_block_shape");
  blockHash(block);
  return block;
}

async function getTip(env: TronMonitorEnv): Promise<{ height: number; hash: string }> {
  const block = await tronPost(env, "walletsolidity/getnowblock", { visible: true }) as TronBlock;
  const height = blockHeight(block);
  return { height, hash: blockHash(block) };
}
export async function getTronTipHeight(env: TronMonitorEnv): Promise<number> {
  return (await getTip(env)).height;
}

async function scanReceipts(env: TronMonitorEnv, height: number): Promise<TronReceipt[]> {
  const result = await tronPost(env, "walletsolidity/gettransactioninfobyblocknum", { num: height });
  if (!Array.isArray(result)) throw new Error("tron_rpc_invalid_block_receipts");
  return result as TronReceipt[];
}

export async function scanTronMainnet(env: TronMonitorEnv, maxBlocks = 2): Promise<TronScanResult> {
  if (!Number.isInteger(maxBlocks) || maxBlocks < 1 || maxBlocks > 50) throw new Error("tron_scan_block_limit_invalid");
  const tip = await getTip(env);
  const contractText = env.TRON_USDT_CONTRACT || TRON_USDT_DEFAULT;
  if (contractText.startsWith("T") && !await isTronAddress(contractText)) {
    throw new Error("tron_usdt_contract_invalid");
  }
  const contractHex = tronAddressHex(contractText) || normalizeTronHexAddress(contractText);
  if (!contractHex) throw new Error("tron_usdt_contract_invalid");
  const rows = await env.DB.prepare(
    "SELECT w.wallet_account_id,w.address,w.activation_height FROM chain_monitor_watchlist w " +
    "JOIN wallet_accounts wa ON wa.id=w.wallet_account_id AND wa.asset='USDT' AND wa.network='TRC20' " +
    "JOIN deposit_addresses d ON d.wallet_account_id=w.wallet_account_id AND d.network='TRC20' " +
    "AND d.address=w.address AND d.status='active' WHERE w.network='TRC20' AND w.status='active' ORDER BY w.activation_height"
  ).all<WatchRow>();
  const checkedWatch = await Promise.all(
    (rows.results || []).map(async row => ({
      row,
      addressHex: (await isTronAddress(row.address)) ? tronAddressHex(row.address) : null
    }))
  );
  const watch = checkedWatch.filter(item => item.addressHex !== null);
  const watchByAddress = new Map(watch.map(item => [item.addressHex as string, item.row]));

  let state = await env.DB.prepare(
    "SELECT last_scanned_height,last_scanned_hash FROM tron_monitor_state WHERE id='tron-mainnet'"
  ).first<MonitorState>();
  if (!state) {
    const activation = watch.length ? Math.min(...watch.map(item => Number(item.row.activation_height))) : tip.height + 1;
    const base = Math.max(0, Math.min(tip.height, activation - 1));
    const baseBlock = await getSolidifiedBlock(env, base);
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO tron_scanned_blocks(height,block_hash,previous_block_hash) VALUES(?,?,NULL)")
        .bind(base, blockHash(baseBlock)),
      env.DB.prepare(
        "INSERT INTO tron_monitor_state(id,last_scanned_height,last_scanned_hash,last_tip_height,last_error) " +
        "VALUES('tron-mainnet',?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET " +
        "last_scanned_height=excluded.last_scanned_height,last_scanned_hash=excluded.last_scanned_hash," +
        "last_tip_height=excluded.last_tip_height,last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP"
      ).bind(base, blockHash(baseBlock), tip.height)
    ]);
    state = { last_scanned_height: base, last_scanned_hash: blockHash(baseBlock) };
  }

  let cursor = Number(state.last_scanned_height);
  const canonical = await getSolidifiedBlock(env, Math.min(cursor, tip.height));
  if (cursor > tip.height || blockHash(canonical) !== String(state.last_scanned_hash).toLowerCase()) {
    const anchor = Math.min(cursor, tip.height);
    const history = await env.DB.prepare(
      "SELECT height,block_hash FROM tron_scanned_blocks WHERE height>=? AND height<? ORDER BY height DESC"
    ).bind(Math.max(0, anchor - 12), anchor).all<{ height: number; block_hash: string }>();
    let common: { height: number; hash: string } | null = null;
    for (const row of history.results || []) {
      const candidate = await getSolidifiedBlock(env, Number(row.height));
      if (blockHash(candidate) === row.block_hash.toLowerCase()) {
        common = { height: Number(row.height), hash: row.block_hash.toLowerCase() };
        break;
      }
    }
    if (!common) throw new Error("tron_deep_reorg_manual_review");
    await env.DB.batch([
      env.DB.prepare("UPDATE tron_transfers SET status='orphaned',confirmations=0,confirmed_at=NULL WHERE block_height>? AND status<>'orphaned'")
        .bind(common.height),
      env.DB.prepare("DELETE FROM tron_scanned_blocks WHERE height>?").bind(common.height),
      env.DB.prepare(
        "UPDATE tron_monitor_state SET last_scanned_height=?,last_scanned_hash=?,last_tip_height=?," +
        "last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='tron-mainnet'"
      ).bind(common.height, common.hash, tip.height)
    ]);
    cursor = common.height;
  }

  let blocksScanned = 0;
  let transfersDetected = 0;
  const receiptsByBlock = new Map<number, TronReceipt[]>();
  for (let height = cursor + 1; height <= tip.height && blocksScanned < maxBlocks; height++) {
    const block = await getSolidifiedBlock(env, height);
    const receipts = watch.length ? await scanReceipts(env, height) : [];
    receiptsByBlock.set(height, receipts);
    const blockTransactionIds = new Set(
      (block.transactions || [])
        .map(transaction => typeof transaction.txID === "string" ? transaction.txID.toLowerCase() : "")
        .filter(transactionId => /^[0-9a-f]{64}$/.test(transactionId))
    );
    const statements: D1PreparedStatement[] = [];
    for (const receipt of receiptsByBlock.get(height) || []) {
      if (typeof receipt.id !== "string" || !blockTransactionIds.has(receipt.id.toLowerCase()) || !Array.isArray(receipt.log)) continue;
      if (receipt.blockNumber !== undefined && parseTronHeight(receipt.blockNumber) !== height) continue;
      const transactionStatus = String(receipt.result || "").toUpperCase();
      const contractStatus = String(receipt.receipt?.result || "").toUpperCase();
      if (transactionStatus === "FAILED" || contractStatus !== "SUCCESS") continue;
      for (let logIndex = 0; logIndex < receipt.log.length; logIndex++) {
        const log = receipt.log[logIndex];
        if (normalizeTronHexAddress(String(log.address || "")) !== contractHex || !Array.isArray(log.topics)) continue;
        const topics = log.topics as unknown[];
        if (String(topics[0] || "").toLowerCase().replace(/^0x/, "") !== TRON_TRANSFER_TOPIC) continue;
        if (typeof topics[2] !== "string" || typeof log.data !== "string" || !/^(?:0x)?[0-9a-f]+$/i.test(log.data)) continue;
        const recipientHex = String(topics[2]).replace(/^0x/i, "").slice(-40).toLowerCase();
        const wallet = watchByAddress.get(recipientHex);
        if (!wallet || Number(wallet.activation_height) > height) continue;
        const amount = BigInt("0x" + log.data.replace(/^0x/i, "")).toString();
        if (amount === "0") continue;
        statements.push(env.DB.prepare(
          "INSERT INTO tron_transfers(id,wallet_account_id,network,asset,tx_hash,output_reference,address,token_contract," +
          "amount_atomic,block_height,block_hash,confirmations,status,confirmed_at) " +
          "VALUES(?,?,'TRC20','USDT',?,?,?,?,?,?,?,1,'confirmed',CURRENT_TIMESTAMP) " +
          "ON CONFLICT(tx_hash,output_reference) DO UPDATE SET wallet_account_id=excluded.wallet_account_id," +
          "address=excluded.address,token_contract=excluded.token_contract,amount_atomic=excluded.amount_atomic," +
          "block_height=excluded.block_height,block_hash=excluded.block_hash,confirmations=1,status='confirmed',confirmed_at=COALESCE(confirmed_at,CURRENT_TIMESTAMP)"
        ).bind(crypto.randomUUID(), wallet.wallet_account_id, receipt.id.toLowerCase(), "log:" + logIndex, wallet.address, contractText, amount, height, blockHash(block)));
      }
    }
    transfersDetected += statements.length;
    for (let i = 0; i < statements.length; i += 80) await env.DB.batch(statements.slice(i, i + 80));
    await env.DB.batch([
      env.DB.prepare("INSERT OR REPLACE INTO tron_scanned_blocks(height,block_hash,previous_block_hash) VALUES(?,?,?)")
        .bind(height, blockHash(block), String(block.block_header?.raw_data?.parentHash || "").toLowerCase() || null),
      env.DB.prepare(
        "UPDATE tron_monitor_state SET last_scanned_height=?,last_scanned_hash=?,last_tip_height=?," +
        "last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='tron-mainnet'"
      ).bind(height, blockHash(block), tip.height)
    ]);
    blocksScanned++;
    cursor = height;
  }

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE tron_transfers SET confirmations=MAX(1,?-block_height+1),status='confirmed'," +
      "confirmed_at=COALESCE(confirmed_at,CURRENT_TIMESTAMP) WHERE status IN ('detected','confirming','confirmed') AND block_height<=?"
    ).bind(tip.height, tip.height),
    env.DB.prepare(
      "UPDATE tron_monitor_state SET last_tip_height=?,last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='tron-mainnet'"
    ).bind(tip.height),
    env.DB.prepare("DELETE FROM tron_scanned_blocks WHERE height<?").bind(Math.max(0, tip.height - 24))
  ]);
  const countRows = await env.DB.prepare("SELECT status,COUNT(*) AS total FROM tron_transfers GROUP BY status").all<{ status: string; total: number }>();
  const transfers = { detected: 0, confirming: 0, confirmed: 0, orphaned: 0 };
  for (const row of countRows.results || []) if (row.status in transfers) transfers[row.status as keyof typeof transfers] = Number(row.total);
  return {
    network: "TRON Mainnet", tip_height: tip.height, last_scanned_height: cursor, blocks_scanned: blocksScanned,
    watched_addresses: watch.length, transfers_detected: transfersDetected, transfers,
    confirmation_source: "TRON SolidityNode", ledger_crediting: "disabled"
  };
}

export async function testTronRpc(env: TronMonitorEnv) {
  const tip = await getTip(env);
  const block = await getSolidifiedBlock(env, tip.height);
  return {
    connectivity: "passed" as const,
    provider: env.TRON_SOLIDITY_API_URL || TRON_API_DEFAULT,
    network: "TRON Mainnet",
    confirmation_source: "TRON SolidityNode",
    block_height: tip.height,
    block_hash: blockHash(block)
  };
}
