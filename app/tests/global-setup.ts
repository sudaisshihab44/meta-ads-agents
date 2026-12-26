import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { TEST_DATABASE, testDatabaseEnv } from "./test-db";

// Creates the test database if it is missing and brings its tables up to date.
export default async function setup() {
  const env = testDatabaseEnv();
  const appUrl = process.env.DATABASE_URL_OWNER;
  if (!env.DATABASE_URL_OWNER || !appUrl) return; // Unit tests can still run without a database.
  const client = new Client({ connectionString: appUrl });
  await client.connect();
  try {
    const found = await client.query("select 1 from pg_database where datname = $1", [TEST_DATABASE]);
    if (!found.rowCount) await client.query(`create database ${TEST_DATABASE}`);
  } finally {
    await client.end();
  }
  execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], { env: { ...process.env, ...env }, stdio: "pipe" });
}
