import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.env.PORT || 10000);
const rpcHost = process.env.BITCOIN_RPC_HOST;
const rpcUser = process.env.BITCOIN_RPC_USER;
const rpcPassword = process.env.BITCOIN_RPC_PASSWORD;
const hmacSecret = process.env.BITCOIN_GATEWAY_HMAC_SECRET;
if (!rpcHost || !rpcUser || !rpcPassword || !hmacSecret) {
  throw new Error("Required Bitcoin gateway environment is missing");
}

const rpcUrl = `http://${rpcHost}:8332/`;
const allowed = new Set(["getblockchaininfo", "getblockcount", "getblockhash", "getblock"]);
const rates = new Map();

function validCall(method, params) {
  if (!allowed.has(method) || !Array.isArray(params)) return false;
  if (method === "getblockchaininfo" || method === "getblockcount") return params.length === 0;
  if (method === "getblockhash") return params.length === 1 && Number.isSafeInteger(params[0]) && params[0] >= 0;
  return params.length === 2 && typeof params[0] === "string" &&
    /^[0-9a-f]{64}$/i.test(params[0]) && params[1] === 2;
}

async function callNode(method, params = []) {
  if (!validCall(method, params)) throw new Error("Invalid or disallowed RPC call");
  const response = await fetch(rpcUrl, {
    method: "POST",
    headers: {
      authorization: "Basic " + Buffer.from(`${rpcUser}:${rpcPassword}`).toString("base64"),
      "content-type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: "gateway", method, params }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Bitcoin node HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error("Bitcoin node RPC returned an error");
  return payload.result;
}

function permittedRate(req) {
  const now = Date.now();
  const ip = req.socket.remoteAddress || "unknown";
  const old = rates.get(ip);
  if (!old || now - old.start > 60_000) {
    rates.set(ip, { start: now, count: 1 });
    return true;
  }
  old.count += 1;
  return old.count <= 120;
}

function send(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    try {
      const info = await callNode("getblockchaininfo");
      return send(res, 200, {
        ok: true,
        chain: info.chain,
        blocks: info.blocks,
        headers: info.headers,
        initialblockdownload: info.initialblockdownload,
      });
    } catch {
      return send(res, 503, { ok: false });
    }
  }

  if (req.method !== "POST" || req.url !== "/") return send(res, 404, { error: "not_found" });
  if (!permittedRate(req)) return send(res, 429, { error: "rate_limited" });
  const timestamp = req.headers["x-bitcoin-timestamp"];
  const signature = req.headers["x-bitcoin-signature"];
  if (typeof timestamp !== "string" || typeof signature !== "string" ||
      !/^\d{10,13}$/.test(timestamp) || !/^[0-9a-f]{64}$/i.test(signature)) {
    return send(res, 401, { error: "unauthorized" });
  }
  const time = Number(timestamp);
  const millis = timestamp.length === 10 ? time * 1000 : time;
  if (Math.abs(Date.now() - millis) > 60_000) return send(res, 401, { error: "expired" });

  let raw = "";
  try {
    for await (const part of req) {
      raw += part.toString();
      if (Buffer.byteLength(raw) > 64 * 1024) return send(res, 413, { error: "request_too_large" });
    }
  } catch {
    return send(res, 400, { error: "invalid_request" });
  }
  const expected = createHmac("sha256", hmacSecret).update(`${timestamp}\n${raw}`).digest();
  let supplied;
  try { supplied = Buffer.from(signature, "hex"); } catch { return send(res, 401, { error: "unauthorized" }); }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return send(res, 401, { error: "unauthorized" });
  }

  let request;
  try { request = JSON.parse(raw); } catch { return send(res, 400, { error: "invalid_json" }); }
  const { method, params = [], id = 1 } = request || {};
  if (!validCall(method, params)) return send(res, 403, { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not allowed" } });
  try {
    const result = await callNode(method, params);
    return send(res, 200, { jsonrpc: "2.0", id, result });
  } catch {
    return send(res, 502, { jsonrpc: "2.0", id, error: { code: -32000, message: "Node RPC unavailable" } });
  }
});

server.listen(port, "0.0.0.0");
