export interface BitcoinMainnetMonitorEnv {
  DB: D1Database;
  BITCOIN_ALCHEMY_API_KEY?: string;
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
interface RpcVout {
  n?: number;
  value?: number;
  scriptPubKey?: { addresses?: unknown[]; address?: unknown };
}
interface RpcTransaction {
  txid?: unknown;
  vout?: RpcVout[];
}
interface RpcBlock {
  height?: unknown;
  hash?: unknown;
  tx?: RpcTransaction[];
  previousblockhash?: unknown;
}
export interface BitcoinMainnetScanResult {
  network: "Bitcoin Mainnet";
  tip_height: number;
  last_scanned_height: number;
  blocks_scanned: number;
  watched_addresses: number;
  outputs_detected: number;
  outputs: { detected: number; confirming: number; confirmed: number; orphaned: number };
  confirmations_required: 6;
  ledger_crediting: "disabled";
}

export function isBitcoinMainnetAddress(address: string): boolean {
  const value = address.trim();
  if (/^bc1[ac-hj-np-z02-9]{11,71}$/i.test(value)) {
    return value === value.toLowerCase() || value === value.toUpperCase();
  }
  return /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(value);
}

export function normalizeBitcoinMainnetAddress(address: string): string {
  const value = address.trim();
  return /^bc1/i.test(value) ? value.toLowerCase() : value;
}

function bitcoinAddressKey(address: string): string {
  return normalizeBitcoinMainnetAddress(address);
}

export function validateBitcoinBlockLink(
  block: RpcBlock,
  expectedHeight: number,
  expectedHash: string,
  previousHash: string
): boolean {
  if (
    Number(block.height) !== expectedHeight ||
    typeof block.hash !== "string" ||
    !/^[0-9a-f]{64}$/i.test(block.hash) ||
    block.hash.toLowerCase() !== expectedHash.toLowerCase()
  ) return false;
  if (expectedHeight === 0) return block.previousblockhash == null;
  return typeof block.previousblockhash === "string" &&
    /^[0-9a-f]{64}$/i.test(block.previousblockhash) &&
    block.previousblockhash.toLowerCase() === previousHash.toLowerCase();
}

export function parseBitcoinHeight(value: unknown): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^0x[0-9a-f]+$/i.test(value)) {
    const parsed = Number.parseInt(value, 16);
    if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed;
  }
  throw new Error("bitcoin_rpc_invalid_height");
}

export async function bitcoinRpc(
  env: BitcoinMainnetMonitorEnv,
  method: string,
  params: unknown[] = []
): Promise<unknown> {
  const key = env.BITCOIN_ALCHEMY_API_KEY;
  if (!key) throw new Error("bitcoin_rpc_secret_not_configured");

  let response: Response;
  try {
    response = await fetch("https://bitcoin-mainnet.g.alchemy.com/v2/" + key, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(20_000)
    });
  } catch {
    throw new Error("bitcoin_rpc_unreachable");
  }
  if (!response.ok) {
    // Alchemy's HTTP status alone is not enough to diagnose authorization and
    // capacity failures. Read only a small bounded error body and map known
    // provider messages to stable, non-sensitive diagnostic codes. Never log
    // or return the raw body (it may contain provider/account details).
    let providerMessage = "";
    try {
      const reader = response.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (total < 4096) {
          const part = await reader.read();
          if (part.done) break;
          const remaining = 4096 - total;
          const chunk = part.value.byteLength > remaining ? part.value.slice(0, remaining) : part.value;
          chunks.push(chunk);
          total += chunk.byteLength;
          if (part.value.byteLength > remaining || total >= 4096) {
            // Stop at the cap even when the provider sends exactly 4096 bytes
            // and leaves the stream open; do not retain a live reader.
            try { await reader.cancel(); } catch {}
            break;
          }
        }
        const bytes = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        providerMessage = new TextDecoder().decode(bytes).toLowerCase();
      }
    } catch {
      // Preserve the HTTP status diagnostic if the provider body is unreadable.
    }
    if (providerMessage.includes("monthly capacity limit exceeded")) {
      throw new Error("bitcoin_rpc_capacity_limit");
    }
    if (providerMessage.includes("app is inactive")) {
      throw new Error("bitcoin_rpc_app_inactive");
    }
    if (providerMessage.includes("whitelist") || providerMessage.includes("not on allowlist")) {
      throw new Error("bitcoin_rpc_origin_not_allowed");
    }
    if (providerMessage.includes("utxo requests are not allowed")) {
      throw new Error("bitcoin_rpc_utxo_not_enabled");
    }
    if (providerMessage.includes("invalid access key") || providerMessage.includes("must be authenticated")) {
      throw new Error("bitcoin_rpc_invalid_api_key");
    }
    throw new Error("bitcoin_rpc_http_" + response.status);
  }

  // A verbosity-2 block response is larger than ordinary RPC replies. Bound it
  // explicitly so an unexpectedly large provider response cannot exhaust Worker memory.
  const maxResponseBytes = 16 * 1024 * 1024;
  let responseText: string;
  try {
    const declaredLength = response.headers.get("content-length");
    if (declaredLength && /^\d+$/.test(declaredLength) && Number(declaredLength) > maxResponseBytes) {
      try { await response.body?.cancel(); } catch {}
      throw new Error("bitcoin_rpc_response_too_large");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("bitcoin_rpc_invalid_json");
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      totalBytes += part.value.byteLength;
      if (totalBytes > maxResponseBytes) {
        try { await reader.cancel(); } catch {}
        throw new Error("bitcoin_rpc_response_too_large");
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    responseText = new TextDecoder().decode(bytes);
  } catch (error) {
    if (error instanceof Error && error.message === "bitcoin_rpc_response_too_large") throw error;
    throw new Error("bitcoin_rpc_invalid_json");
  }

  let payload: { jsonrpc?: unknown; id?: unknown; error?: unknown; result?: unknown };
  try {
    payload = JSON.parse(responseText) as { jsonrpc?: unknown; id?: unknown; error?: unknown; result?: unknown };
  } catch {
    throw new Error("bitcoin_rpc_invalid_json");
  }
  if (!payload || typeof payload !== "object" || payload.jsonrpc !== "2.0" || payload.id !== 1) {
    throw new Error("bitcoin_rpc_invalid_envelope");
  }
  if (payload.error) throw new Error("bitcoin_rpc_method_or_provider_error");
  if (!Object.prototype.hasOwnProperty.call(payload, "result")) {
    throw new Error("bitcoin_rpc_missing_result");
  }
  return payload.result;
}

export function bitcoinSats(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error("bitcoin_rpc_invalid_output_value");
  }
  const sats = value * 100_000_000;
  const rounded = Math.round(sats);
  if (!Number.isSafeInteger(rounded) || Math.abs(sats - rounded) > 1e-4) {
    throw new Error("bitcoin_rpc_output_precision_invalid");
  }
  return String(rounded);
}

