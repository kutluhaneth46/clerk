// Celo mainnet setup, one stage per run. Never prints a key.
//   npx tsx scripts/mainnet.ts quote                   read only
//   CLERK_MAINNET=1 npx tsx scripts/mainnet.ts register
//   CLERK_MAINNET=1 npx tsx scripts/mainnet.ts deploy
//   CLERK_MAINNET=1 npx tsx scripts/mainnet.ts grant
//   CLERK_MAINNET=1 npx tsx scripts/mainnet.ts keystore
//   CLERK_MAINNET=1 npx tsx scripts/mainnet.ts permit2
//   CLERK_MAINNET=1 npx tsx scripts/mainnet.ts revoke
//   npx tsx scripts/mainnet.ts verify <txHash>         read only
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { CELO, createPrivateKeySigner, signerFromPrivateKey, NATIVE_TOKEN, buildErc8004RegisterCall } from "@altananetwork/sdk";
import { verifyTx } from "@celo/attribution-tags";
import { decodeEventLog, formatEther, parseAbi, parseAbiItem, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { AGENT_CARD_URL, ATTRIBUTION_TAG, ERC8004, KEY_FILES, WALLETS } from "../src/config.js";
import { createClerkAltanaClient, confirmTagged } from "../src/altana.js";
import { loadKey } from "../src/keys.js";
import { createClerkPublicClient } from "../src/wallet.js";
import { ledgerAddress, ledgerDeployCalls, POLICY, sessionExpiry, sessionPermissions, taggedGrant, taggedRevoke, tagged, keystoreRegisterCall, keyIsValid, permit2CapCalls, SESSION_KEY_ID, SESSION_PUBLIC_KEY } from "../src/setup.js";

const LOG = "/workspace/clerk-notes/mainnet-log.json";
const stage = process.argv[2] ?? "quote";
const quoteOnly = stage === "quote" || stage === "verify";

const adminKey = loadKey(KEY_FILES.admin);
if (privateKeyToAccount(adminKey).address !== WALLETS.agentWallet) throw new Error("admin key does not match the agent wallet");
const admin = signerFromPrivateKey(adminKey);
const client = createClerkAltanaClient({ network: "celo", quoteOnly });
const pc = createClerkPublicClient("celo");
const wallet = await client.createWallet({ signer: admin });
if (wallet.address !== WALLETS.agentWallet) throw new Error("wallet address mismatch");

function note(entry: Record<string, unknown>) {
  const cur = existsSync(LOG) ? JSON.parse(readFileSync(LOG, "utf8")) : [];
  cur.push({ at: new Date().toISOString(), ...entry });
  mkdirSync("/workspace/clerk-notes", { recursive: true });
  writeFileSync(LOG, JSON.stringify(cur, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
}
const show = (v: unknown) => console.log(JSON.stringify(v, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));

const registerCall = () => buildErc8004RegisterCall(42220, AGENT_CARD_URL);

async function bal() {
  const b = await pc.getBalance({ address: WALLETS.agentWallet });
  console.log(`CELO balance ${formatEther(b)}`);
}

if (stage === "quote") {
  await bal();
  console.log("ledger address (CREATE2)", ledgerAddress());
  const q1 = await client.quoteExecute({ wallet, signer: admin, calls: [registerCall()], feeToken: undefined });
  console.log("register quote"); show(q1);
  const q2 = await client.quoteExecute({ wallet, signer: admin, calls: ledgerDeployCalls() });
  console.log("deploy quote"); show(q2);
  const q3 = await client.quoteGrantSession({
    wallet, signer: admin, sessionSigner: signerFromPrivateKey(loadKey(KEY_FILES.session)),
    permissions: sessionPermissions(ledgerAddress()), expiry: sessionExpiry(),
    feeToken: NATIVE_TOKEN, feeSpendLimit: POLICY.feeDailyCap, register: false,
  });
  console.log("grant quote"); show(q3);
  const session = signerFromPrivateKey(loadKey(KEY_FILES.session));
  const built = await keystoreRegisterCall(session.publicKey);
  if (built.already) console.log("keystore already registered");
  else {
    console.log("keystore fee", built.fee.toString());
    const q4 = await client.quoteExecute({ wallet, signer: admin, calls: [built.call], feeToken: NATIVE_TOKEN });
    console.log("keystore quote"); show(q4);
  }
  const q5 = await client.quoteExecute({ wallet, signer: admin, calls: permit2CapCalls(), feeToken: NATIVE_TOKEN });
  console.log("permit2 cap quote"); show(q5);
  const q6 = await client.quoteRevokeSession({
    wallet, signer: admin, session: SESSION_PUBLIC_KEY, feeToken: NATIVE_TOKEN,
  });
  console.log("revoke quote"); show(q6);
  console.log("KeyStore isValidKey", await keyIsValid());
} else if (stage === "register") {
  if (await pc.getCode({ address: WALLETS.agentWallet })) console.log("note: wallet already delegated");
  const r = await client.execute({ wallet, signer: admin, calls: [registerCall()], agentIdentity: false });
  show(r);
  note({ stage, result: r });
  if (r.status !== "CONFIRMED" || !r.transactionHash) throw new Error("register did not confirm, stop");
  await confirmTagged(pc, r.transactionHash);
  console.log("TAG VERIFIED on chain for", r.transactionHash);
  const rc = await pc.getTransactionReceipt({ hash: r.transactionHash });
  const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)");
  for (const log of rc.logs) {
    if (log.address.toLowerCase() !== ERC8004.identityRegistry.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: [transfer], data: log.data, topics: log.topics });
      console.log("AGENT ID", ev.args.tokenId.toString());
      note({ stage, agentId: ev.args.tokenId.toString() });
    } catch {}
  }
} else if (stage === "deploy") {
  const r = await client.execute({ wallet, signer: admin, calls: ledgerDeployCalls() });
  show(r);
  note({ stage, result: r, ledger: ledgerAddress() });
  if (r.status !== "CONFIRMED" || !r.transactionHash) throw new Error("deploy did not confirm, stop");
  await confirmTagged(pc, r.transactionHash);
  console.log("TAG VERIFIED on chain for", r.transactionHash);
  console.log("ledger code bytes", ((await pc.getCode({ address: ledgerAddress() }))?.length ?? 2) / 2 - 1);
} else if (stage === "grant") {
  const session = signerFromPrivateKey(loadKey(KEY_FILES.session));
  const res = await taggedGrant({
    wallet, signer: admin, network: CELO, feeToken: NATIVE_TOKEN,
    opts: {
      sessionSigner: session, permissions: sessionPermissions(ledgerAddress()), expiry: sessionExpiry(),
      feeSpendLimit: POLICY.feeDailyCap, populateCache: false, register: false,
    },
  });
  const { signer: _s, cacheSync: _c, registration: _r, ...printable } = res;
  show(printable);
  note({ stage, result: printable });
  for (const leg of res.legs) if (leg.transactionHash) { await confirmTagged(pc, leg.transactionHash); console.log("TAG VERIFIED", leg.transactionHash); }
} else if (stage === "keystore") {
  const session = signerFromPrivateKey(loadKey(KEY_FILES.session));
  const built = await keystoreRegisterCall(session.publicKey);
  if (built.already) { console.log("already registered in KeyStore", SESSION_KEY_ID); process.exit(0); }
  console.log("registration fee wei", built.fee.toString());
  const r = await client.execute({ wallet, signer: admin, calls: [built.call], agentIdentity: false, feeToken: NATIVE_TOKEN });
  show(r);
  note({ stage, result: r, keyId: SESSION_KEY_ID });
  if (r.status !== "CONFIRMED" || !r.transactionHash) throw new Error("keystore register did not confirm, stop");
  await confirmTagged(pc, r.transactionHash);
  console.log("TAG VERIFIED on chain for", r.transactionHash);
  const ok = await keyIsValid();
  console.log("KeyStore isValidKey", ok, SESSION_KEY_ID);
  if (!ok) throw new Error("KeyStore does not yet show the session as valid");
} else if (stage === "permit2") {
  const r = await client.execute({ wallet, signer: admin, calls: permit2CapCalls(), agentIdentity: false, feeToken: NATIVE_TOKEN });
  show(r);
  note({ stage, result: r, allowance: "500000", checker: "Permit2" });
  if (r.status !== "CONFIRMED" || !r.transactionHash) throw new Error("permit2 cap did not confirm, stop");
  await confirmTagged(pc, r.transactionHash);
  console.log("TAG VERIFIED on chain for", r.transactionHash);
} else if (stage === "revoke") {
  const res = await taggedRevoke({
    wallet, signer: admin, network: CELO, feeToken: NATIVE_TOKEN, sessionOrPublicKey: SESSION_PUBLIC_KEY,
  });
  const { cacheSync: _c, ...printable } = res;
  show(printable);
  note({ stage, result: printable });
  if (printable.status !== "revoked") throw new Error("revoke did not finish as revoked, stop");
  for (const leg of res.legs) if (leg.transactionHash) { await confirmTagged(pc, leg.transactionHash); console.log("TAG VERIFIED", leg.transactionHash); }
  const ok = await keyIsValid();
  console.log("KeyStore isValidKey after revoke", ok);
  if (ok) throw new Error("KeyStore still shows the session as valid after revoke");
} else if (stage === "verify") {
  const hash = process.argv[3] as Hex;
  const v = await verifyTx({ client: pc, hash });
  show(v);
} else {
  throw new Error(`unknown stage ${stage}`);
}
