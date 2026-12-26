// Asks Meta whether the app ID and secret belong together. Never prints a secret.
import { readFileSync } from "node:fs";

const env = {};
for (const line of readFileSync(process.argv[2] ?? new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const missing = ["META_APP_ID", "META_APP_SECRET", "META_LOGIN_CONFIG_ID", "TOKEN_ENCRYPTION_KEY"].filter((n) => !env[n]);
if (missing.length) { console.log(`Still empty: ${missing.join(", ")}`); process.exit(1); }
if (Buffer.from(env.TOKEN_ENCRYPTION_KEY, "base64").length !== 32) { console.log("TOKEN_ENCRYPTION_KEY is damaged."); process.exit(1); }

const url = new URL("https://graph.facebook.com/v27.0/oauth/access_token");
url.search = new URLSearchParams({ client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, grant_type: "client_credentials" }).toString();
try {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  console.log(r.ok ? "Meta accepts the app ID and app secret. Next: open http://localhost:3000/agency/connect" : `Meta refused the app ID or app secret (status ${r.status}). Copy both again from App settings, Basic.`);
  process.exitCode = r.ok ? 0 : 1;
} catch { console.log("Meta could not be reached. Check your internet connection."); process.exitCode = 1; }
