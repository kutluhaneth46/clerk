import type { Address, Hex } from "viem";

/** Attribution tag Loops issued to my entry. Every Celo mainnet transaction must carry it. */
export const ATTRIBUTION_TAG = "celo_bdf6714bcd7b" as const;

/** ERC-8021 data suffix for ATTRIBUTION_TAG, as produced by @celo/attribution-tags. */
export const ATTRIBUTION_SUFFIX: Hex =
  "0x63656c6f5f626466363731346263643762110080218021802180218021802180218021";

export const CELO_CHAIN_ID = 42220 as const;
export const CELO_SEPOLIA_CHAIN_ID = 11142220 as const;

export const RPC = {
  celo: process.env.CELO_RPC_URL ?? "https://forno.celo.org",
  celoSepolia: process.env.CELO_SEPOLIA_RPC_URL ?? "https://forno.celo-sepolia.celo-testnet.org",
} as const;

/**
 * Public addresses only. Keys live outside the repo and are never logged.
 * agentWallet: my Altana smart agentic wallet (EIP-7702, same address as its admin key).
 *              This is the one agent wallet for the whole event.
 * sessionKey:  the scoped key the agent signs with. It holds no funds.
 */
export const WALLETS = {
  agentWallet: "0x3F6463b5A95b19A8ACE3364809a050B46a6d7600" as Address,
  sessionKey: "0x3b1ff7666173A39e9681CAfadEa30d3f4A1E6F21" as Address,
} as const;

export const CELO_TOKENS = {
  USDT: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address,
} as const;

export const ERC8004 = {
  identityRegistry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as Address,
  reputationRegistry: "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63" as Address,
} as const;

export const ALTANA = {
  keyStore: "0x83b30935f36d6ccf9B1ec3b5E47F2866b97cd27c" as Address,
  keyStoreController: "0x47bA5fc2A5b0CcB24BA3fAC9D4B59400eE9fd1D6" as Address,
  relay: "https://relay.altana.network",
} as const;

export const X402_FACILITATOR = "https://x402.celo.org" as const;

/** Where the agent's registration file is served once the site is live. */
export const AGENT_CARD_URL = "https://clerk.kutluhaneth.com/agent.json" as const;

/** Paths of the local key files. Read at runtime, never committed, never printed. */
export const KEY_FILES = {
  admin: process.env.CLERK_ADMIN_KEY_FILE ?? "/workspace/celo-secrets/owner.key",
  session: process.env.CLERK_SESSION_KEY_FILE ?? "/workspace/celo-secrets/agent.key",
} as const;
