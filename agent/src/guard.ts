import { parseTransaction, type Hex, type Transport } from "viem";
import { ATTRIBUTION_SUFFIX, CELO_CHAIN_ID } from "./config.js";

export class BroadcastRefused extends Error {
  constructor(reason: string) {
    super(`Clerk refused to broadcast: ${reason}`);
    this.name = "BroadcastRefused";
  }
}

/** Mainnet sends stay off unless I switch them on for a run with CLERK_MAINNET=1. */
export function mainnetAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.CLERK_MAINNET === "1";
}

export function hasAttribution(data: Hex | undefined | null): boolean {
  if (!data) return false;
  return data.toLowerCase().endsWith(ATTRIBUTION_SUFFIX.slice(2).toLowerCase());
}

export interface GuardOptions {
  allowMainnet?: boolean;
}

/**
 * Wraps any viem transport. Every raw or node signed transaction is checked
 * before it leaves the process: it must end with my attribution suffix, and
 * Celo mainnet is refused unless mainnet is allowed for this run. A forgotten
 * tag fails loudly here instead of sending an uncounted transaction.
 */
export function guardedTransport(inner: Transport, opts: GuardOptions = {}): Transport {
  return (params) => {
    const t = inner(params);
    const allowMainnet = opts.allowMainnet ?? mainnetAllowed();
    const request: typeof t.request = async (args, options) => {
      const { method, params: p } = args as { method: string; params?: unknown[] };
      if (method === "eth_sendRawTransaction") {
        const raw = (p?.[0] ?? "0x") as Hex;
        const tx = parseTransaction(raw);
        check(tx.chainId, tx.data, allowMainnet);
      } else if (method === "eth_sendTransaction") {
        const tx = (p?.[0] ?? {}) as { chainId?: Hex | number; data?: Hex; input?: Hex };
        const chainId = tx.chainId === undefined ? undefined : Number(tx.chainId);
        check(chainId, tx.data ?? tx.input, allowMainnet);
      }
      return t.request(args, options);
    };
    return { ...t, request };
  };
}

function check(chainId: number | undefined, data: Hex | undefined, allowMainnet: boolean) {
  if (chainId === undefined) throw new BroadcastRefused("transaction has no chain id");
  if (chainId === CELO_CHAIN_ID && !allowMainnet) {
    throw new BroadcastRefused("Celo mainnet is locked for this run, set CLERK_MAINNET=1 to unlock");
  }
  if (!hasAttribution(data)) throw new BroadcastRefused("transaction does not carry my attribution tag");
}
