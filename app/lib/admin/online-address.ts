export interface OnlineAddress { ownerUrl: string; ref: string }

// Checks the "Session pooler" address copied from Supabase and puts the password in it.
export function readOnlineAddress(pasted: string, password: string, supabaseUrl: string): OnlineAddress {
  const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(supabaseUrl)?.[1];
  if (!ref) throw new Error("The Supabase address in .env.local is missing or unusual.");
  const m = /^postgres(?:ql)?:\/\/([a-z_]+)\.([a-z0-9]+):.*@([a-z0-9.-]+):(\d+)\/postgres(?:\?.*)?$/.exec(pasted.trim());
  if (!m || !m[3].endsWith(".pooler.supabase.com") || m[4] !== "5432" || m[1] !== "postgres") {
    throw new Error("That is not the Session pooler address. In Supabase, click Connect, choose Session pooler, and copy the whole line.");
  }
  if (m[2] !== ref) throw new Error("That address belongs to a different Supabase project from the one Control signs in with.");
  if (!password) throw new Error("The database password is empty.");
  return { ref, ownerUrl: `postgresql://postgres.${ref}:${encodeURIComponent(password)}@${m[3]}:5432/postgres` };
}

// The same address for the restricted login. Supabase's pooler wants the project after a dot.
export function appAddress(ownerUrl: string, password: string): string {
  const url = new URL(ownerUrl);
  const project = url.username.includes(".") ? url.username.slice(url.username.indexOf(".")) : "";
  url.username = `control_app${project}`;
  url.password = password;
  return url.toString();
}
