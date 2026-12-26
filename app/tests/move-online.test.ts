import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { checkTarget, copyData } from "../lib/admin/move-online";
import { migrate } from "../lib/admin/migrate";
import { ownerPool } from "../lib/db/owner";

const NAME = "control_movetest";
let target: Pool;

beforeAll(async () => {
  await ownerPool().query(`drop database if exists ${NAME}`);
  await ownerPool().query(`create database ${NAME}`);
  const url = new URL(process.env.DATABASE_URL_OWNER!);
  url.pathname = `/${NAME}`;
  target = new Pool({ connectionString: url.toString(), max: 2 });
});
beforeEach(async () => {
  await ownerPool().query("truncate users, orgs, clients, memberships, audit_log restart identity cascade");
  await target.query("drop schema public cascade; create schema public");
});
afterAll(async () => {
  await target.end();
  await ownerPool().query(`drop database if exists ${NAME}`);
  await ownerPool().end();
});

async function fill() {
  await ownerPool().query(`
    with o as (insert into orgs (name) values ('Agency "é" ₹ \\ line') returning id),
         u as (insert into users (email) values ('a@test.example') returning id),
         c as (insert into clients (org_id, name) select id, 'Client' from o returning id, org_id),
         r as (insert into competitors (org_id, client_id, name, page_id, country) select org_id, id, 'Rival', '123', 'IN' from c returning 1),
         l as (insert into audit_log (org_id, actor_user_id, action) select o.id, u.id, x from o, u, (values ('one'), ('two')) v(x) returning 1)
    insert into memberships (org_id, user_id, role) select o.id, u.id, 'owner' from o, u`);
}

it("copies every row exactly, and numbering carries on", async () => {
  await fill();
  expect(await checkTarget(ownerPool(), target)).toBe("empty");
  await migrate(target);
  const moved = await copyData(ownerPool(), target);
  expect(moved.filter((m) => m.rows)).toEqual(expect.arrayContaining([{ table: "audit_log", rows: 2 }, { table: "competitors", rows: 1 }, { table: "memberships", rows: 1 }]));
  const next = await target.query("insert into audit_log (org_id, action) select id, 'three' from orgs returning id");
  expect(Number(next.rows[0].id)).toBe(3);
  expect(await checkTarget(ownerPool(), target)).toBe("has-data");
});

it("keeps nothing when a copy fails part way", async () => {
  await fill();
  await migrate(target);
  await target.query("alter table competitors add check (name <> 'Rival')");
  await expect(copyData(ownerPool(), target)).rejects.toThrow();
  expect((await target.query("select 1 from orgs")).rowCount).toBe(0);
});

it("refuses a database that holds something else", async () => {
  await target.query("create table shop_orders (id int)");
  await expect(checkTarget(ownerPool(), target)).rejects.toThrow("shop_orders");
});
