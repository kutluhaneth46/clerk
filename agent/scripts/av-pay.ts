// Pay a Buy route from the Agent Vault wallet, or refuse it first.
// Clerk checks the quoted price against its own cap before any pay request.
// Never prints the API key.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, erc20Abi, formatUnits, http } from "viem";
import { celo } from "viem/chains";
import { CELO_TOKENS } from "../src/config.js";
import { decideQuotedPay, findCapability, quoteCapability, usdToUnits, type PriceQuote } from "../src/quote.js";

process.env.SELF_AGENT_PAY_API_KEY = process.env.AGENTVAULT_API_KEY;
process.env.SELF_AGENT_PAY_PROXY_URL ??= "wss://proxy.agentvault.io/v1";
process.env.SELF_AGENT_PAY_API_URL ??= "https://api.agentvault.io";

const AV_WALLET = "0xfbd76edf2e43c20626c299d340f37aab80882473" as const;
const CATALOG_URL = "https://gateway.usebuy.ai/v1/catalog";
const CATALOG_FALLBACK = "/tmp/buy-catalog.json";

const stage = process.argv[2] ?? "cheap";

const jobs = {
  cheap: {
    id: "chainstack-celo",
    name: "Chainstack Celo RPC",
    url: "https://gateway.usebuy.ai/chainstack/celo",
    method: "POST" as const,
    body: { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] } as { maxResults?: number } & Record<string, unknown>,
    maxAmount: "0.01",
    token: "USDT" as const,
    idempotencyKey: "clerk-chainstack-celo-001",
  },
  cap: {
    id: "yt-transcript",
    name: "YouTube Video Transcript",
    url: "https://gateway.usebuy.ai/v1/social/youtube/tools/apify-starvibe-youtube-video-transcript",
    method: "POST" as const,
    body: {
      body: { youtube_url: "https://www.youtube.com/watch?v=YPknBQr2lD0", language: "en" },
      maxResults: 10,
    },
    maxAmount: "0.15",
    token: "USDT" as const,
    idempotencyKey: "clerk-cap-yt-transcript-001",
  },
  refuse: {
    id: "yt-transcript",
    name: "YouTube Video Transcript",
    url: "https://gateway.usebuy.ai/v1/social/youtube/tools/apify-starvibe-youtube-video-transcript",
    method: "POST" as const,
    body: {
      body: { youtube_url: "https://www.youtube.com/watch?v=YPknBQr2lD0", language: "en" },
      maxResults: 10,
    },
    maxAmount: "0.05",
    token: "USDT" as const,
    idempotencyKey: "clerk-clerk-cap-yt-transcript-001",
  },
};

const job = jobs[stage as keyof typeof jobs];
if (!job) throw new Error(`unknown stage ${stage}`);

const pc = createPublicClient({ chain: celo, transport: http("https://forno.celo.org") });

async function avUsdt(): Promise<{ raw: bigint; usdt: string }> {
  const raw = await pc.readContract({
    address: CELO_TOKENS.USDT,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [AV_WALLET],
  });
  return { raw, usdt: formatUnits(raw, 6) };
}

async function loadCatalog(): Promise<{ capabilities?: unknown[] } | null> {
  try {
    const res = await fetch(CATALOG_URL);
    if (res.ok) return (await res.json()) as { capabilities?: unknown[] };
  } catch {
    // Fall back to the last saved public catalog. Still a read, never a pay.
  }
  if (existsSync(CATALOG_FALLBACK)) {
    return JSON.parse(readFileSync(CATALOG_FALLBACK, "utf8")) as { capabilities?: unknown[] };
  }
  return null;
}

