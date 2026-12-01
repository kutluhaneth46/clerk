import { toDataSuffix } from "@celo/attribution-tags";
import { custom, parseTransaction, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { ATTRIBUTION_SUFFIX, ATTRIBUTION_TAG, CELO_CHAIN_ID, CELO_SEPOLIA_CHAIN_ID } from "../src/config.js";
import { BroadcastRefused, guardedTransport, hasAttribution, mainnetAllowed } from "../src/guard.js";
import { createWalletClient } from "viem";
import { withAttribution } from "@celo/attribution-tags";
import { celo, celoSepolia } from "viem/chains";

/** A fake node: answers the reads viem needs and records every raw transaction. */
function fakeNode(chainId: number) {
  const sent: Hex[] = [];
  const transport = custom({
    async request({ method, params }: { method: string; params?: unknown[] }) {
      switch (method) {
        case "eth_chainId":
          return `0x${chainId.toString(16)}`;
        case "eth_getTransactionCount":
          return "0x0";
        case "eth_estimateGas":
          return "0x5208";
        case "eth_gasPrice":
        case "eth_maxPriorityFeePerGas":
          return "0x3b9aca00";
        case "eth_getBlockByNumber":
          return { baseFeePerGas: "0x3b9aca00", number: "0x1", timestamp: "0x1" };
        case "eth_sendRawTransaction":
          sent.push((params as Hex[])[0]!);
          return `0x${"ab".repeat(32)}`;
        default:
          throw new Error(`unexpected ${method}`);
      }
    },
  });
  return { transport, sent };
}

const account = privateKeyToAccount(generatePrivateKey());
const to = "0x000000000000000000000000000000000000dEaD" as const;

describe("attribution suffix", () => {
  it("matches the SDK output for my tag", () => {
    expect(toDataSuffix(ATTRIBUTION_TAG)).toBe(ATTRIBUTION_SUFFIX);
  });

  it("detects the tag only at the end of calldata", () => {
    expect(hasAttribution(ATTRIBUTION_SUFFIX)).toBe(true);
    expect(hasAttribution(`0xa9059cbb${ATTRIBUTION_SUFFIX.slice(2)}`)).toBe(true);
    expect(hasAttribution(`${ATTRIBUTION_SUFFIX}00`)).toBe(false);
    expect(hasAttribution("0x")).toBe(false);
    expect(hasAttribution(undefined)).toBe(false);
  });
});

describe("guarded wallet client", () => {
  it("tags a plain transfer and lets it through on Celo Sepolia", async () => {
    const node = fakeNode(CELO_SEPOLIA_CHAIN_ID);
    const wallet = createWalletClient({ account, chain: celoSepolia, transport: guardedTransport(node.transport) }).extend(
      withAttribution(ATTRIBUTION_TAG),
    );
    await wallet.sendTransaction({ to, value: 1n });
    expect(node.sent).toHaveLength(1);
    const tx = parseTransaction(node.sent[0]!);
    expect(tx.data?.toLowerCase().endsWith(ATTRIBUTION_SUFFIX.slice(2))).toBe(true);
  });

  it("tags contract calldata too", async () => {
    const node = fakeNode(CELO_SEPOLIA_CHAIN_ID);
    const wallet = createWalletClient({ account, chain: celoSepolia, transport: guardedTransport(node.transport) }).extend(
      withAttribution(ATTRIBUTION_TAG),
    );
    await wallet.sendTransaction({ to, data: "0xa9059cbb" });
    const tx = parseTransaction(node.sent[0]!);
    expect(tx.data?.startsWith("0xa9059cbb")).toBe(true);
    expect(hasAttribution(tx.data)).toBe(true);
  });

  it("refuses an untagged transaction before it reaches the node", async () => {
    const node = fakeNode(CELO_SEPOLIA_CHAIN_ID);
    const wallet = createWalletClient({ account, chain: celoSepolia, transport: guardedTransport(node.transport) });
    await expect(wallet.sendTransaction({ to, value: 1n })).rejects.toThrow(/attribution tag/);
    expect(node.sent).toHaveLength(0);
  });

  it("refuses Celo mainnet while it is locked, even when tagged", async () => {
    const node = fakeNode(CELO_CHAIN_ID);
    const wallet = createWalletClient({
      account,
      chain: celo,
      transport: guardedTransport(node.transport, { allowMainnet: false }),
    }).extend(withAttribution(ATTRIBUTION_TAG));
    await expect(wallet.sendTransaction({ to, value: 1n })).rejects.toThrow(/mainnet is locked/);
    expect(node.sent).toHaveLength(0);
  });

  it("lets a tagged mainnet transaction through only when unlocked", async () => {
    const node = fakeNode(CELO_CHAIN_ID);
    const wallet = createWalletClient({
      account,
      chain: celo,
      transport: guardedTransport(node.transport, { allowMainnet: true }),
    }).extend(withAttribution(ATTRIBUTION_TAG));
    await wallet.sendTransaction({ to, value: 1n });
    expect(node.sent).toHaveLength(1);
  });

  it("refuses a node signed transaction with no tag or no chain id", async () => {
    const node = fakeNode(CELO_SEPOLIA_CHAIN_ID);
    const t = guardedTransport(node.transport)({ chain: celoSepolia });
    await expect(t.request({ method: "eth_sendTransaction", params: [{ to, chainId: "0xaa044c" }] })).rejects.toBeInstanceOf(
      BroadcastRefused,
    );
    await expect(t.request({ method: "eth_sendTransaction", params: [{ to, data: ATTRIBUTION_SUFFIX }] })).rejects.toThrow(
      /chain id/,
    );
  });

  it("keeps mainnet locked unless CLERK_MAINNET is exactly 1", () => {
    expect(mainnetAllowed({})).toBe(false);
    expect(mainnetAllowed({ CLERK_MAINNET: "true" })).toBe(false);
    expect(mainnetAllowed({ CLERK_MAINNET: "1" })).toBe(true);
  });
});
