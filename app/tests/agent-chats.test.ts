import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { clearChat, keepExchange, listChats, listRuns, memory, saveExchange, settleHandoff } from "../lib/agents/chats";
import { ownerPool } from "../lib/db/owner";
import { withUser } from "../lib/db/tenant";
import { deleteClient } from "../lib/research/manage";

const ids: Record<string, string> = {};
beforeEach(async () => {
  const owner = ownerPool();
  await owner.query("truncate agent_messages, audit_log, memberships, clients, orgs, users restart identity cascade");
  const one = async (sql: string, params: unknown[]) => (await owner.query(sql, params)).rows[0].id as string;
  for (const org of ["A", "B"]) {
    ids[`org${org}`] = await one("insert into orgs (name) values ($1) returning id", [org]);
    ids[`client${org}`] = await one("insert into clients (org_id, name) values ($1, $2) returning id", [ids[`org${org}`], `Client ${org}`]);
  }
  for (const [key, org, role] of [["ownerA", "A", "owner"], ["analystA", "A", "analyst"], ["ownerB", "B", "owner"]]) {
    ids[key] = await one("insert into users (email) values ($1) returning id", [`${key}@chat.test`]);
    await owner.query("insert into memberships (org_id, user_id, role) values ($1, $2, $3)", [ids[`org${org}`], ids[key], role]);
  }
});
afterAll(async () => { await ownerPool().end(); });

const save = (question: string, over: Partial<Parameters<typeof saveExchange>[2]> = {}, user = ids.ownerA, org = ids.orgA) =>
  saveExchange(user, org, { agent: "team-lead", clientId: null, question, answer: `Answer to ${question}`, ending: "done", tookMs: 1200.4, ...over });

describe("agent chats", () => {
  it("are kept per agent and per client, in order", async () => {
    await save("one"); await save("two"); await save("budget", { agent: "meta-audit-budget" }); await save("client", { clientId: ids.clientA });
    expect((await listChats(ids.ownerA, null)).map((e) => e.question)).toEqual(["one", "two", "budget"]);
    expect((await listChats(ids.ownerA, ids.clientA)).map((e) => e.question)).toEqual(["client"]);
    expect((await memory(ids.ownerA, "team-lead", null)).map((t) => `${t.role}:${t.content}`)).toEqual(["user:one", "assistant:Answer to one", "user:two", "assistant:Answer to two"]);
    expect((await listRuns(ids.ownerA)).map((r) => [r.question, r.client])).toEqual([["client", "Client A"], ["budget", null], ["two", null], ["one", null]]);
  });
  it("remember only the last five exchanges", async () => {
    for (let i = 0; i < 7; i++) await save(`q${i}`);
    const turns = await memory(ids.ownerA, "team-lead", null);
    expect([turns.length, turns[0].content]).toEqual([10, "q2"]);
  });
  it("are private to the person, even inside one agency", async () => {
    const e = await save("secret");
    for (const user of [ids.analystA, ids.ownerB]) {
      expect(await listRuns(user)).toEqual([]);
      expect(await keepExchange(user, e.id, true)).toBe(false);
      expect(await settleHandoff(user, e.id, 0)).toBe(false);
      await clearChat(user, "team-lead", null);
    }
    expect(await listRuns(ids.ownerA)).toHaveLength(1);
  });
  it("cannot be written for another person, agency or client", async () => {
    await expect(save("x", {}, ids.ownerA, ids.orgB)).rejects.toThrow(/row-level security/);
    await expect(save("x", { clientId: ids.clientB })).rejects.toThrow(/foreign key/);
    await expect(withUser(ids.analystA, (c) => c.query("insert into agent_messages (org_id, user_id, agent, question, answer, ending, took_ms) values ($1, $2, 'a', 'q', 'a', 'done', 1)", [ids.orgA, ids.ownerA]))).rejects.toThrow(/row-level security/);
  });
  it("clearing keeps saved results, and a hand-off is settled once", async () => {
    const e = await save("keep me"); await save("drop me");
    expect(await keepExchange(ids.ownerA, e.id, true)).toBe(true);
    await settleHandoff(ids.ownerA, e.id, 1); await settleHandoff(ids.ownerA, e.id, 1);
    expect(await settleHandoff(ids.ownerA, e.id, -1)).toBe(false);
    expect(await keepExchange(ids.ownerA, "nope", true)).toBe(false);
    await clearChat(ids.ownerA, "team-lead", null);
    expect(await listChats(ids.ownerA, null)).toMatchObject([{ question: "keep me", kept: true, settled: [1] }]);
  });
  it("are deleted together with their client", async () => {
    await save("about A", { clientId: ids.clientA });
    expect(await deleteClient(ids.ownerA, { clientId: ids.clientA, typedName: "Client A" })).toEqual({ ok: true });
    expect(await listRuns(ids.ownerA)).toEqual([]);
  });
});
