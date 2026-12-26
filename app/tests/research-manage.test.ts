import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ownerPool } from "../lib/db/owner";
import { addClient, addCompetitor, addPastedAds, deleteClient, deleteCompetitor, getCompetitor, listAds, listClients, removeAd, renameClient, updateCompetitor } from "../lib/research/manage";

const ids: Record<string, string> = {};
const NOW = Date.UTC(2026, 11, 26);
const page = "619181354927737";

beforeEach(async () => {
  const owner = ownerPool();
  await owner.query("truncate ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[] = []) => (await owner.query(sql, params)).rows[0].id as string;
  for (const org of ["A", "B"]) {
    ids[`org${org}`] = await one("insert into orgs (name) values ($1) returning id", [`Agency ${org}`]);
    ids[`client${org}`] = await one("insert into clients (org_id, name) values ($1, $2) returning id", [ids[`org${org}`], `Client ${org}`]);
  }
  for (const [key, org, role] of [["ownerA", "A", "owner"], ["analystA", "A", "analyst"], ["ownerB", "B", "owner"]]) {
    ids[key] = await one("insert into users (email) values ($1) returning id", [`${key}@manage.test`]);
    await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, $3)", [ids[`org${org}`], ids[key], role]);
  }
  ids.viewerA = await one("insert into users (email) values ('viewer@manage.test') returning id");
  await owner.query("insert into memberships (org_id, user_id, role, client_id) values ($1, $2, 'client_viewer', $3)", [ids.orgA, ids.viewerA, ids.clientA]);
});
afterAll(async () => { await ownerPool().end(); });

const competitor = (user: string, clientId: string) => addCompetitor(user, { clientId, name: "Rival", page, country: "IN" });
async function savedCompetitor() {
  const result = await competitor(ids.ownerA, ids.clientA);
  if (!result.ok) throw new Error(result.message);
  return result.id;
}

describe("clients", () => {
  it("an owner adds one, and only their agency sees it", async () => {
    expect(await addClient(ids.ownerA, { name: " Bakery " })).toEqual({ ok: true });
    expect((await listClients(ids.ownerA)).map((c) => c.name)).toEqual(["Bakery", "Client A"]);
    expect((await listClients(ids.ownerB)).map((c) => c.name)).toEqual(["Client B"]);
  });
  it("refuses blanks, repeats, analysts and client users", async () => {
    for (const [user, name] of [[ids.ownerA, " "], [ids.ownerA, "client a"], [ids.analystA, "X"], [ids.viewerA, "X"]]) {
      expect((await addClient(user, { name })).ok).toBe(false);
    }
    expect(await listClients(ids.viewerA)).toEqual([]);
  });
});

describe("renaming a client", () => {
  it("saves a new name, or a change of capitals", async () => {
    expect(await renameClient(ids.ownerA, { clientId: ids.clientA, name: " CLIENT A " })).toEqual({ ok: true });
    expect((await listClients(ids.ownerA)).map((c) => c.name)).toEqual(["CLIENT A"]);
  });
  it("refuses blanks, a name in use, analysts, client users and outsiders", async () => {
    await addClient(ids.ownerA, { name: "Bakery" });
    for (const [user, name] of [[ids.ownerA, " "], [ids.ownerA, "bakery"], [ids.analystA, "X"], [ids.viewerA, "X"], [ids.ownerB, "X"]]) {
      expect((await renameClient(user, { clientId: ids.clientA, name })).ok).toBe(false);
    }
    expect((await listClients(ids.ownerA)).map((c) => c.name)).toEqual(["Bakery", "Client A"]);
  });
});

