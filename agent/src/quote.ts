/**
 * Quote a Buy route from the public catalog and decide against Clerk's own
 * caps before any payment is created. If the price cannot be quoted, the
 * decision is a refusal: fail closed, never pay.
 */
import { CELO_TOKENS } from "./config.js";
import { decide, SpendBook, type Decision, type Policy } from "./policy.js";
import { POLICY, SESSION_EXPIRY } from "./setup.js";

export const USDT_DECIMALS = 6;

export function usdToUnits(usd: string): bigint {
  const cleaned = usd.trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) throw new Error(`not a USD amount: ${usd}`);
  const parts = cleaned.split(".");
  const whole = parts[0] ?? "0";
  const frac = parts[1] ?? "";
  return BigInt(whole) * 10n ** BigInt(USDT_DECIMALS) + BigInt((frac + "000000").slice(0, USDT_DECIMALS));
}

export type CatalogCapability = {
  url?: string;
  available?: boolean;
  price?: { usd?: string; atomic?: string };
  priceOptions?: { maxResults?: number; usd?: string; atomic?: string }[];
};

export type PriceQuote = {
  usd: string;
  units: bigint;
  source: "priceOption" | "flat";
  maxResults?: number;
};

export function findCapability(catalog: { capabilities?: CatalogCapability[] }, url: string): CatalogCapability | undefined {
  return catalog.capabilities?.find((c) => c.url === url);
}

export function quoteCapability(cap: CatalogCapability | undefined, body?: { maxResults?: number }): PriceQuote | null {
  if (!cap || cap.available === false) return null;
  const opts = cap.priceOptions ?? [];
  if (body?.maxResults != null) {
    const option = opts.find((o) => o.maxResults === body.maxResults);
    if (!option?.usd) return null;
    return {
      usd: option.usd,
      units: option.atomic ? BigInt(option.atomic) : usdToUnits(option.usd),
      source: "priceOption",
      maxResults: body.maxResults,
    };
  }
  if (cap.price?.usd) {
    return {
      usd: cap.price.usd,
      units: cap.price.atomic ? BigInt(cap.price.atomic) : usdToUnits(cap.price.usd),
      source: "flat",
    };
  }
  return null;
}

/** Clerk's live payment policy: 0.05 USD₮ per request, 0.50 USD₮ per day. */
export function clerkPayPolicy(vendor: { id: string; name: string; url: string }): Policy {
  return {
    token: CELO_TOKENS.USDT,
    dailyCap: POLICY.usdtDailyCap,
    expiresAt: SESSION_EXPIRY,
    revoked: false,
    vendors: [
      {
        id: vendor.id,
        name: vendor.name,
        kind: "x402",
        url: vendor.url,
        maxPerRequest: POLICY.usdtPerRequest,
      },
    ],
  };
}

/**
 * Decide whether Clerk may pay a quoted amount. `maxAmountUnits`, when set,
 * tightens the per request cap. A missing quote is a refusal.
 */
export function decideQuotedPay(args: {
  vendor: { id: string; name: string; url: string };
  quote: PriceQuote | null;
  token: `0x${string}`;
  now: number;
  maxAmountUnits?: bigint;
  book?: SpendBook;
}): Decision | { ok: false; reason: "unquoted" } {
  if (!args.quote) return { ok: false, reason: "unquoted" };
  const policy = clerkPayPolicy(args.vendor);
  const vendor = policy.vendors[0];
  if (!vendor) return { ok: false, reason: "unknown_vendor" };
  if (args.maxAmountUnits != null && args.maxAmountUnits < vendor.maxPerRequest) {
    policy.vendors[0] = { ...vendor, maxPerRequest: args.maxAmountUnits };
  }
  return decide(policy, args.book ?? new SpendBook(), {
    vendorId: args.vendor.id,
    amount: args.quote.units,
    token: args.token,
    now: args.now,
  });
}
