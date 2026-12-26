import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ownerPool } from "../lib/db/owner";
import { withUser } from "../lib/db/tenant";

// Fixture: two agencies (A and B), each with a client. Org A also has an analyst and a client viewer.
// These tests run as the restricted app role. Each cross-tenant case must fail.

const ids: Record<string, string> = {};

beforeAll(async () => {
  const owner = ownerPool();
  await owner.query("truncate audit_log, memberships, clients, orgs, users restart identity cascade");
  const u = async (email: string) =>
    (await owner.query("insert into users (email) values ($1) returning id", [email])).rows[0].id as string;
  const o = async (name: string) =>
    (await owner.query("insert into orgs (name) values ($1) returning id", [name])).rows[0].id as string;
  const c = async (org: string, name: string) =>
    (await owner.query("insert into clients (org_id, name) values ($1, $2) returning id", [org, name])).rows[0].id as string;

  ids.orgA = await o("Agency A");
  ids.orgB = await o("Agency B");
  ids.ownerA = await u("owner-a@test.local");
  ids.analystA = await u("analyst-a@test.local");
  ids.ownerB = await u("owner-b@test.local");
  ids.clientViewerA = await u("viewer-a1@test.local");
  ids.clientA1 = await c(ids.orgA, "Client A1");
  ids.clientA2 = await c(ids.orgA, "Client A2");
  ids.clientB1 = await c(ids.orgB, "Client B1");

  await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'analyst'), ($4, $5, 'owner')",
    [ids.orgA, ids.ownerA, ids.analystA, ids.orgB, ids.ownerB]);
  await owner.query("insert into memberships (org_id, user_id, role, client_id) values ($1, $2, 'client_viewer', $3)",
    [ids.orgA, ids.clientViewerA, ids.clientA1]);
  await owner.query("insert into audit_log (org_id, actor_user_id, action) values ($1, $2, 'seed'), ($3, $4, 'seed')",
    [ids.orgA, ids.ownerA, ids.orgB, ids.ownerB]);
});

afterAll(async () => {
  await ownerPool().end();
});

describe("cross-tenant reads", () => {
  it("agency owner A cannot read Agency B clients", async () => {
    const rows = await withUser(ids.ownerA, (c) =>
      c.query("select id from clients where org_id = $1", [ids.orgB]).then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });

  it("agency owner A cannot read Agency B org row", async () => {
    const rows = await withUser(ids.ownerA, (c) =>
      c.query("select id from orgs where id = $1", [ids.orgB]).then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });

  it("agency owner A cannot read Client B1 by id", async () => {
    const rows = await withUser(ids.ownerA, (c) =>
      c.query("select id from clients where id = $1", [ids.clientB1]).then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });

  it("with no user set, nothing is visible", async () => {
    const rows = await withUser(null, (c) =>
      c.query("select id from clients").then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });

  it("agency owner A sees both Agency A clients (positive control)", async () => {
    const rows = await withUser(ids.ownerA, (c) =>
      c.query("select id from clients where org_id = $1", [ids.orgA]).then((r) => r.rows));
    expect(rows).toHaveLength(2);
  });

  it("client viewer sees only their own client", async () => {
    const rows = await withUser(ids.clientViewerA, (c) =>
      c.query("select id from clients").then((r) => r.rows));
    expect(rows.map((r) => r.id)).toEqual([ids.clientA1]);
  });
});

describe("cross-tenant writes", () => {
  it("owner A cannot insert a client into Agency B", async () => {
    await expect(withUser(ids.ownerA, (c) =>
      c.query("insert into clients (org_id, name) values ($1, 'Intruder')", [ids.orgB]))).rejects.toThrow();
  });

  it("owner A cannot update Client B1", async () => {
    const result = await withUser(ids.ownerA, (c) =>
      c.query("update clients set name = 'Changed' where id = $1", [ids.clientB1]));
    expect(result.rowCount).toBe(0);
  });

  it("owner A cannot delete Client B1", async () => {
    const result = await withUser(ids.ownerA, (c) =>
      c.query("delete from clients where id = $1", [ids.clientB1]));
    expect(result.rowCount).toBe(0);
  });

  it("owner B cannot add themselves to Agency A", async () => {
    await expect(withUser(ids.ownerB, (c) =>
      c.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner')", [ids.orgA, ids.ownerB]))).rejects.toThrow();
  });
});

describe("roles inside a tenant", () => {
  it("analyst cannot insert a client", async () => {
    await expect(withUser(ids.analystA, (c) =>
      c.query("insert into clients (org_id, name) values ($1, 'Nope')", [ids.orgA]))).rejects.toThrow();
  });

  it("analyst cannot grant membership", async () => {
    await expect(withUser(ids.analystA, (c) =>
      c.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner')", [ids.orgA, ids.analystA]))).rejects.toThrow();
  });

  it("client viewer cannot read the agency org's audit log", async () => {
    const rows = await withUser(ids.clientViewerA, (c) =>
      c.query("select id from audit_log").then((r) => r.rows));
    expect(rows).toHaveLength(0);
  });
});

describe("audit log is append-only", () => {
  it("owner A cannot update or delete an audit row, even in their own org", async () => {
    await expect(withUser(ids.ownerA, (c) =>
      c.query("update audit_log set action = 'edited' where org_id = $1", [ids.orgA]))).rejects.toThrow();
    await expect(withUser(ids.ownerA, (c) =>
      c.query("delete from audit_log where org_id = $1", [ids.orgA]))).rejects.toThrow();
  });

  it("owner A cannot write an audit row into Agency B", async () => {
    await expect(withUser(ids.ownerA, (c) =>
      c.query("insert into audit_log (org_id, action) values ($1, 'forged')", [ids.orgB]))).rejects.toThrow();
  });
});
