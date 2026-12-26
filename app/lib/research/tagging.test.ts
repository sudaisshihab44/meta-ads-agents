import { describe, expect, it } from "vitest";
import { MemoryTagCache, NotTaggedError, cacheKey, contentHash, tagAd, type ModelCall } from "./tagging";
import { NotConnectedError, MetaMcpSource, ManualSource, AdsArchiveSource } from "./sources";
import { CompetitorAdSchema, type CompetitorAd } from "./types";
import { fitPoints, hookRepetitionPoints, longevityPoints, scoreAd, daysRunning } from "./score";

const ad: CompetitorAd = CompetitorAdSchema.parse({
  adId: "1906147983916561", pageId: "619181354927737", pageName: "Mamaearth", linkTitle: "Get it now from zepto",
  bodyText: null, deliveryStartMs: 1798176476000, snapshotUrl: "https://www.facebook.com/ads/library/?id=1906147983916561", source: "meta_mcp",
});

const good = JSON.stringify({ hook_type: "offer", pain_point: "unknown", dream_outcome: "unknown", offer: "unknown", format: "unknown", confidence: "low" });

describe("tagging", () => {
  it("tags once, then returns the cached tag without a second model call", async () => {
    let calls = 0;
    const call: ModelCall = async () => { calls++; return good; };
    const cache = new MemoryTagCache();
    const first = await tagAd(ad, { cache, call });
    const second = await tagAd(ad, { cache, call });
    expect(first.fromCache).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(calls).toBe(1);
  });

  it("retries once on invalid output, then marks the ad not tagged", async () => {
    let calls = 0;
    const call: ModelCall = async () => { calls++; return '{"hook_type":"banana"}'; };
    await expect(tagAd(ad, { cache: new MemoryTagCache(), call })).rejects.toBeInstanceOf(NotTaggedError);
    expect(calls).toBe(2);
  });

  it("recovers on the retry when the first reply is bad", async () => {
    const replies = ["not json", good];
    const call: ModelCall = async () => replies.shift() as string;
    const result = await tagAd(ad, { cache: new MemoryTagCache(), call });
    expect(result.tag.hook_type).toBe("offer");
  });

  it("reports not connected when no model is configured", async () => {
    await expect(tagAd(ad, { cache: new MemoryTagCache(), call: null })).rejects.toBeInstanceOf(NotConnectedError);
  });

  it("keys the cache on ad id, content and prompt version", () => {
    const h = contentHash(ad);
    expect(cacheKey(ad.adId, h)).not.toBe(cacheKey(ad.adId, contentHash({ ...ad, linkTitle: "changed" })));
    expect(cacheKey(ad.adId, h)).not.toBe(cacheKey("other", h));
  });
});

describe("sources", () => {
  it("MetaMcpSource maps raw results and keeps only the requested page", async () => {
    const source = new MetaMcpSource(async () => ({
      ads: [
        { id: "1", page_id: 619181354927737, page_name: "Mamaearth", ad_creative_link_title: "", ad_delivery_start_time: 1798130657, ad_snapshot_url: "https://www.facebook.com/ads/library/?id=1" },
        { id: "2", page_id: 269617286730030, page_name: "Meesho", ad_creative_link_title: "x", ad_delivery_start_time: 1798196814, ad_snapshot_url: "https://www.facebook.com/ads/library/?id=2" },
      ],
    }));
    const rows = await source.search({ country: "IN", pageId: "619181354927737", searchTerms: "Mamaearth" });
    expect(rows.map((r) => r.adId)).toEqual(["1"]);
    expect(rows[0].deliveryStartMs).toBe(1798130657000);
    expect(rows[0].bodyText).toBeNull();
  });

  it("MetaMcpSource reports not connected without a search function", async () => {
    await expect(new MetaMcpSource(null).search({ country: "IN" })).rejects.toBeInstanceOf(NotConnectedError);
  });

  it("AdsArchiveSource reports not connected", async () => {
    await expect(new AdsArchiveSource().search()).rejects.toBeInstanceOf(NotConnectedError);
  });

  it("ManualSource filters by page", async () => {
    const rows = await new ManualSource([ad]).search({ country: "IN", pageId: "000" });
    expect(rows).toHaveLength(0);
  });
});

describe("score", () => {
  it("caps longevity at 30 days and gives 40 points", () => {
    expect(longevityPoints(30)).toBe(40);
    expect(longevityPoints(90)).toBe(40);
    expect(longevityPoints(15)).toBe(20);
    expect(longevityPoints(-5)).toBe(0);
  });

  it("hook repetition is share of 20 points, clamped", () => {
    expect(hookRepetitionPoints(0.5)).toBe(10);
    expect(hookRepetitionPoints(2)).toBe(20);
    expect(() => hookRepetitionPoints(Number.NaN)).toThrow(RangeError);
  });

  it("fit rating 0 to 4 maps to 40 points, integers only", () => {
    expect(fitPoints(4)).toBe(40);
    expect(fitPoints(2)).toBe(20);
    expect(() => fitPoints(5)).toThrow(RangeError);
    expect(() => fitPoints(2.5)).toThrow(RangeError);
  });

  it("sums the three parts and counts whole days", () => {
    expect(scoreAd({ daysRunning: 30, hookShare: 0.5, fitRating: 4 })).toEqual({ longevity: 40, hookRepetition: 10, fit: 40, total: 90 });
    expect(daysRunning(0, 86_400_000 * 3 + 5)).toBe(3);
  });
});
