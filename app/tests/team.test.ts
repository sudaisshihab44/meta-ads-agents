import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ownerPool } from "../lib/db/owner";
import { withUser } from "../lib/db/tenant";
import { getBusiness, switchBusiness } from "../lib/profit/store";
import { agencyContextFor } from "../lib/research/load";
import { addCompetitor, addPastedAds, listCompetitorOverviews, listLongestAds } from "../lib/research/manage";
import { acceptInvite, cancelInvite, changeRole, createInvite, inviteInfo, listInvites, listPeople, removePerson } from "../lib/team/store";

const ids: Record<string, string> = {};
const NEW = { id: "11111111-1111-4111-8111-111111111111", email: "New.Person@team.test" };

beforeEach(async () => {
  const owner = ownerPool();
  await owner.query("truncate invites, unit_economics, ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[] = []) => (await owner.query(sql, params)).rows[0].id as string;
  for (const org of ["A", "B"]) {
    ids[`org${org}`] = await one("insert into orgs (name) values ($1) returning id", [`Team ${org}`]);
    ids[`shop${org}`] = await one("insert into clients (org_id, name, created_at) values ($1, $2, now() - interval '1 day') returning id", [ids[`org${org}`], `Shop ${org}`]);
  }
  ids.spareA = await one("insert into clients (org_id, name) values ($1, 'Spare A') returning id", [ids.orgA]);
  for (const [key, org, role] of [["ownerA", "A", "owner"], ["managerA", "A", "manager"], ["memberA", "A", "analyst"], ["ownerB", "B", "owner"]]) {
    ids[key] = await one("insert into users (email) values ($1) returning id", [`${key.toLowerCase()}@team.test`]);
    await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, $3)", [ids[`org${org}`], ids[key], role]);
  }
});
afterAll(async () => { await ownerPool().end(); });

const invite = async (by = ids.ownerA, email = NEW.email, role = "analyst") => {
  const r = await createInvite(by, { email, role });
  if (!r.ok) throw new Error(r.message);
  return r.token;
};

describe("the business in use", () => {
  it("is the oldest until someone switches, and the switch is for that team only", async () => {
    expect((await getBusiness(ids.memberA))?.name).toBe("Shop A");
    expect(await switchBusiness(ids.managerA, ids.spareA)).toEqual({ ok: true });
    expect((await getBusiness(ids.memberA))?.name).toBe("Spare A");
    expect((await getBusiness(ids.ownerB))?.name).toBe("Shop B");
    expect(await switchBusiness(ids.ownerA, ids.shopA)).toEqual({ ok: true });
    expect((await getBusiness(ids.ownerA))?.name).toBe("Shop A");
  });
  it("cannot be switched by a member, or to another team's business", async () => {
    expect(await switchBusiness(ids.memberA, ids.spareA)).toMatchObject({ ok: false });
    expect(await switchBusiness(ids.ownerA, ids.shopB)).toMatchObject({ ok: false });
    expect((await getBusiness(ids.ownerA))?.name).toBe("Shop A");
  });
  it("keeps the other business's competitors off its pages", async () => {
    for (const [shop, page] of [[ids.shopA, "123456789"], [ids.spareA, "987654321"]]) {
      const r = await addCompetitor(ids.ownerA, { clientId: shop, name: `Rival ${page}`, page, country: "IN" });
      if (!r.ok) throw new Error(r.message);
      expect(await addPastedAds(ids.ownerA, { competitorId: r.id, text: `Words ${page}`, fallbackDate: "2026-12-01" })).toMatchObject({ ok: true });
    }
    expect((await listCompetitorOverviews(ids.ownerA, ids.shopA)).map((c) => c.name)).toEqual(["Rival 123456789"]);
    expect((await listLongestAds(ids.ownerA, 5, ids.shopA)).map((a) => a.competitor)).toEqual(["Rival 123456789"]);
  });
});

