/**
 * The policy Clerk checks before every payment. It mirrors the Altana session
 * key (cap, allowlist, expiry) so the agent refuses on its own first, and the
 * chain refuses anything that slips past.
 */
export interface Vendor {
  id: string;
  name: string;
  kind: "signin" | "x402";
  url: string;
  /** Largest single payment, in token base units. */
  maxPerRequest: bigint;
}

export interface Policy {
  token: `0x${string}`;
  dailyCap: bigint;
  expiresAt: number;
  vendors: Vendor[];
  revoked: boolean;
}

export interface PaymentRequest {
  vendorId: string;
  amount: bigint;
  token: `0x${string}`;
  now: number;
}

export type Decision =
  | { ok: true; remainingAfter: bigint }
  | {
      ok: false;
      reason: "revoked" | "expired" | "unknown_vendor" | "wrong_token" | "zero_amount" | "over_request_cap" | "over_daily_cap";
    };

export const DAY = 86_400;

export function dayOf(ts: number): number {
  return Math.floor(ts / DAY);
}

export class SpendBook {
  private spent = new Map<number, bigint>();

  spentOn(day: number): bigint {
    return this.spent.get(day) ?? 0n;
  }

  add(day: number, amount: bigint) {
    this.spent.set(day, this.spentOn(day) + amount);
  }
}

export function decide(policy: Policy, book: SpendBook, req: PaymentRequest): Decision {
  if (policy.revoked) return { ok: false, reason: "revoked" };
  if (req.now >= policy.expiresAt) return { ok: false, reason: "expired" };
  const vendor = policy.vendors.find((v) => v.id === req.vendorId);
  if (!vendor) return { ok: false, reason: "unknown_vendor" };
  if (req.token.toLowerCase() !== policy.token.toLowerCase()) return { ok: false, reason: "wrong_token" };
  if (req.amount <= 0n) return { ok: false, reason: "zero_amount" };
  if (req.amount > vendor.maxPerRequest) return { ok: false, reason: "over_request_cap" };
  const spent = book.spentOn(dayOf(req.now));
  if (spent + req.amount > policy.dailyCap) return { ok: false, reason: "over_daily_cap" };
  return { ok: true, remainingAfter: policy.dailyCap - spent - req.amount };
}

/** Decide and, when allowed, book the spend in one step. */
export function authorize(policy: Policy, book: SpendBook, req: PaymentRequest): Decision {
  const d = decide(policy, book, req);
  if (d.ok) book.add(dayOf(req.now), req.amount);
  return d;
}
