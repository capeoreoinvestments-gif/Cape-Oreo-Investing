import { afterEach, describe, expect, it, vi } from "vitest";
import {
  bitcoinRpc,
  bitcoinSats,
  isBitcoinMainnetAddress,
  normalizeBitcoinMainnetAddress,
  parseBitcoinHeight,
  testBitcoinMainnetRpc,
  validateBitcoinMainnetAddress,
  validateBitcoinBlockLink
} from "../src/bitcoin-mainnet";

const env = { DB: {} as D1Database, BITCOIN_ALCHEMY_API_KEY: "test-key" };
const hash = "00000000000000000000669ed57030eb18020ee7029c064f10505156be203d80";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Bitcoin Mainnet validation", () => {
  it("accepts mainnet address formats and rejects testnet prefixes", () => {
    expect(isBitcoinMainnetAddress("bc1q" + "a".repeat(30))).toBe(true);
    expect(isBitcoinMainnetAddress("1BoatSLRHtKNngkdXEeobR76b53LETtpyT")).toBe(true);
    expect(isBitcoinMainnetAddress("3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy")).toBe(true);
    expect(isBitcoinMainnetAddress("tb1q" + "a".repeat(30))).toBe(false);
    expect(isBitcoinMainnetAddress("")).toBe(false);
  });

  it("normalizes uppercase bech32 to one canonical stored address", () => {
    const lower = "bc1q" + "a".repeat(30);
    expect(isBitcoinMainnetAddress(lower.toUpperCase())).toBe(true);
    expect(normalizeBitcoinMainnetAddress(lower.toUpperCase())).toBe(lower);
    expect(normalizeBitcoinMainnetAddress("1BoatSLRHtKNngkdXEeobR76b53LETtpyT")).toBe("1BoatSLRHtKNngkdXEeobR76b53LETtpyT");
    expect(isBitcoinMainnetAddress("bc1q" + "a".repeat(8) + "B" + "a".repeat(21))).toBe(false);
  });

  it("requires each scanned block to extend the previously verified block", () => {
    const previous = "1".repeat(64);
    const current = "2".repeat(64);
    expect(validateBitcoinBlockLink({ height: 101, hash: current, previousblockhash: previous }, 101, current, previous)).toBe(true);
    expect(validateBitcoinBlockLink({ height: 101, hash: current, previousblockhash: "3".repeat(64) }, 101, current, previous)).toBe(false);
    expect(validateBitcoinBlockLink({ height: 101, hash: "4".repeat(64), previousblockhash: previous }, 101, current, previous)).toBe(false);
    expect(validateBitcoinBlockLink({ height: 0, hash: current }, 0, current, "0".repeat(64))).toBe(true);
  });

  it("parses safe decimal and hexadecimal block heights", () => {
    expect(parseBitcoinHeight(100)).toBe(100);
    expect(parseBitcoinHeight("100")).toBe(100);
    expect(parseBitcoinHeight("0x64")).toBe(100);
    expect(() => parseBitcoinHeight(-1)).toThrow("bitcoin_rpc_invalid_height");
    expect(() => parseBitcoinHeight("1.2")).toThrow("bitcoin_rpc_invalid_height");
  });

  it("converts BTC values to exact satoshis", () => {
    expect(bitcoinSats(0.00000001)).toBe("1");
    expect(bitcoinSats(0.25)).toBe("25000000");
    expect(() => bitcoinSats(-1)).toThrow("bitcoin_rpc_invalid_output_value");
  });
});

