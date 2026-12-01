import { describe, expect, it } from "vitest";
import { carriesTag } from "../src/altana.js";
import { ledgerAddress, ledgerDeployCalls, sessionPermissions, tagged, TAG_CARRIER } from "../src/setup.js";
import { WALLETS } from "../src/config.js";

describe("mainnet setup helpers", () => {
  it("predicts the ClerkLedger address that is live on Celo", () => {
    expect(ledgerAddress()).toBe("0xe77648F2C7D3D3fc998a0A2520474AE6D77D26DC");
  });

  it("tags the last call of a batch", () => {
    const out = tagged(ledgerDeployCalls());
    expect(carriesTag(out[out.length - 1]!.data!)).toBe(true);
  });

  it("tags an intent with no calls by adding a value free carrier call", () => {
    const out = tagged([]);
    expect(out).toHaveLength(1);
    expect(out[0]!.to).toBe(TAG_CARRIER);
    expect(out[0]!.value).toBe(0n);
    expect(carriesTag(out[0]!.data!)).toBe(true);
  });

  it("scopes the session to record and transfer, with a USDT cap", () => {
    const p = sessionPermissions(ledgerAddress());
    expect(p.calls.map((c) => c.signature)).toEqual([
      "record(bytes32,bytes32,address,uint256,bytes32,bytes32)",
      "transfer(address,uint256)",
    ]);
    expect(p.spend[0]!.limit).toBe(500_000n);
    expect(WALLETS.agentWallet).toMatch(/^0x/);
  });
});
