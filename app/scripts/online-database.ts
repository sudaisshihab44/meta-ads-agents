import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Pool } from "pg";
import { checkAppLogin, checkTarget, copyData, prepareTarget } from "../lib/admin/move-online";
import { appAddress, readOnlineAddress } from "../lib/admin/online-address";
import { openPool } from "../lib/db/connect";
import { ownerPool } from "../lib/db/owner";

// Started by online-database.ps1, which asks for the address and password and hides what is typed.
const FILE = ".env.render";

function saveSettings(appUrl: string) {
  const lines = ["# Private. Paste into Render only, never into chat.", `DATABASE_URL_APP=${appUrl}`];
  for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "META_APP_ID", "META_APP_SECRET", "META_LOGIN_CONFIG_ID", "TOKEN_ENCRYPTION_KEY"]) {
    if (process.env[name]) lines.push(`${name}=${process.env[name]}`);
  }
  writeFileSync(FILE, `${lines.join("\n")}\n`, { mode: 0o600 });
}

function savedPassword(): string | undefined {
  const line = existsSync(FILE) && /^DATABASE_URL_APP=(.+)$/m.exec(readFileSync(FILE, "utf8"));
  return line ? decodeURIComponent(new URL(line[1]).password) : undefined;
}

// A new login can take a few seconds to work through Supabase's front door.
async function tryLogin(app: Pool) {
  for (let left = 5; ; left--) {
    try { return await checkAppLogin(app); } catch (error) {
      if (!left) throw error;
      await new Promise((done) => setTimeout(done, 3000));
    }
  }
}

async function main() {
  const { ownerUrl } = readOnlineAddress(process.env.ONLINE_ADDRESS ?? "", process.env.ONLINE_PASSWORD ?? "", process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  const source = ownerPool();
  const target = openPool(ownerUrl, 2);
  const password = savedPassword() ?? randomBytes(24).toString("base64url");
  const appUrl = appAddress(ownerUrl, password);
  const app = openPool(appUrl, 1);
  try {
    if ((await checkTarget(source, target)) === "has-data") {
      console.log("Control's data is already online, so nothing was copied or changed.");
      await tryLogin(app);
      console.log("The app's own login works.");
      return;
    }
    saveSettings(appUrl); // first, so the password is never lost
    console.log("Making the tables...");
    await prepareTarget(target, password);
    console.log("Copying your data...");
    for (const { table, rows } of await copyData(source, target)) if (rows) console.log(`  ${table}: ${rows}`);
    await tryLogin(app);
    console.log("Done. Every table matches this PC. Your Render settings are in .env.render.");
  } finally {
    await Promise.all([source.end(), target.end(), app.end()]);
  }
}

main().catch((error: { code?: string; message?: string }) => {
  const known: Record<string, string> = {
    "28P01": "Supabase refused the password. Reset it in Supabase under Database, Settings, then try again.",
    ENOTFOUND: "Supabase could not be reached. Check the address and your internet.",
    SELF_SIGNED_CERT_IN_CHAIN: "The certificate file does not match Supabase. Download it again.",
  };
  console.error(`Stopped: ${known[error.code ?? ""] ?? error.message}`);
  process.exit(error.code === "28P01" ? 2 : 1); // 2 makes the script ask for the password again
});