export async function scanBitcoinMainnet(
  env: BitcoinMainnetMonitorEnv,
  maxBlocks = 2
): Promise<BitcoinMainnetScanResult> {
  if (!Number.isInteger(maxBlocks) || maxBlocks < 1 || maxBlocks > 10) {
    throw new Error("bitcoin_scan_block_limit_invalid");
  }

  const chainInfo = await bitcoinRpc(env, "getblockchaininfo") as { chain?: unknown; blocks?: unknown; initialblockdownload?: unknown } | null;
  if (!chainInfo || chainInfo.chain !== "main") throw new Error("bitcoin_rpc_wrong_network");
  if (chainInfo.initialblockdownload === true) throw new Error("bitcoin_mainnet_initial_block_download");
  const tip = parseBitcoinHeight(chainInfo.blocks);
  const watchRows = await env.DB.prepare(
    "SELECT w.wallet_account_id,w.address,w.activation_height FROM bitcoin_mainnet_watchlist w " +
    "JOIN deposit_addresses d ON d.wallet_account_id=w.wallet_account_id AND d.address=w.address " +
    "AND d.network='BITCOIN' AND d.chain='mainnet' AND d.status='active' WHERE w.status='active' ORDER BY w.activation_height"
  ).all<WatchRow>();
  const watch = watchRows.results ?? [];

  let state = await env.DB.prepare(
    "SELECT last_scanned_height,last_scanned_hash FROM bitcoin_mainnet_monitor_state WHERE id='bitcoin-mainnet'"
  ).first<MonitorState>();

  if (!state) {
    const activation = watch.length
      ? Math.min(...watch.map(row => Number(row.activation_height)))
      : tip;
    const base = Math.max(0, Math.min(tip, activation - 1));
    const baseHash = await bitcoinRpc(env, "getblockhash", [base]);
    if (typeof baseHash !== "string" || !/^[0-9a-f]{64}$/i.test(baseHash)) {
      throw new Error("bitcoin_rpc_invalid_block_hash");
    }
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR REPLACE INTO bitcoin_mainnet_scanned_blocks(height,block_hash,previous_block_hash) VALUES(?,?,NULL)"
      ).bind(base, baseHash.toLowerCase()),
      env.DB.prepare(
        "INSERT INTO bitcoin_mainnet_monitor_state(id,last_scanned_height,last_scanned_hash,last_tip_height,last_error) " +
        "VALUES('bitcoin-mainnet',?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET " +
        "last_scanned_height=excluded.last_scanned_height,last_scanned_hash=excluded.last_scanned_hash," +
        "last_tip_height=excluded.last_tip_height,last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP"
      ).bind(base, baseHash.toLowerCase(), tip)
    ]);
    state = { last_scanned_height: base, last_scanned_hash: baseHash.toLowerCase() };
  }

  let cursor = Number(state.last_scanned_height);
  let cursorHash = String(state.last_scanned_hash || "").toLowerCase();
  const canonical = await bitcoinRpc(env, "getblockhash", [Math.min(cursor, tip)]);
  if (typeof canonical !== "string") throw new Error("bitcoin_rpc_invalid_block_hash");

  if (cursor > tip || canonical.toLowerCase() !== cursorHash) {
    const anchor = Math.min(cursor, tip);
    const historyRows = await env.DB.prepare(
      "SELECT height,block_hash FROM bitcoin_mainnet_scanned_blocks WHERE height>=? AND height<? ORDER BY height DESC"
    ).bind(Math.max(0, anchor - 12), anchor).all<{ height: number; block_hash: string }>();
    let common: { height: number; hash: string } | null = null;

    for (const row of historyRows.results ?? []) {
      const blockHash = await bitcoinRpc(env, "getblockhash", [Number(row.height)]);
      if (typeof blockHash === "string" && blockHash.toLowerCase() === row.block_hash.toLowerCase()) {
        common = { height: Number(row.height), hash: row.block_hash.toLowerCase() };
        break;
      }
    }
    if (!common) throw new Error("bitcoin_mainnet_deep_reorg_manual_review");

    await env.DB.batch([
      env.DB.prepare(
        "UPDATE bitcoin_mainnet_outputs SET status='orphaned',confirmations=0,confirmed_at=NULL " +
        "WHERE block_height>? AND status<>'orphaned'"
      ).bind(common.height),
      env.DB.prepare("DELETE FROM bitcoin_mainnet_scanned_blocks WHERE height>?").bind(common.height),
      env.DB.prepare(
        "UPDATE bitcoin_mainnet_monitor_state SET last_scanned_height=?,last_scanned_hash=?,last_tip_height=?," +
        "last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-mainnet'"
      ).bind(common.height, common.hash, tip)
    ]);
    cursor = common.height;
    cursorHash = common.hash;
  }

  const watchByAddress = new Map(
    watch
      .filter(row => isBitcoinMainnetAddress(row.address))
      .map(row => [bitcoinAddressKey(row.address), row] as const)
  );

  let blocksScanned = 0;
  let outputsDetected = 0;
  for (let height = cursor + 1; height <= tip && blocksScanned < maxBlocks; height++) {
    const blockHash = await bitcoinRpc(env, "getblockhash", [height]);
    if (typeof blockHash !== "string" || !/^[0-9a-f]{64}$/i.test(blockHash)) {
      throw new Error("bitcoin_rpc_invalid_block_hash");
    }

    const hashValue = blockHash.toLowerCase();
    const hasActiveWatch = watch.some(row => Number(row.activation_height) <= height);
    let block: RpcBlock | null = null;
    const statements: D1PreparedStatement[] = [];

    if (hasActiveWatch) {
      const candidate = await bitcoinRpc(env, "getblock", [hashValue, 2]) as RpcBlock | null;
      if (
        !candidate ||
        !validateBitcoinBlockLink(candidate, height, hashValue, cursorHash) ||
        !Array.isArray(candidate.tx)
      ) {
        throw new Error("bitcoin_rpc_unexpected_block_shape");
      }
      block = candidate;

      for (const tx of block.tx ?? []) {
        if (typeof tx.txid !== "string" || !Array.isArray(tx.vout)) continue;
        for (let index = 0; index < tx.vout.length; index++) {
          const vout = tx.vout[index];
          const script = vout?.scriptPubKey ?? {};
          const addresses = Array.isArray(script.addresses)
            ? script.addresses
            : script.address
              ? [script.address]
              : [];

          for (const address of addresses) {
            const addressText = String(address);
            const wallet = watchByAddress.get(bitcoinAddressKey(addressText));
            if (!wallet || Number(wallet.activation_height) > height) continue;

            statements.push(
              env.DB.prepare(
                "INSERT INTO bitcoin_mainnet_outputs(id,wallet_account_id,tx_hash,output_index,address,amount_sats," +
                "block_height,block_hash,confirmations,status) VALUES(?,?,?,?,?,?,?,?,0,'detected') " +
                "ON CONFLICT(tx_hash,output_index) DO UPDATE SET wallet_account_id=excluded.wallet_account_id," +
                "address=excluded.address,amount_sats=excluded.amount_sats,block_height=excluded.block_height," +
                "block_hash=excluded.block_hash,confirmations=0,status='detected',confirmed_at=NULL"
              ).bind(
                crypto.randomUUID(),
                wallet.wallet_account_id,
                tx.txid.toLowerCase(),
                Number.isInteger(vout.n) ? vout.n : index,
                addressText,
                bitcoinSats(vout.value),
                height,
                hashValue
              )
            );
          }
        }
      }
    }

    statements.push(
      env.DB.prepare(
        "INSERT OR REPLACE INTO bitcoin_mainnet_scanned_blocks(height,block_hash,previous_block_hash) VALUES(?,?,?)"
      ).bind(
        height,
        hashValue,
        block?.previousblockhash ? String(block.previousblockhash).toLowerCase() : null
      )
    );
    statements.push(
      env.DB.prepare(
        "UPDATE bitcoin_mainnet_monitor_state SET last_scanned_height=?,last_scanned_hash=?,last_tip_height=?," +
        "last_success_at=CURRENT_TIMESTAMP,last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-mainnet'"
      ).bind(height, hashValue, tip)
    );

    await env.DB.batch(statements);
    outputsDetected += statements.length - 2;
    blocksScanned++;
    cursor = height;
    cursorHash = hashValue;
  }

  await env.DB.batch([
    env.DB.prepare(
      "UPDATE bitcoin_mainnet_outputs SET confirmations=MAX(0,?-block_height+1)," +
      "status=CASE WHEN ?>=block_height+5 THEN 'confirmed' ELSE 'confirming' END," +
      "confirmed_at=CASE WHEN ?>=block_height+5 THEN COALESCE(confirmed_at,CURRENT_TIMESTAMP) ELSE NULL END " +
      "WHERE status IN ('detected','confirming','confirmed') AND block_height<=?"
    ).bind(tip, tip, tip, tip),
    env.DB.prepare(
      "UPDATE bitcoin_mainnet_monitor_state SET last_tip_height=?,last_success_at=CURRENT_TIMESTAMP," +
      "last_error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-mainnet'"
    ).bind(tip),
    env.DB.prepare("DELETE FROM bitcoin_mainnet_scanned_blocks WHERE height<?").bind(Math.max(0, tip - 24))
  ]);

  const countRows = await env.DB.prepare(
    "SELECT status,COUNT(*) AS total FROM bitcoin_mainnet_outputs GROUP BY status"
  ).all<{ status: string; total: number }>();
  const outputs = { detected: 0, confirming: 0, confirmed: 0, orphaned: 0 };
  for (const row of countRows.results ?? []) {
    if (row.status in outputs) outputs[row.status as keyof typeof outputs] = Number(row.total);
  }

  return {
    network: "Bitcoin Mainnet",
    tip_height: tip,
    last_scanned_height: cursor,
    blocks_scanned: blocksScanned,
    watched_addresses: watch.length,
    outputs_detected: outputsDetected,
    outputs,
    confirmations_required: 6,
    ledger_crediting: "disabled"
  };
}

