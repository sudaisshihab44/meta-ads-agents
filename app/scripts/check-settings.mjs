// Checks .env.local and tests each connection. Never prints a password or key.
import { readFileSync } from "node:fs";
import pg from "pg";

const env = {};
for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

for (const [name, role, blank] of [["DATABASE_URL_OWNER", "control_owner", "OWNER_PASSWORD"], ["DATABASE_URL_APP", "control_app", "APP_PASSWORD"]]) {
  const value = env[name] ?? "";
  const m = value.match(/^postgres:\/\/([a-z_]+):(.*)@localhost:5432\/control_test$/);
  if (!m) { console.log(`${name}: wrong shape`); continue; }
  if (m[1] !== role) { console.log(`${name}: wrong login name`); continue; }
  if (m[2] === blank) { console.log(`${name}: still has the blank`); continue; }
  if (/[@:\/?#\s]/.test(m[2])) console.log(`${name}: password has a character that must be encoded`);
  let client;
  try {
    client = new pg.Client({ connectionString: value, connectionTimeoutMillis: 8000 });
    await client.connect();
    console.log(`${name}: connects`);
  } catch (error) {
    console.log(`${name}: cannot connect (${error.code ?? "invalid address"})`);
  } finally { await client?.end().catch(() => {}); }
}

const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
let kind = "not a Supabase key";
if (!key) kind = "empty";
else if (/^https?:/.test(key)) kind = "a web address, not a key";
else if (key.startsWith("sb_publishable_")) kind = "publishable";
else if (key.startsWith("sb_secret_")) kind = "SECRET, remove it";
else if (key.startsWith("eyJ")) { try { kind = `older key, role ${JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role}`; } catch { kind = "damaged older key"; } }
console.log(`Supabase key: ${kind}`);
if (/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) && (kind === "publishable" || kind.endsWith("role anon"))) {
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(15000) });
    const body = await r.json().catch(() => ({}));
    console.log(`Supabase: answered ${r.status}, email sign-in ${body.external?.email ? "on" : "off or unknown"}`);
  } catch { console.log("Supabase: could not be reached"); }
}
