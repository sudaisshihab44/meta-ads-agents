import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ownerPool } from "../lib/db/owner";
import { withUser } from "../lib/db/tenant";
import { metaConfig } from "../lib/meta/config";
import { availableAccounts, connect, disconnect, getConnection, linkAccount, listLinkedAccounts, readSaved, syncClient } from "../lib/meta/store";
import { FAKE, startFakeMeta } from "./fake-meta";

const ids: Record<string, string> = {};
let meta: Awaited<ReturnType<typeof startFakeMeta>>;

beforeAll(async () => {
  meta = await startFakeMeta();
  Object.assign(process.env, { META_TEST_URL: meta.url, META_APP_ID: FAKE.appId, META_APP_SECRET: FAKE.appSecret, META_LOGIN_CONFIG_ID: FAKE.configId, TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64") });
});
beforeEach(async () => {
  Object.assign(meta, { permissions: ["ads_read", "public_profile"], failWith: null, refuseRevoke: false });
  meta.calls.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  const owner = ownerPool();
  await owner.query("truncate insights_daily, meta_campaigns, ad_accounts, meta_connections, unit_economics, capability_settings, ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0].id as string;
  for (const org of ["A", "B"]) {
    ids[`org${org}`] = await one("insert into orgs (name) values ($1) returning id", [org]);
    for (const n of [1, 2]) ids[`client${org}${n}`] = await one("insert into clients (org_id, name) values ($1, $2) returning id", [ids[`org${org}`], `Client ${org}${n}`]);
  }
  for (const [key, org, role, client] of [["ownerA", "A", "owner", null], ["analystA", "A", "analyst", null], ["ownerB", "B", "owner", null], ["viewerA", "A", "client_viewer", "clientA1"]] as const) {
    ids[key] = await one("insert into users (email) values ($1) returning id", [`${key}@meta.test`]);
    await owner.query("insert into memberships (org_id, user_id, role, client_id) values ($1, $2, $3, $4)", [ids[`org${org}`], ids[key], role, client ? ids[client] : null]);
  }
});
afterAll(async () => { await meta.stop(); await ownerPool().end(); });

const login = () => connect(ids.ownerA, metaConfig()!, "ONE-TIME");

describe("connecting", () => {
  it("stores the key encrypted, never as text", async () => {
    expect(await login()).toEqual({ access: "ok" });
    const { rows } = await ownerPool().query("select * from meta_connections");
    expect(JSON.stringify(rows)).not.toContain(FAKE.token);
    expect(await getConnection(ids.ownerA)).toMatchObject({ name: "Test Person", needsReconnect: false });
  });
  it("throws away a login that could change ads, and gives the access back", async () => {
    meta.permissions = ["ads_read", "ads_management", "public_profile"];
    expect(await login()).toEqual({ access: "too-much", extra: ["ads_management"] });
    expect(await getConnection(ids.ownerA)).toBeNull();
    expect(meta.calls.at(-1)).toEqual({ method: "DELETE", path: "me/permissions" });
  });
  it("refuses a bad code without leaking the key in the error", async () => {
    const error = await connect(ids.ownerA, metaConfig()!, "WRONG").catch((e: Error) => e);
    expect(String(error)).toMatch(/status 400, code 100/);
    expect(String(error)).not.toMatch(/TOKEN|secret|http/i);
  });
  it("only owners and managers can connect, and other people cannot see the stored key", async () => {
    await expect(connect(ids.analystA, metaConfig()!, "ONE-TIME")).rejects.toThrow(/owner or manager/);
    await login();
    for (const user of [ids.analystA, ids.viewerA, ids.ownerB]) {
      expect((await withUser(user, (c) => c.query("select * from meta_connections"))).rowCount).toBe(0);
    }
  });
});

describe("loading results", () => {
  it("reads every page, only ever with GET, and saves matching figures", async () => {
    await login();
    meta.calls.length = 0;
    expect(await linkAccount(ids.ownerA, ids.clientA1, "501")).toEqual({ ok: true });
    expect(new Set(meta.calls.map((c) => c.method))).toEqual(new Set(["GET"]));
    const { campaigns, days } = await readSaved(ids.ownerA, ids.clientA1);
    expect(campaigns.map((c) => c.id).sort()).toEqual(["c1", "c2", "c3", "gone"]);
    expect(campaigns.find((c) => c.id === "c2")?.daily).toBe(60_000);
    expect(days.filter((d) => d.campaign === "c1")).toHaveLength(30);
    expect(days.find((d) => d.campaign === "c1")).toMatchObject({ spend: 100_050, purchases: 4, value: 400_000, clicks: 120 });
  });
  it("loading again replaces the rows instead of doubling them", async () => {
    await login();
    await linkAccount(ids.ownerA, ids.clientA1, "501");
    const before = (await readSaved(ids.ownerA, ids.clientA1)).days.length;
    await Promise.all([syncClient(ids.ownerA, ids.clientA1), syncClient(ids.ownerA, ids.clientA1)]);
    expect((await readSaved(ids.ownerA, ids.clientA1)).days).toHaveLength(before);
  });
  it("keeps the old figures when Meta fails, and says when to log in again", async () => {
    await login();
    await linkAccount(ids.ownerA, ids.clientA1, "501");
    meta.failWith = { status: 400, code: 17 };
    expect(await syncClient(ids.ownerA, ids.clientA1)).toMatchObject({ ok: false, message: expect.stringContaining("busy") });
    expect((await getConnection(ids.ownerA))?.needsReconnect).toBe(false);
    meta.failWith = { status: 400, code: 190 };
    expect((await syncClient(ids.ownerA, ids.clientA1)).ok).toBe(false);
    expect((await getConnection(ids.ownerA))?.needsReconnect).toBe(true);
    expect((await readSaved(ids.ownerA, ids.clientA1)).days.length).toBeGreaterThan(0);
    expect((await listLinkedAccounts(ids.ownerA))[0].error).toContain("Connect again");
  });
  it("refuses accounts that are not on the list, already used, or for another agency's client", async () => {
    await login();
    expect(await linkAccount(ids.ownerA, ids.clientA1, "999")).toMatchObject({ ok: false });
    await linkAccount(ids.ownerA, ids.clientA1, "501");
    expect(await linkAccount(ids.ownerA, ids.clientA2, "501")).toMatchObject({ ok: false, message: expect.stringContaining("Another business") });
    expect(await linkAccount(ids.ownerA, ids.clientB1, "502")).toMatchObject({ ok: false });
    expect(await linkAccount(ids.analystA, ids.clientA2, "502")).toMatchObject({ ok: false });
  });
  it("changing the account removes the old account's figures", async () => {
    await login();
    await linkAccount(ids.ownerA, ids.clientA1, "501");
    await linkAccount(ids.ownerA, ids.clientA1, "502");
    const accounts = await listLinkedAccounts(ids.ownerA);
    expect(accounts).toMatchObject([{ accountId: "502", currency: "JPY" }]);
    expect((await readSaved(ids.ownerA, ids.clientA1)).campaigns.find((c) => c.id === "c1")?.daily).toBe(15_000_000);
  });
  it("results are visible to the agency only", async () => {
    await login();
    await linkAccount(ids.ownerA, ids.clientA1, "501");
    expect((await readSaved(ids.analystA, ids.clientA1)).days.length).toBeGreaterThan(0);
    for (const user of [ids.ownerB, ids.viewerA]) {
      expect(await readSaved(user, ids.clientA1)).toEqual({ campaigns: [], days: [] });
      expect(await listLinkedAccounts(user)).toEqual([]);
    }
    await expect(withUser(ids.analystA, (c) => c.query("insert into ad_accounts (client_id, org_id, account_id, name, currency, time_zone) values ($1, $2, '1', 'x', 'INR', 'UTC')", [ids.clientA2, ids.orgA]))).rejects.toThrow(/row-level security/);
    expect(await availableAccounts(ids.ownerB)).toMatchObject({ ok: false });
  });
});

describe("disconnecting", () => {
  it("ends access at Meta and deletes the key and results, even if Meta does not answer well", async () => {
    for (const refuse of [false, true]) {
      await login();
      await linkAccount(ids.ownerA, ids.clientA1, "501");
      meta.refuseRevoke = refuse;
      expect(await disconnect(ids.ownerA)).toEqual({ ok: true, revoked: !refuse });
      const { rows } = await ownerPool().query("select (select count(*)::int from meta_connections) + (select count(*)::int from ad_accounts) + (select count(*)::int from insights_daily) as left");
      expect(rows[0].left).toBe(0);
    }
    expect((await disconnect(ids.analystA)).ok).toBe(false);
  });
});