export async function testBitcoinMainnetRpc(env: BitcoinMainnetMonitorEnv) {
  const info = await bitcoinRpc(env, "getblockchaininfo") as { chain?: unknown; blocks?: unknown; headers?: unknown; initialblockdownload?: unknown } | null;
  if (!info || info.chain !== "main") throw new Error("bitcoin_rpc_wrong_network");
  const tip = parseBitcoinHeight(info.blocks);
  const blockHash = await bitcoinRpc(env, "getblockhash", [tip]);
  if (typeof blockHash !== "string" || !/^[0-9a-f]{64}$/i.test(blockHash)) {
    throw new Error("bitcoin_rpc_invalid_block_hash");
  }
  const block = await bitcoinRpc(env, "getblock", [blockHash, 2]) as RpcBlock | null;
  if (!block || Number(block.height) !== tip || String(block.hash || "").toLowerCase() !== blockHash.toLowerCase() || !Array.isArray(block.tx)) {
    throw new Error("bitcoin_rpc_unexpected_block_shape");
  }
  return {
    connectivity: "passed" as const,
    provider: "Alchemy",
    network: "Bitcoin Mainnet",
    block_height: tip,
    headers_height: parseBitcoinHeight(info.headers),
    initial_block_download: Boolean(info.initialblockdownload),
    transactions_in_tip_block: block.tx.length
  };
}

export async function validateBitcoinMainnetAddress(env: BitcoinMainnetMonitorEnv, address: string): Promise<boolean> {
  if (!isBitcoinMainnetAddress(address)) return false;
  const result = await bitcoinRpc(env, "validateaddress", [address]) as { isvalid?: unknown } | null;
  return result?.isvalid === true;
}

export const bitcoinMainnetRpc = bitcoinRpc;
export const parseBitcoinMainnetHeight = parseBitcoinHeight;