describe("editing and deleting a competitor", () => {
  const ad = { text: "Library ID: 1208314251769561\nStarted running on Dec 1, 2026\nHello" };
  const edit = (user: string, competitorId: string, change = {}) => updateCompetitor(user, { competitorId, name: "New name", page, country: "AE", ...change });
  it("changes the name and country, and keeps the ads", async () => {
    const id = await savedCompetitor();
    await addPastedAds(ids.ownerA, { competitorId: id, ...ad }, NOW);
    expect(await edit(ids.ownerA, id)).toEqual({ ok: true });
    expect(await getCompetitor(ids.ownerA, id)).toMatchObject({ name: "New name", country: "AE", pageId: page });
    expect((await ownerPool().query("select page_name from competitor_ads")).rows).toEqual([{ page_name: "New name" }]);
  });
  it("changes the page only while no ads are saved", async () => {
    const id = await savedCompetitor();
    expect(await edit(ids.ownerA, id, { page: "1234567890" })).toEqual({ ok: true });
    await addPastedAds(ids.ownerA, { competitorId: id, ...ad }, NOW);
    expect(await edit(ids.ownerA, id, { page, name: "Other" })).toMatchObject({ ok: false, message: expect.stringContaining("old page") });
    expect(await getCompetitor(ids.ownerA, id)).toMatchObject({ name: "New name", pageId: "1234567890" });
  });
  it("refuses a repeat, bad input, outsiders and client users", async () => {
    const id = await savedCompetitor();
    await addCompetitor(ids.ownerA, { clientId: ids.clientA, name: "Second", page, country: "AE" });
    expect(await edit(ids.ownerA, id)).toMatchObject({ ok: false, message: expect.stringContaining("already") });
    for (const change of [{ name: "" }, { page: "x" }, { country: "ZZ" }]) expect((await edit(ids.ownerA, id, { country: "GB", ...change })).ok).toBe(false);
    for (const user of [ids.ownerB, ids.viewerA]) {
      expect((await edit(user, id, { country: "GB" })).ok).toBe(false);
      expect((await deleteCompetitor(user, { competitorId: id, typedName: "Rival" })).ok).toBe(false);
    }
    expect(await getCompetitor(ids.ownerA, id)).toMatchObject({ name: "Rival", country: "IN" });
  });
  it("deletes it with its ads, only when the name matches", async () => {
    const id = await savedCompetitor();
    await addPastedAds(ids.ownerA, { competitorId: id, ...ad }, NOW);
    expect((await deleteCompetitor(ids.ownerA, { competitorId: id, typedName: "Riv" })).ok).toBe(false);
    expect(await listAds(ids.ownerA, id)).toHaveLength(1);
    expect(await deleteCompetitor(ids.ownerA, { competitorId: id, typedName: "rival" })).toEqual({ ok: true });
    expect((await ownerPool().query("select 1 from competitor_ads union all select 1 from competitors")).rowCount).toBe(0);
    expect(await listClients(ids.ownerA)).toHaveLength(1);
  });
});

describe("deleting a client", () => {
  const count = async (sql: string) => (await ownerPool().query(sql)).rowCount;
  async function filled() {
    const competitorId = await savedCompetitor();
    await addPastedAds(ids.ownerA, { competitorId, text: "Library ID: 1208314251769561\nStarted running on Dec 1, 2026\nHello" }, NOW);
    await ownerPool().query("insert into unit_economics (client_id, org_id, order_value_minor, margin_bp, fulfilment_minor, return_rate_bp, return_cost_minor, ad_tax_bp, agency_fee_minor) values ($1, $2, 1, 1, 1, 1, 1, 1, 1)", [ids.clientA, ids.orgA]);
  }
  it("removes everything saved for it and leaves other clients alone", async () => {
    await filled();
    await ownerPool().query("delete from memberships where role = 'client_viewer'");
    await addClient(ids.ownerA, { name: "Keep" });
    expect(await deleteClient(ids.ownerA, { clientId: ids.clientA, typedName: " client a " })).toEqual({ ok: true });
    expect((await listClients(ids.ownerA)).map((c) => c.name)).toEqual(["Keep"]);
    expect(await listClients(ids.ownerB)).toHaveLength(1);
    for (const table of ["competitors", "competitor_ads", "unit_economics"]) expect(await count(`select 1 from ${table}`)).toBe(0);
  });
  it("changes nothing for a wrong name, an outsider, an analyst or a client user", async () => {
    await filled();
    for (const [user, typedName] of [[ids.ownerA, "Client"], [ids.ownerB, "Client A"], [ids.analystA, "Client A"], [ids.viewerA, "Client A"]]) {
      expect((await deleteClient(user, { clientId: ids.clientA, typedName })).ok).toBe(false);
    }
    expect((await deleteClient(ids.ownerA, { clientId: "x", typedName: "x" })).ok).toBe(false);
    for (const table of ["competitors", "competitor_ads", "unit_economics"]) expect(await count(`select 1 from ${table}`)).toBe(1);
  });
  it("puts everything back if someone still has a login for the client", async () => {
    await filled();
    expect(await deleteClient(ids.ownerA, { clientId: ids.clientA, typedName: "Client A" })).toMatchObject({ ok: false, message: expect.stringContaining("login") });
    expect(await count("select 1 from competitor_ads")).toBe(1);
  });
});

