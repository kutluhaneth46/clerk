import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tagCalls, attributionTag, attributionCodes, NATIVE_TOKEN, buildApproveTokenForPermit2Call, buildSetCheckerApprovalCall, PERMIT2_ADDRESS } from "@altananetwork/sdk";
import {
  concat,
  encodeAbiParameters,
  encodeFunctionData,
  getContractAddress,
  keccak256,
  parseEther,
  stringToHex,
  type Address,
  type Hex,
} from "viem";
import { ATTRIBUTION_TAG, CELO_TOKENS, WALLETS } from "./config.js";
import { carriesTag } from "./altana.js";
import { BroadcastRefused } from "./guard.js";

/** Deterministic deployer, present on Celo mainnet. */
export const CREATE2_FACTORY: Address = "0x4e59b44847b379578588920cA78FbF26c0B4956C";
export const LEDGER_SALT: Hex = keccak256(stringToHex("clerk-ledger-v1"));

/** Policy I grant the session key. Matches the table on the site. */
export const POLICY = {
  usdtDailyCap: 500_000n, // 0.50 USDT, 6 decimals
  usdtPerRequest: 50_000n, // 0.05 USDT, enforced by Clerk before it signs
  feeDailyCap: parseEther("4"), // CELO the session may spend on relay fees per day, about 0.25 USD
  expiryDays: 7,
} as const;

export const RECORD_SIGNATURE = "record(bytes32,bytes32,address,uint256,bytes32,bytes32)";
export const TRANSFER_SIGNATURE = "transfer(address,uint256)";

const ledgerAbi = [
  { type: "function", name: "setDailyLimit", stateMutability: "nonpayable", inputs: [{ name: "token", type: "address" }, { name: "limit", type: "uint256" }], outputs: [] },
] as const;

export function ledgerInitCode(owner: Address = WALLETS.agentWallet, writer: Address = WALLETS.agentWallet): Hex {
  const here = dirname(fileURLToPath(import.meta.url));
  const artifact = JSON.parse(readFileSync(join(here, "../../contracts/out/ClerkLedger.sol/ClerkLedger.json"), "utf8"));
  const args = encodeAbiParameters([{ type: "address" }, { type: "address" }], [owner, writer]);
  return concat([artifact.bytecode.object as Hex, args]);
}

export function ledgerAddress(): Address {
  return getContractAddress({ opcode: "CREATE2", from: CREATE2_FACTORY, salt: LEDGER_SALT, bytecode: ledgerInitCode() });
}

/** One transaction: deploy ClerkLedger through the deterministic deployer, then set the USDT daily limit. */
export function ledgerDeployCalls() {
  return [
    { to: CREATE2_FACTORY, data: concat([LEDGER_SALT, ledgerInitCode()]) },
    {
      to: ledgerAddress(),
      data: encodeFunctionData({ abi: ledgerAbi, functionName: "setDailyLimit", args: [CELO_TOKENS.USDT, POLICY.usdtDailyCap] }),
    },
  ];
}

export function sessionPermissions(ledger: Address) {
  return {
    calls: [
      { to: ledger, signature: RECORD_SIGNATURE },
      { to: CELO_TOKENS.USDT, signature: TRANSFER_SIGNATURE },
    ],
    spend: [{ limit: POLICY.usdtDailyCap, period: "day" as const, token: CELO_TOKENS.USDT }],
  };
}

export function sessionExpiry(now = Date.now()) {
  return Math.floor(now / 1000) + POLICY.expiryDays * 24 * 60 * 60;
}

export const TAG_BYTES: Hex = attributionTag(attributionCodes(ATTRIBUTION_TAG));
export { NATIVE_TOKEN };

type Call = { to: Address; value?: bigint; data?: Hex };

/** A value free call to an address nobody controls. Carries the tag when an intent has no call of its own. */
export const TAG_CARRIER: Address = "0x000000000000000000000000000000000000dEaD";

/** Same tagging the SDK applies to execute: the tag goes on the end of the last call that has data. */
export function tagged(calls: readonly Call[]): readonly Call[] {
  const out: readonly Call[] =
    calls.length > 0 ? tagCalls(calls, TAG_BYTES, { session: false }) : [{ to: TAG_CARRIER, value: 0n, data: TAG_BYTES }];
  if (!out.some((c) => (c.data !== undefined && carriesTag(c.data)))) throw new BroadcastRefused("no call in this intent carries the tag");
  return out;
}

type LegDeps = Record<string, (...a: any[]) => any>;

/**
 * The SDK's session legs, with the tag put on every intent grantSession sends.
 * grantSession does not tag by itself, and an untagged transaction from the
 * agent wallet is one I will not send.
 */
export async function taggedLegDeps(): Promise<LegDeps> {
  const base = dirname(fileURLToPath(import.meta.resolve("@altananetwork/sdk")));
  const mod = (await import(pathToFileURL(join(base, "internal/sessionLegs.js")).href)) as { realSessionLegDeps: LegDeps };
  const real = mod.realSessionLegDeps;
  return {
    ...real,
    submitAccountIntent: (network: unknown, args: { calls: readonly Call[] }) =>
      real.submitAccountIntent!(network, { ...args, calls: tagged(args.calls) }),
    submitRegistry: (registry: unknown, args: { calls: readonly Call[] }) =>
      real.submitRegistry!(registry, { ...args, calls: tagged(args.calls) }),
    // Cache proofs are not used on Celo. Refuse them instead of sending them untagged.
    proveIntoCache: () => {
      throw new BroadcastRefused("cache proofs are not tagged, not expected on Celo");
    },
  };
}

