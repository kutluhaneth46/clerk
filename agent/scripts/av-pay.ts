// Pay a Buy route from the Agent Vault wallet. Never prints the API key.
import { writeFileSync } from "node:fs";
import { listTokens, payRequest } from "@agentvault/playwright";

process.env.SELF_AGENT_PAY_API_KEY = process.env.AGENTVAULT_API_KEY;
process.env.SELF_AGENT_PAY_PROXY_URL ??= "wss://proxy.agentvault.io/v1";
process.env.SELF_AGENT_PAY_API_URL ??= "https://api.agentvault.io";

const stage = process.argv[2] ?? "cheap";
const catalog = await listTokens();
const wallet = catalog.wallets?.[0];
if (!wallet?.card?.startsWith("av_wallet_")) throw new Error("no agent wallet handle in the catalog");
console.log("wallet", { name: wallet.name, network: wallet.network, tokens: wallet.tokens, cardSuffix: wallet.card.slice(-5), ungoverned: wallet.ungoverned ?? false });

const jobs = {
  cheap: {
    url: "https://gateway.usebuy.ai/chainstack/celo",
    method: "POST" as const,
    body: { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] },
    maxAmount: "0.01",
    token: "USDT",
    idempotencyKey: "clerk-chainstack-celo-001",
  },
  cap: {
    url: "https://gateway.usebuy.ai/v1/social/youtube/tools/apify-starvibe-youtube-video-transcript",
    method: "POST" as const,
    body: {
      body: { youtube_url: "https://www.youtube.com/watch?v=YPknBQr2lD0", language: "en" },
      maxResults: 10,
    },
    maxAmount: "0.15",
    token: "USDT",
    idempotencyKey: "clerk-cap-yt-transcript-001",
  },
};

const job = jobs[stage as keyof typeof jobs];
if (!job) throw new Error(`unknown stage ${stage}`);

console.log("paying", { url: job.url, maxAmount: job.maxAmount, token: job.token, idempotencyKey: job.idempotencyKey });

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
  writeFileSync(`/workspace/clerk-notes/evidence/pay-${stage}.json`, JSON.stringify({ at: new Date().toISOString(), job: { url: job.url, maxAmount: job.maxAmount, token: job.token, idempotencyKey: job.idempotencyKey }, result: safe }, null, 2));
  if (result.outcome === "pending") {
    console.log("PENDING_APPROVAL");
    process.exit(2);
  }
} catch (err) {
  const e = err as { code?: string; message?: string; name?: string };
  const safe = { name: e.name, code: e.code, message: e.message };
  console.log("ERROR", JSON.stringify(safe, null, 2));
  writeFileSync(`/workspace/clerk-notes/evidence/pay-${stage}.json`, JSON.stringify({ at: new Date().toISOString(), job: { url: job.url, maxAmount: job.maxAmount, token: job.token, idempotencyKey: job.idempotencyKey }, error: safe }, null, 2));
  process.exit(1);
}
