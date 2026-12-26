import { loadEnvFile } from "node:process";

// Tests empty every table, so they always use their own database, never the app's.
export const TEST_DATABASE = "control_autotest";

function onTestDatabase(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const url = new URL(value);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Tests only run against a database on this computer.");
  }
  url.pathname = `/${TEST_DATABASE}`;
  return url.toString();
}

export function testDatabaseEnv() {
  try { loadEnvFile(".env.local"); } catch { /* no settings file, for example in CI */ }
  return {
    DATABASE_URL_OWNER: onTestDatabase(process.env.DATABASE_URL_OWNER) ?? "",
    DATABASE_URL_APP: onTestDatabase(process.env.DATABASE_URL_APP) ?? "",
  };
}
