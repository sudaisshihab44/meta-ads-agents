import type { Pool } from "pg";
import { openPool } from "./connect";

// Owner connection, used only by migrations and test fixtures. Never imported by app request code.
let pool: Pool | undefined;

export function ownerPool(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL_OWNER;
    if (!url) throw new Error("DATABASE_URL_OWNER is not set. See .env.example.");
    pool = openPool(url, 2);
  }
  return pool;
}
