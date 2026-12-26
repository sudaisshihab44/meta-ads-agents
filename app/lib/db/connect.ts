import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool, type PoolConfig } from "pg";

const LOCAL = ["localhost", "127.0.0.1", "[::1]"];
export const CA_FILE = join("db", "supabase-ca.crt");

// A database on another computer is only used over an encrypted line, and only if it proves who it is
// with the certificate saved in db/supabase-ca.crt.
export function connectionConfig(address: string, caFile = CA_FILE): PoolConfig {
  const url = new URL(address);
  if (LOCAL.includes(url.hostname)) return { connectionString: address };
  const file = join(/*turbopackIgnore: true*/ process.cwd(), caFile);
  if (!existsSync(file)) throw new Error(`${caFile} is missing. See docs/GO_ONLINE.md.`);
  url.search = ""; // an sslmode in the address would replace the checks below
  return {
    connectionString: url.toString(),
    ssl: { ca: readFileSync(file, "utf8"), rejectUnauthorized: true },
    connectionTimeoutMillis: 15_000,
  };
}

export function openPool(address: string, max: number): Pool {
  const pool = new Pool({ ...connectionConfig(address), max });
  // Online databases close idle connections. Without this, that would stop the whole app.
  pool.on("error", () => console.error("A database connection closed. The next request opens a new one."));
  return pool;
}
