import { describe, expect, it } from "vitest";
import { parseDay, parsePageId, parsePastedAds } from "./paste";

const base = { pageId: "619181354927737", pageName: "Rival", nowMs: Date.UTC(2026, 11, 26) };
const LIBRARY = `Active
Library ID: 1208314251769561
Started running on Dec 12, 2026
Platforms
Open Drop-down
See ad details
Rival
Sponsored
Tired of dry skin?

Try our new cream.
Shop Now
Active
Library ID: 1208314251769562
Started running on 1 Nov 2026 · Total active time 20 hrs
Platforms
See ad details
Rival
Sponsored
Buy two, get one free.`;

describe("parsePastedAds", () => {
  it("reads several ads copied from the Ad Library", () => {
    const { ads, problems } = parsePastedAds({ ...base, text: LIBRARY });
    expect(problems).toEqual([]);
    expect(ads.map((a) => a.adId)).toEqual(["1208314251769561", "1208314251769562"]);
    expect(ads[0].bodyText).toBe("Tired of dry skin?\n\nTry our new cream.\nShop Now");
    expect(ads[1].bodyText).toBe("Buy two, get one free.");
    expect(ads[1].deliveryStartMs).toBe(Date.UTC(2026, 10, 1));
    expect(ads[0].snapshotUrl).toContain("id=1208314251769561");
  });
  it("splits hand-typed ads on --- and uses the date box", () => {
    const { ads } = parsePastedAds({ ...base, text: "First ad\r\n---\r\nSecond ad", fallbackDate: "2026-12-01" });
    expect(ads.map((a) => a.bodyText)).toEqual(["First ad", "Second ad"]);
    expect(ads[0].adId).toMatch(/^manual-/);
    expect(ads[0].snapshotUrl).toContain("view_all_page_id=619181354927737");
  });
  it("gives the same typed ad the same ID, so pasting twice does not duplicate it", () => {
    const one = parsePastedAds({ ...base, text: "Same", fallbackDate: "2026-12-01" }).ads[0].adId;
    expect(parsePastedAds({ ...base, text: " Same \n", fallbackDate: "2026-12-02" }).ads[0].adId).toBe(one);
  });
  it("takes the ID from an Ad Library link and leaves the link out of the wording", () => {
    const { ads } = parsePastedAds({ ...base, text: "https://www.facebook.com/ads/library/?active_status=active&id=1208314251769561&country=IN\nHello", fallbackDate: "2026-12-01" });
    expect(ads[0]).toMatchObject({ adId: "1208314251769561", bodyText: "Hello" });
  });
  it("saves nothing when any ad has no date, never guessing one", () => {
    const { ads, problems } = parsePastedAds({ ...base, text: "Library ID: 1208314251769561\nStarted running on Dec 1, 2026\nOne\n---\nTwo" });
    expect(ads).toEqual([]);
    expect(problems[0]).toContain("Ad 2 has no start date");
  });
  it("refuses empty text, future dates and ads with no wording", () => {
    expect(parsePastedAds({ ...base, text: "  " }).problems[0]).toContain("at least one");
    expect(parsePastedAds({ ...base, text: "Hi", fallbackDate: "2027-05-01" }).problems[0]).toContain("future");
    expect(parsePastedAds({ ...base, text: "Library ID: 1208314251769561\nStarted running on Dec 1, 2026" }).problems[0]).toContain("no text");
  });
});

describe("parseDay", () => {
  it("rejects dates that do not exist", () => {
    expect(parseDay("Feb 30, 2026")).toBeNull();
    expect(parseDay("yesterday")).toBeNull();
  });
});

describe("parsePageId", () => {
  it("reads an ID or an address that contains one", () => {
    expect(parsePageId(" 619181354927737 ")).toBe("619181354927737");
    expect(parsePageId("https://www.facebook.com/ads/library/?country=IN&view_all_page_id=619181354927737")).toBe("619181354927737");
    expect(parsePageId("https://www.facebook.com/profile.php?id=619181354927737")).toBe("619181354927737");
  });
  it("refuses page names, single-ad links and other sites", () => {
    expect(parsePageId("https://www.facebook.com/rival")).toBeNull();
    expect(parsePageId("https://www.facebook.com/ads/library/?id=1208314251769561")).toBeNull();
    expect(parsePageId("https://notfacebook.com/?view_all_page_id=619181354927737")).toBeNull();
  });
});
