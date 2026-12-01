import { attributionTag } from "@altananetwork/sdk";
import { describe, expect, it } from "vitest";
import { carriesTag, createClerkAltanaClient } from "../src/altana.js";
import { ATTRIBUTION_TAG } from "../src/config.js";

describe("Altana client", () => {
  it("refuses to build a mainnet client while mainnet is locked", () => {
    const prev = process.env.CLERK_MAINNET;
    delete process.env.CLERK_MAINNET;
    expect(() => createClerkAltanaClient({ network: "celo" })).toThrow(/mainnet is locked/);
    if (prev !== undefined) process.env.CLERK_MAINNET = prev;
  });

  it("builds a Celo Sepolia client without touching the network", () => {
    expect(() => createClerkAltanaClient({ network: "celoSepolia" })).not.toThrow();
  });

  it("recognises calldata carrying my tag next to the altana code", () => {
    const tag = attributionTag(["altana", ATTRIBUTION_TAG]);
    expect(carriesTag(`0xa9059cbb${tag.slice(2)}`)).toBe(true);
    expect(carriesTag(attributionTag(["altana"]))).toBe(false);
    expect(carriesTag("0x")).toBe(false);
  });
});
