import type { Pool, PoolClient } from "pg";
import { openPool } from "./connect";

// Every app query runs as the restricted role (no bypassrls, not the table owner),
// inside a transaction that sets the current user. RLS policies read app.user_id.
// Without a user id, every policy evaluates to no access.

let pool: Pool | undefined;

export function appPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL_APP;
    if (!url) throw new Error("DATABASE_URL_APP is not set. See .env.example.");
    pool = openPool(url, 5);
  }
  return pool;
}

export async function withUser<T>(
  userId: string | null,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await appPool().connect();
  try {
    await client.query("begin");
    await client.query("select set_config('app.user_id', $1, true)", [userId ?? ""]);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {}); // keep the first error if the connection is gone
    throw error;
  } finally {
    client.release();
  }
}
