import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ethereumRpc, isEthereumAddress, normalizeEthereumAddress, parseEthereumQuantity,
  testEthereumRpc, ETHEREUM_RPC_DEFAULT
} from "../src/ethereum-monitor";

const env = { DB: {} as D1Database };
const hash = "0x" + "a".repeat(64);
afterEach(() => vi.unstubAllGlobals());

describe("Ethereum monitor address and quantity validation", () => {
  it("accepts and canonicalizes valid EVM addresses", () => {
    const address = "0x52908400098527886E0F7030069857D2E4169EE7";
    expect(isEthereumAddress(address)).toBe(true);
    expect(normalizeEthereumAddress(address)).toBe(address.toLowerCase());
  });
  it("rejects malformed addresses", () => {
    for (const value of ["", "0x1234", "0x" + "g".repeat(40), "52908400098527886E0F7030069857D2E4169EE7"]) {
      expect(isEthereumAddress(value)).toBe(false);
    }
  });
  it("parses safe JSON-RPC quantities", () => {
    expect(parseEthereumQuantity("0x0")).toBe(0);
    expect(parseEthereumQuantity("0x7b")).toBe(123);
    expect(() => parseEthereumQuantity("123")).toThrow("ethereum_rpc_invalid_quantity");
    expect(() => parseEthereumQuantity("0x20000000000000")).toThrow("ethereum_rpc_quantity_out_of_range");
  });
});

describe("Ethereum JSON-RPC", () => {
  it("uses the documented free public RPC by default", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x1" }), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    await expect(ethereumRpc(env, "eth_chainId")).resolves.toBe("0x1");
    expect(mock.mock.calls[0][0]).toBe(ETHEREUM_RPC_DEFAULT + "/");
  });
  it("rejects missing or malformed JSON-RPC envelopes", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 2, result: "0x1" }), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    await expect(ethereumRpc(env, "eth_chainId")).rejects.toThrow("ethereum_rpc_invalid_envelope");
  });
  it("rejects provider error payloads", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -1 } }), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    await expect(ethereumRpc(env, "eth_chainId")).rejects.toThrow("ethereum_rpc_method_or_provider_error");
  });
  it("validates mainnet chain ID and tip block during connectivity test", async () => {
    const responses = [
      { jsonrpc: "2.0", id: 1, result: "0x1" },
      { jsonrpc: "2.0", id: 1, result: "0x64" },
      { jsonrpc: "2.0", id: 1, result: { number: "0x64", hash } }
    ];
    const mock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(responses.shift()), { status: 200 }));
    vi.stubGlobal("fetch", mock);
    const result = await testEthereumRpc(env);
    expect(result.network).toBe("Ethereum Mainnet");
    expect(result.block_height).toBe(100);
    expect(mock).toHaveBeenCalledTimes(3);
  });
  it("refuses a non-HTTPS RPC endpoint", async () => {
    await expect(ethereumRpc({ ...env, ETHEREUM_RPC_URL: "http://example.invalid" }, "eth_chainId"))
      .rejects.toThrow("ethereum_rpc_https_required");
  });
});
