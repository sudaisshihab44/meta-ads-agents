import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ownerPool } from "../lib/db/owner";
import { withUser } from "../lib/db/tenant";

// Research tables: agency roles only, scoped to their org. Each cross-tenant case must fail.
const ids: Record<string, string> = {};

beforeAll(async () => {
  const owner = ownerPool();
  await owner.query("truncate ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0].id as string;
  ids.orgA = await one("insert into orgs (name) values ('Agency A') returning id", []);
  ids.orgB = await one("insert into orgs (name) values ('Agency B') returning id", []);
  ids.ownerA = await one("insert into users (email) values ('owner-a@research.test') returning id", []);
  ids.analystA = await one("insert into users (email) values ('analyst-a@research.test') returning id", []);
  ids.ownerB = await one("insert into users (email) values ('owner-b@research.test') returning id", []);
  ids.clientA = await one("insert into clients (org_id, name) values ($1, 'Client A') returning id", [ids.orgA]);
  ids.clientB = await one("insert into clients (org_id, name) values ($1, 'Client B') returning id", [ids.orgB]);
  await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'analyst'), ($4, $5, 'owner')",
    [ids.orgA, ids.ownerA, ids.analystA, ids.orgB, ids.ownerB]);
  ids.compA = await one("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'Rival A', '111', 'IN') returning id", [ids.orgA, ids.clientA]);
  ids.compB = await one("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'Rival B', '222', 'IN') returning id", [ids.orgB, ids.clientB]);
  ids.adB = await one("insert into competitor_ads (org_id, competitor_id, ad_id, page_id, page_name, delivery_start_ms, snapshot_url, source) values ($1, $2, 'ad-b-1', '222', 'Rival B', 1, 'https://example.test/b', 'manual') returning id", [ids.orgB, ids.compB]);
  await owner.query("insert into ad_scores (org_id, competitor_ad_id, longevity, hook_repetition, fit, fit_rating) values ($1, $2, 10, 5, 20, 2)", [ids.orgB, ids.adB]);
});

afterAll(async () => {
  await ownerPool().end();
});

describe("research reads are scoped to the org", () => {
  it("agency owner A cannot read Agency B competitors, ads or scores", async () => {
    const counts = await withUser(ids.ownerA, async (c) => ({
      competitors: (await c.query("select id from competitors where org_id = $1", [ids.orgB])).rowCount,
      ads: (await c.query("select id from competitor_ads where org_id = $1", [ids.orgB])).rowCount,
      scores: (await c.query("select id from ad_scores where org_id = $1", [ids.orgB])).rowCount,
    }));
    expect(counts).toEqual({ competitors: 0, ads: 0, scores: 0 });
  });

  it("agency owner A sees their own competitor (positive control)", async () => {
    const rows = await withUser(ids.ownerA, (c) => c.query("select id from competitors").then((r) => r.rows));
    expect(rows.map((r) => r.id)).toEqual([ids.compA]);
  });

  it("with no user set, research is not visible", async () => {
    const rows = await withUser(null, (c) => c.query("select id from competitor_ads").then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });

  it("a client user sees no research for their own client", async () => {
    await ownerPool().query("insert into users (email) values ('viewer-a@research.test') on conflict do nothing");
    const viewer = (await ownerPool().query("select id from users where email = 'viewer-a@research.test'")).rows[0].id;
    await ownerPool().query("insert into memberships (org_id, user_id, role, client_id) values ($1, $2, 'client_viewer', $3)", [ids.orgA, viewer, ids.clientA]);
    const rows = await withUser(viewer, (c) => c.query("select id from competitors").then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });
});

describe("research writes are scoped to the org", () => {
  it("agency owner A cannot insert a competitor into Agency B", async () => {
    await expect(withUser(ids.ownerA, (c) =>
      c.query("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'X', '999', 'IN')", [ids.orgB, ids.clientB]))).rejects.toThrow();
  });

  it("agency owner A cannot update or delete Agency B competitor ads", async () => {
    const upd = await withUser(ids.ownerA, (c) => c.query("update competitor_ads set link_title = 'hacked' where org_id = $1", [ids.orgB]));
    const del = await withUser(ids.ownerA, (c) => c.query("delete from competitor_ads where org_id = $1", [ids.orgB]));
    expect(upd.rowCount).toBe(0);
    expect(del.rowCount).toBe(0);
  });

  it("agency owner A cannot attach a score to Agency B's ad", async () => {
    await expect(withUser(ids.ownerA, (c) =>
      c.query("insert into ad_scores (org_id, competitor_ad_id, longevity, hook_repetition, fit, fit_rating) values ($1, $2, 1, 1, 1, 1)", [ids.orgA, ids.adB]))).rejects.toThrow();
  });

  it("owner B cannot tag an ad in Agency A", async () => {
    const adA = await withUser(ids.ownerA, (c) => c.query("insert into competitor_ads (org_id, competitor_id, ad_id, page_id, page_name, delivery_start_ms, snapshot_url, source) values ($1, $2, 'ad-a-1', '111', 'Rival A', 1, 'https://example.test/a', 'manual') returning id", [ids.orgA, ids.compA]).then((r) => r.rows[0].id));
    await expect(withUser(ids.ownerB, (c) =>
      c.query("insert into ad_tags (org_id, competitor_ad_id, cache_key, prompt_version, tag) values ($1, $2, 'k', 'tag-v1', '{}')", [ids.orgB, adA]))).rejects.toThrow();
  });

  it("the total score is computed in the database", async () => {
    const row = await withUser(ids.ownerB, (c) => c.query("select total from ad_scores").then((r) => r.rows[0]));
    expect(Number(row.total)).toBe(35);
  });
});

describe("references stay inside one org (database constraint)", () => {
  it("a competitor cannot point at another agency's client, even as its own owner", async () => {
    await expect(withUser(ids.ownerA, (c) =>
      c.query("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'Cross', '777', 'IN')", [ids.orgA, ids.clientB]))).rejects.toThrow();
  });
});
