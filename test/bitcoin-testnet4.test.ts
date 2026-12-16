import { describe, expect, it } from "vitest";
import {
  bitcoinSats,
  isBitcoinTestnet4Address,
  parseBitcoinHeight
} from "../src/bitcoin-testnet4";

describe("Bitcoin Testnet4 input validation", () => {
  it("parses numeric and hexadecimal block heights safely", () => {
    expect(parseBitcoinHeight(123)).toBe(123);
    expect(parseBitcoinHeight("123")).toBe(123);
    expect(parseBitcoinHeight("0x7b")).toBe(123);
  });

  it("rejects malformed or unsafe block heights", () => {
    for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1.5", "abc", null]) {
      expect(() => parseBitcoinHeight(value)).toThrow("bitcoin_rpc_invalid_height");
    }
  });

  it("accepts Testnet4-style bech32 addresses without mixed case", () => {
    const lower = "tb1q" + "a".repeat(20);
    expect(isBitcoinTestnet4Address(lower)).toBe(true);
    expect(isBitcoinTestnet4Address(lower.toUpperCase())).toBe(true);
    expect(isBitcoinTestnet4Address("tb1q" + "a".repeat(8) + "B" + "a".repeat(12))).toBe(false);
  });

  it("rejects clearly invalid or mainnet-only address prefixes", () => {
    expect(isBitcoinTestnet4Address("")).toBe(false);
    expect(isBitcoinTestnet4Address("bc1q" + "a".repeat(20))).toBe(false);
    expect(isBitcoinTestnet4Address("not-a-bitcoin-address")).toBe(false);
  });

  it("converts BTC values to exact satoshis", () => {
    expect(bitcoinSats(0.00000001)).toBe("1");
    expect(bitcoinSats(0.5)).toBe("50000000");
    expect(bitcoinSats(1.25)).toBe("125000000");
  });

  it("rejects invalid BTC output values", () => {
    for (const value of [-0.1, Number.NaN, Number.POSITIVE_INFINITY, "1"] as unknown[]) {
      expect(() => bitcoinSats(value)).toThrow();
    }
  });
});