describe("competitors", () => {
  it("an analyst can add one; a repeat is refused", async () => {
    expect((await competitor(ids.analystA, ids.clientA)).ok).toBe(true);
    expect(await competitor(ids.ownerA, ids.clientA)).toMatchObject({ ok: false, message: expect.stringContaining("already") });
  });
  it("cannot be attached to another agency's client, or added by a client user", async () => {
    expect(await competitor(ids.ownerA, ids.clientB)).toMatchObject({ ok: false });
    expect(await competitor(ids.viewerA, ids.clientA)).toMatchObject({ ok: false });
    expect((await ownerPool().query("select 1 from competitors")).rowCount).toBe(0);
  });
});

describe("pasted ads", () => {
  const text = "Library ID: 1208314251769561\nStarted running on Dec 1, 2026\nHello";
  it("saves once, and pasting again updates instead of duplicating", async () => {
    const competitorId = await savedCompetitor();
    expect(await addPastedAds(ids.ownerA, { competitorId, text }, NOW)).toEqual({ ok: true, added: 1, updated: 0 });
    expect(await addPastedAds(ids.ownerA, { competitorId, text: `${text} again` }, NOW)).toEqual({ ok: true, added: 0, updated: 1 });
    expect((await listAds(ids.ownerA, competitorId)).map((a) => a.bodyText)).toEqual(["Hello again"]);
  });
  it("another agency can neither see, add to, nor remove from it", async () => {
    const competitorId = await savedCompetitor();
    await addPastedAds(ids.ownerA, { competitorId, text }, NOW);
    const [ad] = await listAds(ids.ownerA, competitorId);
    expect(await getCompetitor(ids.ownerB, competitorId)).toBeNull();
    expect(await listAds(ids.ownerB, competitorId)).toEqual([]);
    expect((await addPastedAds(ids.ownerB, { competitorId, text }, NOW)).ok).toBe(false);
    expect((await removeAd(ids.ownerB, ad.id)).ok).toBe(false);
    expect(await listAds(ids.ownerA, competitorId)).toHaveLength(1);
    expect(await removeAd(ids.ownerA, ad.id)).toEqual({ ok: true });
    expect(await listAds(ids.ownerA, competitorId)).toEqual([]);
  });
  it("saves nothing if one ad already belongs to another competitor", async () => {
    const first = await savedCompetitor();
    await addPastedAds(ids.ownerA, { competitorId: first, text }, NOW);
    const second = await addCompetitor(ids.ownerA, { clientId: ids.clientA, name: "Rival", page, country: "AE" });
    if (!second.ok) throw new Error(second.message);
    const mixed = `New one\nStarted running on Dec 1, 2026\n---\n${text}`;
    expect((await addPastedAds(ids.ownerA, { competitorId: second.id, text: mixed }, NOW)).ok).toBe(false);
    expect(await listAds(ids.ownerA, second.id)).toEqual([]);
    expect(await listAds(ids.ownerA, first)).toHaveLength(1);
  });
  it("treats malformed IDs as not found", async () => {
    expect(await getCompetitor(ids.ownerA, "not-an-id")).toBeNull();
    expect((await removeAd(ids.ownerA, "x")).ok).toBe(false);
  });
});
