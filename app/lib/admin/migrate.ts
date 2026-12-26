import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Pool } from "pg";

// Applies db/migrations/*.sql in order. Each file runs in one transaction. Safe to repeat.
export async function migrate(pool: Pool, log: (line: string) => void = () => {}): Promise<void> {
  const dir = join(process.cwd(), "db", "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  await pool.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  for (const file of files) {
    const done = await pool.query("select 1 from schema_migrations where name = $1", [file]);
    if (done.rowCount) {
      log(`skipped ${file} (already applied)`);
      continue;
    }
    const sql = readFileSync(join(dir, file), "utf8");
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      log(`applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw new Error(`migration ${file} failed: ${(error as Error).message}`);
    } finally {
      client.release();
    }
  }
}
