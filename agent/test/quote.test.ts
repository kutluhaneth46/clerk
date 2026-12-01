import { describe, expect, it } from "vitest";
import { CELO_TOKENS } from "../src/config.js";
import { decideQuotedPay, quoteCapability, usdToUnits } from "../src/quote.js";

const yt = {
  url: "https://gateway.usebuy.ai/v1/social/youtube/tools/apify-starvibe-youtube-video-transcript",
  available: true,
  priceOptions: [
    { maxResults: 1, usd: "0.013", atomic: "13000" },
    { maxResults: 5, usd: "0.053", atomic: "53000" },
    { maxResults: 10, usd: "0.103", atomic: "103000" },
  ],
};

describe("quoteCapability", () => {
  it("picks the 0.103 option for 10 results", () => {
    expect(quoteCapability(yt, { maxResults: 10 })).toEqual({
      usd: "0.103",
      units: 103_000n,
      source: "priceOption",
      maxResults: 10,
    });
  });

  it("returns null when the route is unavailable or the option is missing", () => {
    expect(quoteCapability({ ...yt, available: false }, { maxResults: 10 })).toBeNull();
    expect(quoteCapability(yt, { maxResults: 99 })).toBeNull();
    expect(quoteCapability(undefined, { maxResults: 10 })).toBeNull();
  });
});

describe("decideQuotedPay", () => {
  const vendor = { id: "yt", name: "YouTube transcript", url: yt.url! };
  const now = 1_796_000_000;

  it("refuses a 0.103 quote at a 0.05 maxAmount, and does not treat that as a pay", () => {
    const quote = quoteCapability(yt, { maxResults: 10 });
    expect(
      decideQuotedPay({
        vendor,
        quote,
        token: CELO_TOKENS.USDT,
        now,
        maxAmountUnits: usdToUnits("0.05"),
      }),
    ).toEqual({ ok: false, reason: "over_request_cap" });
  });

  it("refuses when the quote cannot be read", () => {
    expect(
      decideQuotedPay({
        vendor,
        quote: null,
        token: CELO_TOKENS.USDT,
        now,
        maxAmountUnits: usdToUnits("0.05"),
      }),
    ).toEqual({ ok: false, reason: "unquoted" });
  });
});