export async function taggedGrant(args: {
  wallet: { address: Address };
  signer: unknown;
  opts: Record<string, unknown>;
  network: unknown;
  feeToken?: Address | readonly Address[];
}) {
  const base = dirname(fileURLToPath(import.meta.resolve("@altananetwork/sdk")));
  const g = (await import(pathToFileURL(join(base, "grantSession.js")).href)) as {
    runGrantSession: (...a: any[]) => Promise<any>;
  };
  return g.runGrantSession(
    args.wallet,
    args.signer,
    args.opts,
    { networks: [args.network], agentIdentity: false, ...(args.feeToken ? { feeToken: args.feeToken } : {}) },
    await taggedLegDeps(),
  );
}

export async function taggedRevoke(args: {
  wallet: { address: Address };
  signer: unknown;
  sessionOrPublicKey: Hex | { publicKey: Hex };
  network: unknown;
  feeToken?: Address | readonly Address[];
}) {
  const base = dirname(fileURLToPath(import.meta.resolve("@altananetwork/sdk")));
  const r = (await import(pathToFileURL(join(base, "revokeSession.js")).href)) as {
    runRevokeSession: (...a: any[]) => Promise<any>;
  };
  return r.runRevokeSession(
    args.wallet,
    args.signer,
    args.sessionOrPublicKey,
    { networks: [args.network], ...(args.feeToken ? { feeToken: args.feeToken } : {}) },
    await taggedLegDeps(),
  );
}


const SESSION_EXPIRY = 1796767734;
const SESSION_KEY_ID = "0x3398363423e973a25e26bace624e65d1f8e9096efbd904ca17f5e971805c3bfe" as Hex;
const SESSION_KEY_HASH = "0x57d0fce4140ae0c9a640922f4756b39db336b95f368ffafa4fe48721eb6f0a7a" as Hex;
const SESSION_PUBLIC_KEY = "0x0407913f50a54834d8715cbcc5e24a6f674e5f57f3cc139304e9ddaddfbeac0c4db977aebf9506b4c55bebb0a7f2c105773b344bffeff5a45151f02ec5c67bf63c" as Hex;
export { SESSION_EXPIRY, SESSION_KEY_ID, SESSION_KEY_HASH, SESSION_PUBLIC_KEY };

/** Capped USDT approval for Permit2 plus Permit2 as the session key's signature checker. */
export function permit2CapCalls() {
  return [
    buildApproveTokenForPermit2Call(CELO_TOKENS.USDT, POLICY.usdtDailyCap),
    buildSetCheckerApprovalCall({
      wallet: WALLETS.agentWallet,
      keyHash: SESSION_KEY_HASH,
      checker: PERMIT2_ADDRESS,
      isApproved: true,
    }),
  ];
}

/** Build the KeyStore registerKey call for the already granted session. */
export async function keystoreRegisterCall(publicKey: Hex) {
  const { dirname } = await import("node:path");
  const { fileURLToPath, pathToFileURL } = await import("node:url");
  const base = dirname(fileURLToPath(import.meta.resolve("@altananetwork/sdk")));
  const ks = (await import(pathToFileURL(join(base, "internal/keystore.js")).href)) as {
    readIsValidKey: (c: unknown, n: unknown, u: Address, id: Hex) => Promise<boolean>;
    readRegistrationFee: (c: unknown, n: unknown) => Promise<bigint>;
    buildAdditionalRegisterCall: (a: { publicKey: Hex; fee: bigint; network: unknown; expiry?: number }) => Call;
  };
  const cfg = (await import(pathToFileURL(join(base, "config.js")).href)) as { CELO: unknown };
  const { createClerkPublicClient } = await import("./wallet.js");
  const pc = createClerkPublicClient("celo");
  const already = await ks.readIsValidKey(pc, cfg.CELO, WALLETS.agentWallet, SESSION_KEY_ID);
  if (already) return { already: true as const };
  const fee = await ks.readRegistrationFee(pc, cfg.CELO);
  const call = ks.buildAdditionalRegisterCall({ publicKey, fee, network: cfg.CELO, expiry: SESSION_EXPIRY });
  return { already: false as const, fee, call };
}

export async function keyIsValid(): Promise<boolean> {
  const { dirname } = await import("node:path");
  const { fileURLToPath, pathToFileURL } = await import("node:url");
  const base = dirname(fileURLToPath(import.meta.resolve("@altananetwork/sdk")));
  const ks = (await import(pathToFileURL(join(base, "internal/keystore.js")).href)) as {
    readIsValidKey: (c: unknown, n: unknown, u: Address, id: Hex) => Promise<boolean>;
  };
  const cfg = (await import(pathToFileURL(join(base, "config.js")).href)) as { CELO: unknown };
  const { createClerkPublicClient } = await import("./wallet.js");
  return ks.readIsValidKey(createClerkPublicClient("celo"), cfg.CELO, WALLETS.agentWallet, SESSION_KEY_ID);
}
