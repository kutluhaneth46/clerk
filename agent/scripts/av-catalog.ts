import { listTokens, tokensForUrl } from "@agentvault/playwright";

function summarize(c: any) {
  return {
    loginCount: c.logins?.length ?? 0,
    logins: (c.logins ?? []).map((l: any) => ({
      label: l.label,
      website: l.website,
      hasTotp: !!l.hasTotp,
      hasEmail: !!l.hasEmail,
      hasUsername: !!l.hasUsername,
      tokenKinds: Object.keys(l.tokens ?? {}).filter((k) => l.tokens[k]),
      tokenShapes: Object.fromEntries(
        Object.entries(l.tokens ?? {}).map(([k, v]) => [k, typeof v === "string" && (v as string).startsWith("av_") ? `av_…${(v as string).slice(-4)}` : typeof v]),
      ),
    })),
    relatedLogins: c.relatedLogins,
    wallets: c.wallets,
    walletNote: c.walletNote,
    capabilities: c.capabilities,
    cardCount: c.cards?.length ?? 0,
  };
}

process.env.SELF_AGENT_PAY_API_KEY = process.env.AGENTVAULT_API_KEY;
process.env.SELF_AGENT_PAY_PROXY_URL ??= "wss://proxy.agentvault.io/v1";
process.env.SELF_AGENT_PAY_API_URL ??= "https://api.agentvault.io";

const catalog = await listTokens();
console.log("catalog", JSON.stringify(summarize(catalog), null, 2));
const narrowed = await tokensForUrl("https://huggingface.co/login");
console.log("forUrl", JSON.stringify(summarize(narrowed), null, 2));
