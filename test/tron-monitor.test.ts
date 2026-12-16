import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isTronAddress, parseTronHeight, testTronRpc, tronAddressHex, tronRpc, TRON_API_DEFAULT, TRON_USDT_DEFAULT
} from "../src/tron-monitor";

const env = { DB: {} as D1Database, TRON_API_KEY: "test-key" };
const hash = "a".repeat(64);
afterEach(() => vi.unstubAllGlobals());

describe("TRON monitor address and height validation", () => {
  it("recognizes the mainnet USDT contract and decodes its payload", async () => {
    expect(await isTronAddress(TRON_USDT_DEFAULT)).toBe(true);
    expect(tronAddressHex(TRON_USDT_DEFAULT)).toMatch(/^[0-9a-f]{40}$/);
  });
  it("rejects malformed and checksum-invalid TRON addresses", async () => {
    expect(await isTronAddress("")).toBe(false);
    expect(await isTronAddress("T" + "0".repeat(33))).toBe(false);
    expect(tronAddressHex("T" + "1".repeat(33))).toBeNull();
    const alteredChecksum = TRON_USDT_DEFAULT.slice(0, -1) + (TRON_USDT_DEFAULT.endsWith("1") ? "2" : "1");
    expect(await isTronAddress(alteredChecksum)).toBe(false);
  });
  it("parses non-negative safe block heights", () => {
    expect(parseTronHeight(100)).toBe(100);
    expect(parseTronHeight("100")).toBe(100);
    expect(() => parseTronHeight(-1)).toThrow("tron_rpc_invalid_height");
    expect(() => parseTronHeight("1.5")).toThrow("tron_rpc_invalid_height");
  });
});

describe("TRON SolidityNode RPC", () => {
  it("requires an API key when using the hosted TronGrid endpoint", async () => {
    await expect(tronRpc({ DB: {} as D1Database }, "walletsolidity/getnowblock"))
      .rejects.toThrow("tron_api_key_required");
  });
  it("uses the documented SolidityNode endpoint and API key header", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ blockID: hash }), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    await expect(tronRpc(env, "walletsolidity/getnowblock")).resolves.toEqual({ blockID: hash });
    expect(mock.mock.calls[0][0]).toBe(TRON_API_DEFAULT + "/walletsolidity/getnowblock");
    expect(mock.mock.calls[0][1].headers["TRON-PRO-API-KEY"]).toBe("test-key");
  });
  it("checks a solidified tip and corresponding block", async () => {
    const block = { blockID: hash, block_header: { raw_data: { number: 100, parentHash: "b".repeat(64) } }, transactions: [] };
    const mock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(block), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(block), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    const result = await testTronRpc(env);
    expect(result.network).toBe("TRON Mainnet");
    expect(result.block_height).toBe(100);
    expect(result.confirmation_source).toBe("TRON SolidityNode");
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("accepts a custom HTTPS node without a TronGrid API key", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ blockID: hash }), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    await expect(tronRpc({ DB: {} as D1Database, TRON_SOLIDITY_API_URL: "https://node.example" }, "walletsolidity/getnowblock"))
      .resolves.toEqual({ blockID: hash });
  });
});
