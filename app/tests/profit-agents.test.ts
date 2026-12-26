import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { enabledCapabilities, setCapability } from "../lib/agents/store";
import { ownerPool } from "../lib/db/owner";
import { withUser } from "../lib/db/tenant";
import type { OrderEconomics } from "../lib/profit/engine";
import { getClientOverview, listClientOverviews, saveEconomics } from "../lib/profit/store";

const ids: Record<string, string> = {};
const E: OrderEconomics = { orderValueMinor: 100_000, marginBp: 6000, fulfilmentMinor: 10_000, returnRateBp: 1000, returnCostMinor: 5_000, adTaxBp: 1800, agencyFeeMinor: 0 };

beforeEach(async () => {
  const owner = ownerPool();
  await owner.query("truncate unit_economics, capability_settings, ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0].id as string;
  for (const org of ["A", "B"]) {
    ids[`org${org}`] = await one("insert into orgs (name) values ($1) returning id", [org]);
    ids[`client${org}`] = await one("insert into clients (org_id, name) values ($1, $2) returning id", [ids[`org${org}`], `Client ${org}`]);
  }
  for (const [key, org, role, client] of [["ownerA", "A", "owner", null], ["analystA", "A", "analyst", null], ["ownerB", "B", "owner", null], ["viewerA", "A", "client_viewer", "clientA"]] as const) {
    ids[key] = await one("insert into users (email) values ($1) returning id", [`${key}@profit.test`]);
    await owner.query("insert into memberships (org_id, user_id, role, client_id) values ($1, $2, $3, $4)", [ids[`org${org}`], ids[key], role, client ? ids[client] : null]);
  }
});
afterAll(async () => { await ownerPool().end(); });

describe("profit numbers", () => {
  it("save, update and read back for the owner", async () => {
    expect(await saveEconomics(ids.ownerA, ids.clientA, E)).toEqual({ ok: true });
    expect(await saveEconomics(ids.ownerA, ids.clientA, { ...E, marginBp: 5000 })).toEqual({ ok: true });
    expect((await getClientOverview(ids.ownerA, ids.clientA))?.economics).toEqual({ ...E, marginBp: 5000 });
  });
  it("stay private to the agency, and only owners and managers change them", async () => {
    await saveEconomics(ids.ownerA, ids.clientA, E);
    expect(await getClientOverview(ids.ownerB, ids.clientA)).toBeNull();
    expect(await listClientOverviews(ids.viewerA)).toEqual([]);
    for (const user of [ids.ownerB, ids.analystA, ids.viewerA]) expect((await saveEconomics(user, ids.clientA, { ...E, marginBp: 1 })).ok).toBe(false);
    expect((await getClientOverview(ids.analystA, ids.clientA))?.economics).toEqual(E);
  });
  it("the database itself refuses a cross-agency or analyst write", async () => {
    const sql = "insert into unit_economics (client_id, org_id, order_value_minor, margin_bp, fulfilment_minor, return_rate_bp, return_cost_minor, ad_tax_bp, agency_fee_minor) values ($1, $2, 1, 1, 1, 1, 1, 1, 1)";
    await expect(withUser(ids.analystA, (c) => c.query(sql, [ids.clientA, ids.orgA]))).rejects.toThrow(/row-level security/);
    await expect(withUser(ids.ownerB, (c) => c.query(sql, [ids.clientA, ids.orgA]))).rejects.toThrow(/row-level security/);
    await expect(withUser(ids.ownerB, (c) => c.query(sql, [ids.clientA, ids.orgB]))).rejects.toThrow(/foreign key/);
  });
});

describe("agent settings", () => {
  it("turning one off affects only that agency", async () => {
    expect((await enabledCapabilities(ids.ownerA)).size).toBe(22); // 25 minus 3 that need the image tool
    expect(await setCapability(ids.ownerA, "meta-plan", false)).toEqual({ ok: true });
    expect((await enabledCapabilities(ids.analystA)).has("meta-plan")).toBe(false);
    expect((await enabledCapabilities(ids.ownerB)).has("meta-plan")).toBe(true);
  });
  it("refuses analysts, client users, unknown names and items missing a tool", async () => {
    for (const [user, id] of [[ids.analystA, "meta-plan"], [ids.viewerA, "meta-plan"], [ids.ownerA, "nope"], [ids.ownerA, "meta-generate"]]) {
      expect((await setCapability(user, id, true)).ok).toBe(false);
    }
  });
});
