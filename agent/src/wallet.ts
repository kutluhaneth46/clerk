import { withAttribution } from "@celo/attribution-tags";
import { createPublicClient, createWalletClient, http, type Account, type Chain } from "viem";
import { celo, celoSepolia } from "viem/chains";
import { ATTRIBUTION_TAG, RPC } from "./config.js";
import { guardedTransport, type GuardOptions } from "./guard.js";

export function chainFor(network: "celo" | "celoSepolia"): Chain {
  return network === "celo" ? celo : celoSepolia;
}

/**
 * The only way the agent builds a viem wallet client. withAttribution appends
 * my tag to every sendTransaction and writeContract, and the guarded transport
 * refuses anything that still reaches the network without it.
 */
export function createClerkWalletClient(
  account: Account,
  network: "celo" | "celoSepolia",
  opts: GuardOptions & { rpcUrl?: string } = {},
) {
  const chain = chainFor(network);
  const url = opts.rpcUrl ?? (network === "celo" ? RPC.celo : RPC.celoSepolia);
  return createWalletClient({ account, chain, transport: guardedTransport(http(url), opts) }).extend(
    withAttribution(ATTRIBUTION_TAG),
  );
}

export function createClerkPublicClient(network: "celo" | "celoSepolia", rpcUrl?: string) {
  const chain = chainFor(network);
  return createPublicClient({ chain, transport: http(rpcUrl ?? (network === "celo" ? RPC.celo : RPC.celoSepolia)) });
}
