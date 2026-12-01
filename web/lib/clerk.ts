export const CLERK = {
  tag: "celo_bdf6714bcd7b",
  agentWallet: "0x3F6463b5A95b19A8ACE3364809a050B46a6d7600",
  sessionKey: "0x3b1ff7666173A39e9681CAfadEa30d3f4A1E6F21",
  identityRegistry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  usdt: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e",
  erc8004AgentId: null as string | null,
  repo: "https://github.com/kutluhaneth46/clerk",
  policy: {
    dailyCap: "0.50 USD₮ per day",
    perRequest: "0.05 USD₮ per request",
    expiry: "7 days from grant",
    allowlist: ["USD₮ on Celo", "ClerkLedger"],
  },
} as const;

export const celoscan = (a: string) => `https://celoscan.io/address/${a}`;
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
