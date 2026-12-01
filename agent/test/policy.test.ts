import { describe, expect, it } from "vitest";
import { authorize, DAY, decide, SpendBook, type Policy } from "../src/policy.js";

const USDT = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as const;
const now = 1_796_000_000;
const policy = (over: Partial<Policy> = {}): Policy => ({
  token: USDT,
  dailyCap: 50_000n,
  expiresAt: now + DAY,
  revoked: false,
  vendors: [{ id: "rpc", name: "Celo RPC on buy", kind: "x402", url: "https://usebuy.ai", maxPerRequest: 10_000n }],
  ...over,
});
const req = (amount: bigint, o: Partial<{ vendorId: string; now: number; token: `0x${string}` }> = {}) => ({
  vendorId: "rpc",
  token: USDT,
  now,
  amount,
  ...o,
});

describe("policy", () => {
  it("allows a payment inside every limit", () => {
    expect(decide(policy(), new SpendBook(), req(10_000n))).toEqual({ ok: true, remainingAfter: 40_000n });
  });

  it("refuses for each reason in order", () => {
    const b = new SpendBook();
    expect(decide(policy({ revoked: true }), b, req(1n))).toEqual({ ok: false, reason: "revoked" });
    expect(decide(policy(), b, req(1n, { now: now + DAY }))).toEqual({ ok: false, reason: "expired" });
    expect(decide(policy(), b, req(1n, { vendorId: "x" }))).toEqual({ ok: false, reason: "unknown_vendor" });
    expect(decide(policy(), b, req(1n, { token: "0x0000000000000000000000000000000000000001" }))).toEqual({
      ok: false,
      reason: "wrong_token",
    });
    expect(decide(policy(), b, req(0n))).toEqual({ ok: false, reason: "zero_amount" });
    expect(decide(policy(), b, req(10_001n))).toEqual({ ok: false, reason: "over_request_cap" });
  });

  it("books spend and stops at the daily cap, then resets next day", () => {
    const b = new SpendBook();
    for (let i = 0; i < 5; i++) expect(authorize(policy(), b, req(10_000n)).ok).toBe(true);
    expect(authorize(policy(), b, req(1n))).toEqual({ ok: false, reason: "over_daily_cap" });
    expect(b.spentOn(Math.floor(now / DAY))).toBe(50_000n);
    expect(authorize(policy({ expiresAt: now + 3 * DAY }), b, req(10_000n, { now: now + DAY })).ok).toBe(true);
  });

  it("accepts a token address in any case", () => {
    expect(decide(policy(), new SpendBook(), req(1n, { token: USDT.toLowerCase() as `0x${string}` })).ok).toBe(true);
  });
});

describe("Clerk per request cap on a Buy quote", () => {
  it("refuses a 0.103 USD₮ quote against the 0.05 per request cap", () => {
    const p = policy({
      dailyCap: 500_000n,
      vendors: [{ id: "rpc", name: "YouTube transcript", kind: "x402", url: "https://gateway.usebuy.ai", maxPerRequest: 50_000n }],
    });
    expect(decide(p, new SpendBook(), req(103_000n))).toEqual({ ok: false, reason: "over_request_cap" });
  });

  it("allows a 0.01 USD₮ quote inside the 0.05 cap", () => {
    const p = policy({
      dailyCap: 500_000n,
      vendors: [{ id: "rpc", name: "Celo RPC", kind: "x402", url: "https://gateway.usebuy.ai", maxPerRequest: 50_000n }],
    });
    expect(decide(p, new SpendBook(), req(10_000n))).toEqual({ ok: true, remainingAfter: 490_000n });
  });
});
