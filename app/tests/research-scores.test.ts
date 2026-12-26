import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listScoredAds } from "../lib/research/load";
import { ownerPool } from "../lib/db/owner";

// Scored ads for the signed-in agency only; untagged ads count as low confidence.
const ids: Record<string, string> = {};

beforeAll(async () => {
  const owner = ownerPool();
  await owner.query("truncate ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0].id as string;
  ids.orgA = await one("insert into orgs (name) values ('Agency A') returning id", []);
  ids.orgB = await one("insert into orgs (name) values ('Agency B') returning id", []);
  ids.ownerA = await one("insert into users (email) values ('owner-a@scores.test') returning id", []);
  ids.ownerB = await one("insert into users (email) values ('owner-b@scores.test') returning id", []);
  ids.clientA = await one("insert into clients (org_id, name) values ($1, 'Client A') returning id", [ids.orgA]);
  ids.clientB = await one("insert into clients (org_id, name) values ($1, 'Client B') returning id", [ids.orgB]);
  await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner'), ($3, $4, 'owner')", [ids.orgA, ids.ownerA, ids.orgB, ids.ownerB]);
  ids.compA = await one("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'Rival A', '111', 'IN') returning id", [ids.orgA, ids.clientA]);
  ids.compB = await one("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'Rival B', '222', 'IN') returning id", [ids.orgB, ids.clientB]);
  ids.adTagged = await one("insert into competitor_ads (org_id, competitor_id, ad_id, page_id, page_name, delivery_start_ms, snapshot_url, source) values ($1, $2, 'ad-1', '111', 'Rival A', 1, 'https://example.test/1', 'manual') returning id", [ids.orgA, ids.compA]);
  ids.adUntagged = await one("insert into competitor_ads (org_id, competitor_id, ad_id, page_id, page_name, delivery_start_ms, snapshot_url, source) values ($1, $2, 'ad-2', '111', 'Rival A', 1, 'https://example.test/2', 'manual') returning id", [ids.orgA, ids.compA]);
  ids.adB = await one("insert into competitor_ads (org_id, competitor_id, ad_id, page_id, page_name, delivery_start_ms, snapshot_url, source) values ($1, $2, 'ad-b', '222', 'Rival B', 1, 'https://example.test/b', 'manual') returning id", [ids.orgB, ids.compB]);
  await owner.query("insert into ad_tags (org_id, competitor_ad_id, cache_key, prompt_version, tag) values ($1, $2, 'k1', 'tag-v1', $3)",
    [ids.orgA, ids.adTagged, JSON.stringify({ hook_type: "offer", confidence: "high" })]);
  await owner.query("insert into ad_scores (org_id, competitor_ad_id, longevity, hook_repetition, fit, fit_rating) values ($1, $2, 30, 10, 20, 2), ($1, $3, 10, 0, 10, 1), ($4, $5, 5, 5, 5, 1)",
    [ids.orgA, ids.adTagged, ids.adUntagged, ids.orgB, ids.adB]);
});

afterAll(async () => {
  await ownerPool().end();
});

describe("scored ads for the signed-in agency", () => {
  it("returns only this agency's scored ads", async () => {
    const rows = await listScoredAds(ids.ownerA);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.name === "Rival A")).toBe(true);
  });

  it("uses the tag's hook type and confidence when tagged", async () => {
    const rows = await listScoredAds(ids.ownerA);
    const tagged = rows.find((r) => r.total === 60)!;
    expect(tagged.group).toBe("offer");
    expect(tagged.confidence).toBe("high");
  });

  it("marks untagged ads as untagged with low confidence, never a guessed hook", async () => {
    const rows = await listScoredAds(ids.ownerA);
    const untagged = rows.find((r) => r.total === 20)!;
    expect(untagged.group).toBe("untagged");
    expect(untagged.confidence).toBe("low");
  });

  it("returns nothing for a user with no agency membership", async () => {
    expect(await listScoredAds("00000000-0000-0000-0000-000000000000")).toEqual([]);
  });
});
