import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { linkAgencyOwner } from "../lib/admin/link-agency";
import { ownerPool } from "../lib/db/owner";
import { agencyContextFor } from "../lib/research/load";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

beforeEach(async () => {
  await ownerPool().query("truncate ad_scores, ad_tags, competitor_ads, competitors, audit_log, memberships, clients, orgs, users restart identity cascade");
});
afterAll(async () => { await ownerPool().end(); });

describe("linking a signed-in user to an agency", () => {
  it("makes them its owner, as the app sees it", async () => {
    const { orgId } = await linkAgencyOwner(ownerPool(), { userId: USER, email: "a@link.test", agency: "Test Agency" });
    expect(await agencyContextFor(USER)).toEqual({ orgId, role: "owner" });
  });
  it("does nothing the second time", async () => {
    const input = { userId: USER, email: "a@link.test", agency: "Test Agency" };
    const first = await linkAgencyOwner(ownerPool(), input);
    expect(await linkAgencyOwner(ownerPool(), input)).toEqual({ orgId: first.orgId, created: false });
    expect((await ownerPool().query("select 1 from memberships")).rowCount).toBe(1);
  });
  it("does not let a second person into an agency by using its name", async () => {
    await linkAgencyOwner(ownerPool(), { userId: USER, email: "a@link.test", agency: "Test Agency" });
    await expect(linkAgencyOwner(ownerPool(), { userId: OTHER, email: "b@link.test", agency: "Test Agency" })).rejects.toThrow("already exists");
    expect(await agencyContextFor(OTHER)).toBeNull();
    expect((await ownerPool().query("select 1 from users where id = $1", [OTHER])).rowCount).toBe(0);
  });
});