describe("an invitation link", () => {
  it("lets that person in once, with the chosen role", async () => {
    const token = await invite(ids.ownerA, NEW.email, "manager");
    expect(await inviteInfo(token)).toEqual({ business: "Team A", email: "new.person@team.test", role: "manager" });
    expect(await agencyContextFor(NEW.id)).toBeNull();
    expect(await acceptInvite(NEW, token)).toBe("joined");
    expect(await agencyContextFor(NEW.id)).toEqual({ orgId: ids.orgA, role: "manager" });
    expect((await getBusiness(NEW.id))?.name).toBe("Shop A");
    expect(await acceptInvite({ id: "22222222-2222-4222-8222-222222222222", email: NEW.email }, token)).toBe("ended");
    expect(await inviteInfo(token)).toBeNull();
  });
  it("is refused for another email, a wrong link, and someone signed out", async () => {
    const token = await invite();
    expect(await acceptInvite({ ...NEW, email: "other@team.test" }, token)).toBe("other-email");
    expect(await acceptInvite(NEW, "made-up")).toBe("ended");
    const nobody = await withUser(null, async (c) => (await c.query("select app_accept_invite(repeat('a', 64), 'x@y.zz') as r")).rows[0].r);
    expect(nobody).toBe("signed-out");
    expect(await agencyContextFor(NEW.id)).toBeNull();
  });
  it("ends after 7 days, when cancelled, and when a newer one is made", async () => {
    const first = await invite();
    const second = await invite();
    expect(await acceptInvite(NEW, first)).toBe("ended");
    await ownerPool().query("update invites set expires_at = now() - interval '1 minute'");
    expect(await acceptInvite(NEW, second)).toBe("ended");
    const third = await invite();
    const [open] = await listInvites(ids.ownerA);
    expect(open.expiresMs).toBeGreaterThan(Date.now() + 6.9 * 86_400_000);
    expect(await cancelInvite(ids.ownerA, open.id)).toEqual({ ok: true });
    expect(await acceptInvite(NEW, third)).toBe("ended");
  });
  it("lets only one of two people in at the same moment, and one person into one team", async () => {
    const a = await invite(), b = await invite(ids.ownerB);
    expect((await Promise.all([acceptInvite(NEW, a), acceptInvite(NEW, b)])).sort()).toEqual(["already", "joined"]);
    expect((await ownerPool().query("select 1 from memberships where user_id = $1", [NEW.id])).rowCount).toBe(1);
  });
  it("is never stored in a readable form", async () => {
    const token = await invite();
    expect(JSON.stringify((await ownerPool().query("select * from invites")).rows)).not.toContain(token);
  });
  it("can only be made, seen or cancelled by an owner of that team", async () => {
    for (const who of [ids.managerA, ids.memberA]) expect(await createInvite(who, { email: NEW.email, role: "owner" })).toMatchObject({ ok: false });
    await invite();
    const [open] = await listInvites(ids.ownerA);
    for (const who of [ids.managerA, ids.memberA, ids.ownerB]) {
      expect(await listInvites(who)).toEqual([]);
      expect(await cancelInvite(who, open.id)).toMatchObject({ ok: false });
    }
    // Even past the app's own checks, the database refuses.
    await expect(withUser(ids.managerA, (c) => c.query("insert into invites (org_id, email, role, token_hash, invited_by) values ($1, 'a@b.cc', 'owner', repeat('b', 64), $2)", [ids.orgA, ids.managerA]))).rejects.toThrow(/row-level security/);
  });
  it("needs a real email, a known role and someone not on the team", async () => {
    for (const input of [{ email: "nope", role: "analyst" }, { email: NEW.email, role: "client_admin" }, { email: "MemberA@team.test", role: "analyst" }]) expect(await createInvite(ids.ownerA, input)).toMatchObject({ ok: false });
  });
});

describe("people", () => {
  it("are listed for their own team only, and emails stay inside it", async () => {
    expect((await listPeople(ids.memberA)).map((p) => p.role)).toEqual(["owner", "manager", "analyst"]);
    expect((await listPeople(ids.ownerB)).map((p) => p.email)).toEqual(["ownerb@team.test"]);
    expect((await withUser(ids.ownerB, (c) => c.query("select email from users"))).rows).toEqual([{ email: "ownerb@team.test" }]);
    expect((await withUser(null, (c) => c.query("select email from users"))).rowCount).toBe(0);
  });
  it("can be changed and removed by an owner, and lose access at once", async () => {
    expect(await changeRole(ids.ownerA, ids.memberA, "manager")).toEqual({ ok: true });
    expect((await agencyContextFor(ids.memberA))?.role).toBe("manager");
    expect(await removePerson(ids.ownerA, ids.memberA)).toEqual({ ok: true });
    expect(await agencyContextFor(ids.memberA)).toBeNull();
    expect(await getBusiness(ids.memberA)).toBeNull();
  });
  it("cannot be changed by others, and never by themselves", async () => {
    for (const who of [ids.managerA, ids.memberA, ids.ownerB]) {
      expect(await changeRole(who, ids.ownerA, "analyst")).toMatchObject({ ok: false });
      expect(await removePerson(who, ids.managerA)).toMatchObject({ ok: false });
    }
    expect(await removePerson(ids.ownerA, ids.ownerA)).toMatchObject({ ok: false });
    expect(await changeRole(ids.ownerA, ids.ownerA, "analyst")).toMatchObject({ ok: false });
    expect(await listPeople(ids.ownerA)).toHaveLength(3);
  });
  it("always leaves an owner, even when two owners remove each other together", async () => {
    await changeRole(ids.ownerA, ids.managerA, "owner");
    await Promise.all([removePerson(ids.ownerA, ids.managerA), removePerson(ids.managerA, ids.ownerA)]);
    const { rows } = await ownerPool().query("select count(*)::int as n from memberships where org_id = $1 and role = 'owner'", [ids.orgA]);
    expect(rows[0].n).toBe(1);
  });
});
