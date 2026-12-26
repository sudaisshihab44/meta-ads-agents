import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { migrate } from "./migrate";

const IGNORED = "schema_migrations";
export interface Moved { table: string; rows: number }

// PostgreSQL's own stored form of a password, so the real one never reaches the server's logs.
export function scram(password: string, salt = randomBytes(16)): string {
  const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  const mac = (text: string) => createHmac("sha256", salted).update(text).digest();
  const stored = createHash("sha256").update(mac("Client Key")).digest("base64");
  return `SCRAM-SHA-256$4096:${salt.toString("base64")}$${stored}:${mac("Server Key").toString("base64")}`;
}

async function tables(db: Pool | PoolClient): Promise<string[]> {
  const { rows } = await db.query<{ name: string }>(
    "select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1");
  return rows.map((r) => r.name);
}

// Parents first, so every row finds the rows it points to.
async function inOrder(db: PoolClient): Promise<string[]> {
  const left = new Set((await tables(db)).filter((t) => t !== IGNORED));
  const { rows } = await db.query<{ child: string; parent: string }>(
    `select c.relname as child, p.relname as parent from pg_constraint k
     join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid
     join pg_namespace n on n.oid = c.relnamespace where k.contype = 'f' and n.nspname = 'public'`);
  const order: string[] = [];
  while (left.size) {
    const ready = [...left].filter((t) => !rows.some((r) => r.child === t && r.parent !== t && left.has(r.parent)));
    if (!ready.length) throw new Error("The tables point at each other in a circle.");
    for (const t of ready) { order.push(t); left.delete(t); }
  }
  return order;
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function fingerprint(db: PoolClient, table: string): Promise<{ rows: number; hash: string }> {
  const { rows } = await db.query<{ rows: number; hash: string }>(
    `select count(*)::int as rows, md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) as hash from ${quote(table)} t`);
  return rows[0];
}

// The restricted login the app uses.
export async function createAppLogin(target: Pool, password: string): Promise<void> {
  const secret = scram(password);
  const found = await target.query("select 1 from pg_roles where rolname = 'control_app'");
  await target.query(found.rowCount ? `alter role control_app login password '${secret}'` : `create role control_app login nobypassrls password '${secret}'`);
  const { rows } = await target.query<{ strong: boolean }>("select rolsuper or rolbypassrls as strong from pg_roles where rolname = 'control_app'");
  if (rows[0].strong) throw new Error("The control_app login can skip the privacy rules. Stopped.");
}

// Supabase can open new tables to its public web key. Control does not use that way in, so close it.
export async function closePublicAccess(target: Pool): Promise<void> {
  const { rows } = await target.query<{ name: string }>("select rolname as name from pg_roles where rolname in ('anon', 'authenticated', 'service_role')");
  const roles = rows.map((r) => r.name);
  if (roles.length) {
    await target.query(`revoke all on all tables in schema public from ${roles.join(", ")}`);
    await target.query(`revoke all on all sequences in schema public from ${roles.join(", ")}`);
    await target.query(`alter default privileges in schema public revoke all on tables from ${roles.join(", ")}`);
    await target.query(`alter default privileges in schema public revoke all on sequences from ${roles.join(", ")}`);
    await target.query(`alter default privileges in schema public revoke all on functions from ${roles.join(", ")}`);
  }
  await target.query(`revoke all on all functions in schema public from ${["public", ...roles].join(", ")}`);
  for (const role of roles) {
    const open = await target.query(
      `select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')
       and has_table_privilege($1, c.oid, 'select, insert, update, delete, truncate')`, [role]);
    if (open.rowCount) throw new Error(`Some tables are still open to ${role}. Stopped.`);
  }
}

// Stops unless the online database is empty or holds only Control's own tables.
export async function checkTarget(source: Pool, target: Pool): Promise<"empty" | "has-data"> {
  const known = new Set([...(await tables(source)), IGNORED]);
  const there = await tables(target);
  const foreign = there.filter((t) => !known.has(t));
  if (foreign.length || (there.length && !there.includes(IGNORED))) {
    throw new Error(`The online database already has other tables (${(foreign.length ? foreign : there).slice(0, 5).join(", ")}). Nothing was changed.`);
  }
  for (const t of there) {
    if (t !== IGNORED && (await target.query(`select 1 from ${quote(t)} limit 1`)).rowCount) return "has-data";
  }
  return "empty";
}

// Copies every row in one transaction and compares both sides before keeping it. The source is only read.
export async function copyData(source: Pool, target: Pool): Promise<Moved[]> {
  const from = await source.connect();
  const to = await target.connect();
  try {
    await from.query("begin isolation level repeatable read read only");
    await to.query("begin");
    for (const db of [from, to]) await db.query("select set_config('timezone', 'UTC', true), set_config('search_path', 'public', true)");
    const names = async (db: PoolClient) => (await db.query<{ name: string }>(`select name from ${IGNORED} order by name`)).rows.map((r) => r.name).join();
    if ((await names(from)) !== (await names(to))) throw new Error("The tables on this PC are not up to date. Run npm run migrate first.");
    const moved: Moved[] = [];
    for (const table of await inOrder(from)) {
      const columns = (await from.query<{ name: string }>(
        "select attname as name from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum", [quote(table)])).rows.map((r) => quote(r.name)).join(", ");
      const { rows } = await from.query<{ data: string }>(`select coalesce(json_agg(t), '[]')::text as data from ${quote(table)} t`);
      await to.query(`insert into ${quote(table)} (${columns}) overriding system value select ${columns} from json_populate_recordset(null::${quote(table)}, $1::json)`, [rows[0].data]);
      const [a, b] = [await fingerprint(from, table), await fingerprint(to, table)];
      if (a.rows !== b.rows || a.hash !== b.hash) throw new Error(`${table} did not copy exactly. Nothing was kept.`);
      moved.push({ table, rows: a.rows });
    }
    // Numbered tables carry on from the highest number.
    const counters = await to.query<{ table: string; column: string }>(
      "select c.relname as table, a.attname as column from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and a.attidentity <> '' and c.relkind = 'r'");
    for (const { table, column } of counters.rows) {
      await to.query(`select setval(pg_get_serial_sequence($1, $2), coalesce(max(${quote(column)}), 0) + 1, false) from ${quote(table)}`, [quote(table), column]);
    }
    await to.query("commit");
    return moved;
  } catch (error) {
    await to.query("rollback").catch(() => {});
    throw error;
  } finally {
    await from.query("rollback").catch(() => {});
    from.release();
    to.release();
  }
}

export async function prepareTarget(target: Pool, appPassword: string): Promise<void> {
  await createAppLogin(target, appPassword);
  await migrate(target);
  await closePublicAccess(target);
}

// Signs in as the restricted login and proves that it sees nothing without a signed-in user.
export async function checkAppLogin(app: Pool): Promise<void> {
  const { rows } = await app.query<{ who: string; clients: number }>("select current_user as who, (select count(*)::int from clients) as clients");
  if (rows[0].who !== "control_app" || rows[0].clients !== 0) throw new Error("The restricted login can see more than it should. Do not go online yet.");
}
