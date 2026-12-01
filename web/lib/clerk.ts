export const CLERK = {
  tag: "celo_bdf6714bcd7b",
  agentWallet: "0x3F6463b5A95b19A8ACE3364809a050B46a6d7600",
  agentVaultWallet: "0xfbd76edf2e43c20626c299d340f37aab80882473",
  sessionKey: "0x3b1ff7666173A39e9681CAfadEa30d3f4A1E6F21",
  identityRegistry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  usdt: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  erc8004AgentId: "10204" as string | null,
  ledger: "0xe77648F2C7D3D3fc998a0A2520474AE6D77D26DC",
  sessionUntil: "Revoked on 1 Dec 2026 22:47 UTC",
  repo: "https://github.com/kutluhaneth46/clerk",
  policy: {
    dailyCap: "0.50 USD₮ per day",
    perRequest: "0.05 USD₮ per request",
    expiry: "7 days from grant",
    fees: "up to 4 CELO per day",
    allowlist: ["USD₮ on Celo", "ClerkLedger"],
  },
} as const;

export const setupTxs = [
  { label: "Registered my ERC-8004 identity as agent #10204", hash: "0x3976ba92affc1913c7e5d833214bd7704e9da3189f17f7500204cc299d9a38a4" },
  { label: "Deployed ClerkLedger and set its USD₮ daily limit", hash: "0xa53cdb23022476caefa8b8a976a6b60a8a6e10625484f80b740e17c5e5e30fb8" },
  { label: "Granted the session key its cap, allowlist and expiry", hash: "0x62fa3a60bf8dee6d397034e56e7727f77448317d2dcf0bacae44cab9b66fd4f0" },
  { label: "Registered the session key in Altana KeyStore", hash: "0x89f6fdd1b59415c6451c27ff2cacd526395968dc9c73cdf47ae7895a2721418a" },
  { label: "Paid 0.01 USD₮ for the Chainstack Celo RPC over x402", hash: "0x7559874ed14b17a26cc650eb7def39ef5481468bd7548cbb5302e1bc07f2aab6" },
  { label: "Approved a 0.50 USD₮ cap for Permit2 and set its checker", hash: "0x2bda607eb98f9a9bc1436fddc99a955526e6dc48cc49b3271cd58968baf3a080" },
  { label: "Revoked the session key on the account and in KeyStore", hash: "0xf57fc9f0e9056ef6f4975b4cac60e88f196e13d836865c3c9d34aa33e4ef2f94" },
  { label: "Finding: Agent Vault settled 0.103 USD₮ after seller approval, above its 0.10 card cap", hash: "0x9cb04c499d7776ca4e115533a1a5f58496b45c2a79e1c7d07417bb2fad360e07" },
] as const;

export const refusals = [
  {
    label: "Clerk refused a 0.103 USD₮ YouTube transcript quote against its 0.05 per request cap",
    reason: "over_request_cap",
    at: "1 Dec 2026 22:58 UTC",
    spend: "0",
    payRequestSent: false,
  },
] as const;

export const evidence = [
  {
    tone: "blue",
    status: "Signed in",
    title: "huggingface.co sign in",
    body: "Agent Vault typed the login with placeholder tokens. Clerk never saw the password.",
  },
  {
    tone: "mint",
    status: "Paid 0.01 USD₮",
    title: "Chainstack Celo RPC",
    body: "x402 payment from the Agent Vault wallet through Celo's native facilitator.",
    hash: "0x7559874ed14b17a26cc650eb7def39ef5481468bd7548cbb5302e1bc07f2aab6",
  },
  {
    tone: "red",
    status: "Refused, spend 0",
    title: "Clerk 0.05 per request cap",
    body: "The same 0.103 USD₮ YouTube transcript quote was refused locally before any pay request was created.",
  },
  {
    tone: "sun",
    status: "Finding, 0.103 paid",
    title: "Agent Vault card cap",
    body: "After seller approval, Agent Vault settled 0.103 USD₮ even though the card cap is 0.10. That is why Clerk enforces its own cap first.",
    hash: "0x9cb04c499d7776ca4e115533a1a5f58496b45c2a79e1c7d07417bb2fad360e07",
  },
  {
    tone: "blue",
    status: "Agent 10204",
    title: "ERC-8004 identity",
    body: "Registered from my Altana agent wallet. The agent URI is clerk.kutluhaneth.com/agent.json.",
    hash: "0x3976ba92affc1913c7e5d833214bd7704e9da3189f17f7500204cc299d9a38a4",
  },
  {
    tone: "mint",
    status: "Live",
    title: "ClerkLedger",
    body: "Receipt book on Celo with its own 0.50 USD₮ daily limit.",
    hash: "0xa53cdb23022476caefa8b8a976a6b60a8a6e10625484f80b740e17c5e5e30fb8",
  },
  {
    tone: "sun",
    status: "Capped at 0.50 USD₮",
    title: "Permit2 approval",
    body: "I approved a 0.50 USD₮ cap for Permit2 and set it as the session key's signature checker.",
    hash: "0x2bda607eb98f9a9bc1436fddc99a955526e6dc48cc49b3271cd58968baf3a080",
  },
  {
    tone: "red",
    status: "Revoked",
    title: "Session revoke",
    body: "One tagged transaction revoked the session key on the account and in Altana KeyStore.",
    hash: "0xf57fc9f0e9056ef6f4975b4cac60e88f196e13d836865c3c9d34aa33e4ef2f94",
  },
] as const;

export const celoscanTx = (h: string) => `https://celoscan.io/tx/${h}`;
export const celoscan = (a: string) => `https://celoscan.io/address/${a}`;
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