function note(path: string, entry: Record<string, unknown>) {
  writeFileSync(path, JSON.stringify(entry, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
}

const balanceBefore = await avUsdt();
const catalog = await loadCatalog();
const capability = catalog ? findCapability(catalog as { capabilities?: Parameters<typeof findCapability>[0]["capabilities"] }, job.url) : undefined;
const quote: PriceQuote | null = quoteCapability(capability, job.body);
const now = Math.floor(Date.now() / 1000);
const decision = decideQuotedPay({
  vendor: { id: job.id, name: job.name, url: job.url },
  quote,
  token: CELO_TOKENS.USDT,
  now,
  maxAmountUnits: usdToUnits(job.maxAmount),
});

const gate = {
  at: new Date().toISOString(),
  stage,
  url: job.url,
  maxAmount: job.maxAmount,
  token: job.token,
  idempotencyKey: job.idempotencyKey,
  quote,
  decision,
  payRequestSent: false,
  balanceBefore,
};

console.log("clerk-gate", JSON.stringify(gate, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));

if (!decision.ok) {
  const balanceAfter = await avUsdt();
  const evidence = {
    ...gate,
    outcome: "refused_by_clerk",
    payRequestSent: false,
    balanceAfter,
    spend: "0",
    message:
      decision.reason === "over_request_cap"
        ? `Clerk refused this quote of ${quote?.usd ?? "unknown"} USD₮ against its ${job.maxAmount} per request cap. No pay request was sent and no payment was created.`
        : `Clerk refused this payment before any pay request: ${decision.reason}.`,
  };
  note(`/workspace/clerk-notes/evidence/pay-${stage}.json`, evidence);
  if (balanceAfter.raw !== balanceBefore.raw) {
    throw new Error(`Agent Vault USDT changed from ${balanceBefore.usdt} to ${balanceAfter.usdt} even though no pay request was sent`);
  }
  console.log("REFUSED_BY_CLERK", JSON.stringify({ reason: decision.reason, quote: quote?.usd, maxAmount: job.maxAmount, balance: balanceAfter.usdt, payRequestSent: false }));
  process.exit(0);
}

if (stage === "refuse") {
  throw new Error("refuse stage must never reach a pay request");
}

// Only after Clerk's cap allows the quote is the Agent Vault pay client loaded.
const { listTokens, payRequest } = await import("@agentvault/playwright");
const catalogTokens = await listTokens();
const wallet = catalogTokens.wallets?.[0];
if (!wallet?.card?.startsWith("av_wallet_")) throw new Error("no agent wallet handle in the catalog");
console.log("wallet", { name: wallet.name, network: wallet.network, tokens: wallet.tokens, cardSuffix: wallet.card.slice(-5), ungoverned: wallet.ungoverned ?? false });
console.log("paying", { url: job.url, maxAmount: job.maxAmount, token: job.token, idempotencyKey: job.idempotencyKey, quote: quote?.usd });

try {
  const result = await payRequest({
    card: wallet.card,
    url: job.url,
    method: job.method,
    body: job.body,
    maxAmount: job.maxAmount,
    token: job.token,
    idempotencyKey: job.idempotencyKey,
  });
  const safe = {
    ok: result.ok,
    outcome: result.outcome,
    message: result.message,
    idempotencyKey: result.idempotencyKey,
    paymentId: result.paymentId,
    sent: result.sent,
    replay: result.replay,
    httpStatus: result.httpStatus,
    txHash: result.txHash,
    network: result.network,
    amount: result.amount,
    token: result.token,
    approvalId: result.approvalId,
    approvalExpiresAt: result.approvalExpiresAt,
    bodyPreview: typeof result.body === "string" ? result.body.slice(0, 400) : undefined,
  };
  console.log("RESULT", JSON.stringify(safe, null, 2));
  note(`/workspace/clerk-notes/evidence/pay-${stage}.json`, {
    ...gate,
    payRequestSent: true,
    result: safe,
    balanceAfter: await avUsdt(),
  });
  if (result.outcome === "pending") {
    console.log("PENDING_APPROVAL");
    process.exit(2);
  }
} catch (err) {
  const e = err as { code?: string; message?: string; name?: string };
  const safe = { name: e.name, code: e.code, message: e.message };
  console.log("ERROR", JSON.stringify(safe, null, 2));
  note(`/workspace/clerk-notes/evidence/pay-${stage}.json`, {
    ...gate,
    payRequestSent: true,
    error: safe,
    balanceAfter: await avUsdt(),
  });
  process.exit(1);
}
