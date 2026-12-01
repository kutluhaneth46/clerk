import { CELO, CELO_SEPOLIA, createClient, parseAttribution } from "@altananetwork/sdk";
import { verifyTx } from "@celo/attribution-tags";
import type { Hex, PublicClient } from "viem";
import { AGENT_CARD_URL, ATTRIBUTION_TAG } from "./config.js";
import { BroadcastRefused, mainnetAllowed } from "./guard.js";

export const AGENT_PROFILE = {
  name: "Clerk",
  description:
    "My ops agent. It signs in to my vendor sites through Agent Vault without seeing the password, pays per request over x402 and acts from my Altana wallet under a session key I can cap and revoke.",
  image: "https://clerk.kutluhaneth.com/logo.png",
  endpoint: "https://clerk.kutluhaneth.com",
} as const;

export interface AltanaOptions {
  network: "celo" | "celoSepolia";
  /** Off by default so no identity transaction can go out before I decide to register. */
  registerIdentity?: boolean;
  /** Quotes only. Skips the mainnet lock, the caller promises not to send. */
  quoteOnly?: boolean;
}

/**
 * Altana client for Clerk. appCode puts my Loops tag next to Altana's own code
 * on every call the wallet or the session key sends through the relay.
 */
export function createClerkAltanaClient(opts: AltanaOptions) {
  if (opts.network === "celo" && !opts.quoteOnly && !mainnetAllowed()) {
    throw new BroadcastRefused("Celo mainnet is locked for this run, set CLERK_MAINNET=1 to unlock");
  }
  return createClient({
    chains: [opts.network === "celo" ? CELO : CELO_SEPOLIA],
    appCode: [ATTRIBUTION_TAG],
    agentIdentity: opts.registerIdentity ? { ...AGENT_PROFILE, endpoint: AGENT_PROFILE.endpoint } : false,
  });
}

export function agentCardUrl() {
  return AGENT_CARD_URL;
}

/** Offline check of a call's data or a transaction input. */
export function carriesTag(input: Hex): boolean {
  try {
    return parseAttribution(input)?.codes.includes(ATTRIBUTION_TAG) ?? false;
  } catch {
    return false;
  }
}

/**
 * Checked after every relayed transaction. If the first one is not credited
 * to my tag, the run stops before anything else is sent.
 */
export async function confirmTagged(client: PublicClient, hash: Hex): Promise<void> {
  const result = await verifyTx({ client, hash });
  if (!result?.codes.includes(ATTRIBUTION_TAG)) {
    throw new BroadcastRefused(`transaction ${hash} is not credited to ${ATTRIBUTION_TAG}, stopping`);
  }
}
