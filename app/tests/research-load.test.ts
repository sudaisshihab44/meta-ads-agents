import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { agencyContextFor, listCompetitors } from "../lib/research/load";
import { ownerPool } from "../lib/db/owner";

// The sign-in path: a signed-in user resolves to an agency org; clients and strangers get nothing.
const ids: Record<string, string> = {};

beforeAll(async () => {
  const owner = ownerPool();
  await owner.query("truncate ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0].id as string;
  ids.orgA = await one("insert into orgs (name) values ('Agency A') returning id", []);
  ids.orgB = await one("insert into orgs (name) values ('Agency B') returning id", []);
  ids.ownerA = await one("insert into users (email) values ('owner-a@load.test') returning id", []);
  ids.viewerA = await one("insert into users (email) values ('viewer-a@load.test') returning id", []);
  ids.ownerB = await one("insert into users (email) values ('owner-b@load.test') returning id", []);
  ids.stranger = await one("insert into users (email) values ('stranger@load.test') returning id", []);
  ids.clientA = await one("insert into clients (org_id, name) values ($1, 'Client A') returning id", [ids.orgA]);
  ids.clientB = await one("insert into clients (org_id, name) values ($1, 'Client B') returning id", [ids.orgB]);
  await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner'), ($3, $4, 'owner')", [ids.orgA, ids.ownerA, ids.orgB, ids.ownerB]);
  await owner.query("insert into memberships (org_id, user_id, role, client_id) values ($1, $2, 'client_viewer', $3)", [ids.orgA, ids.viewerA, ids.clientA]);
  await owner.query("insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, 'Rival A', '111', 'IN'), ($3, $4, 'Rival B', '222', 'IN')",
    [ids.orgA, ids.clientA, ids.orgB, ids.clientB]);
});

afterAll(async () => {
  await ownerPool().end();
});

describe("agency context", () => {
  it("an agency owner resolves to their own org", async () => {
    expect(await agencyContextFor(ids.ownerA)).toEqual({ orgId: ids.orgA, role: "owner" });
  });

  it("a client viewer resolves to no agency context", async () => {
    expect(await agencyContextFor(ids.viewerA)).toBeNull();
  });

  it("a user with no membership resolves to no agency context", async () => {
    expect(await agencyContextFor(ids.stranger)).toBeNull();
  });
});

describe("competitor listing for a signed-in user", () => {
  it("an agency owner sees only their own org's competitors", async () => {
    const rows = await listCompetitors(ids.ownerA);
    expect(rows.map((r) => r.name)).toEqual(["Rival A"]);
  });

  it("a client viewer sees no competitors", async () => {
    expect(await listCompetitors(ids.viewerA)).toEqual([]);
  });

  it("a stranger sees no competitors", async () => {
    expect(await listCompetitors(ids.stranger)).toEqual([]);
  });
});
