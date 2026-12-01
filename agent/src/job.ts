import { keccak256, stringToHex, type Hex } from "viem";
import type { Vendor } from "./policy.js";

/**
 * One ops run for my projects. Clerk signs in to a vendor dashboard through
 * Agent Vault to read plan and usage, pays per request over x402 for the data
 * the check needs, writes a report, and records the receipt in ClerkLedger.
 */
export interface OpsRun {
  id: string;
  startedAt: number;
  steps: OpsStep[];
}

export type OpsStep =
  | { kind: "signin"; vendor: Vendor; status: "pending" | "done" | "refused"; note?: string }
  | { kind: "x402"; vendor: Vendor; amount: bigint; status: "pending" | "paid" | "refused"; txHash?: Hex; note?: string }
  | { kind: "record"; jobId: Hex; status: "pending" | "recorded" | "refused"; txHash?: Hex };

export function jobId(runId: string, step: number): Hex {
  return keccak256(stringToHex(`clerk:${runId}:${step}`));
}

export function vendorId(name: string): Hex {
  return keccak256(stringToHex(`vendor:${name}`));
}