describe("Bitcoin Mainnet RPC", () => {
  it("uses the Mainnet Alchemy endpoint and returns JSON-RPC results", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: 100 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(bitcoinRpc(env, "getblockcount")).resolves.toBe(100);
    expect(fetchMock.mock.calls[0][0]).toBe("https://bitcoin-mainnet.g.alchemy.com/v2/test-key");
  });

  it("maps Alchemy capacity and inactive-app errors to safe diagnostics", async () => {
    for (const [body, expected] of [
      ['{"error":"Monthly capacity limit exceeded."}', "bitcoin_rpc_capacity_limit"],
      ['{"error":"App is inactive."}', "bitcoin_rpc_app_inactive"],
      ['{"error":"Unspecified origin not on whitelist"}', "bitcoin_rpc_origin_not_allowed"]
    ]) {
      const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 403 }));
      vi.stubGlobal("fetch", fetchMock);
      await expect(bitcoinRpc(env, "getblockcount")).rejects.toThrow(expected);
    }
  });

  it("identifies Bitcoin UTXO entitlement and invalid-key errors without exposing provider text", async () => {
    const utxoFetch = vi.fn().mockResolvedValue(new Response('{"error":"UTXO requests are not allowed."}', { status: 401 }));
    vi.stubGlobal("fetch", utxoFetch);
    await expect(bitcoinRpc(env, "getblockcount")).rejects.toThrow("bitcoin_rpc_utxo_not_enabled");

    const keyFetch = vi.fn().mockResolvedValue(new Response('{"error":"Invalid access key"}', { status: 401 }));
    vi.stubGlobal("fetch", keyFetch);
    await expect(bitcoinRpc(env, "getblockcount")).rejects.toThrow("bitcoin_rpc_invalid_api_key");
  });



  it("caps provider error reads at 4096 bytes and cancels the remaining stream", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(
          '{"error":"Monthly capacity limit exceeded."}' + "x".repeat(4096)
        ));
      },
      cancel() { cancelled = true; }
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(bitcoinRpc(env, "getblockcount")).rejects.toThrow("bitcoin_rpc_capacity_limit");
    expect(cancelled).toBe(true);
  });

  it("falls back to a safe HTTP diagnostic when reading the provider error body fails", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error("sensitive provider URL https://example.invalid/v2/private-key"));
      }
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    let message = "";
    try {
      await bitcoinRpc(env, "getblockcount");
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe("bitcoin_rpc_http_403");
    expect(message).not.toContain("example.invalid");
    expect(message).not.toContain("private-key");
  });

  it("rejects missing provider credentials", async () => {
    await expect(bitcoinRpc({ DB: {} as D1Database }, "getblockcount")).rejects.toThrow("bitcoin_rpc_secret_not_configured");
  });

  it("rejects malformed or mismatched JSON-RPC envelopes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 2, result: 100 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(bitcoinRpc(env, "getblockcount")).rejects.toThrow("bitcoin_rpc_invalid_envelope");
  });

  it("rejects successful HTTP responses without a JSON-RPC result", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(bitcoinRpc(env, "getblockcount")).rejects.toThrow("bitcoin_rpc_missing_result");
  });

  it("rejects oversized provider responses before parsing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", {
      status: 200,
      headers: { "content-length": String(16 * 1024 * 1024 + 1) }
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(bitcoinRpc(env, "getblock")).rejects.toThrow("bitcoin_rpc_response_too_large");
  });

  it("rejects a provider response from the wrong chain", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { chain: "test" } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(testBitcoinMainnetRpc(env)).rejects.toThrow("bitcoin_rpc_wrong_network");
  });

  it("checks Mainnet identity, tip hash and full block shape", async () => {
    const responses = [
      { jsonrpc: "2.0", id: 1, result: { chain: "main", blocks: 100, headers: 100, initialblockdownload: false } },
      { jsonrpc: "2.0", id: 1, result: hash },
      { jsonrpc: "2.0", id: 1, result: { height: 100, hash, tx: [{ txid: "abc", vout: [] }] } }
    ];
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(responses.shift()), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await testBitcoinMainnetRpc(env);
    expect(result.network).toBe("Bitcoin Mainnet");
    expect(result.connectivity).toBe("passed");
    expect(result.block_height).toBe(100);
    expect(result.transactions_in_tip_block).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("validates an address against the provider, not just a prefix", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { isvalid: true } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await validateBitcoinMainnetAddress(env, "bc1q" + "a".repeat(30))).toBe(true);
    expect(fetchMock.mock.calls[0][1].body).toContain('"method":"validateaddress"');
  });
});
