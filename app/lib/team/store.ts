import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { withUser } from "../db/tenant";
import { agencyContextFor } from "../research/load";
import type { Result } from "../research/manage";
import { isRole, type Role } from "./roles";

// Who belongs to the business. Row-level security is the real gate: only an owner can change any of this.
const OWNER_ONLY = "Only an owner can change the team.";
const MAX_INVITES = 50;
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const Email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const Id = z.guid();
const fingerprint = (token: string) => createHash("sha256").update(token).digest("hex");

export interface Person { id: string; email: string; role: Role }
export interface Invite { id: string; email: string; role: Role; expiresMs: number }

export async function listPeople(userId: string): Promise<Person[]> {
  return withUser(userId, async (c) => (await c.query<Person>(
    `select u.id, u.email, m.role from memberships m join users u on u.id = m.user_id where app_agency_role(m.org_id) is not null and m.client_id is null
      order by array_position(array['owner', 'manager', 'analyst'], m.role), u.email`)).rows);
}

export async function listInvites(userId: string): Promise<Invite[]> {
  return withUser(userId, async (c) => (await c.query<{ id: string; email: string; role: Role; expires_at: Date }>(
    "select id, email, role, expires_at from invites order by created_at desc")).rows.map((r) => ({ id: r.id, email: r.email, role: r.role, expiresMs: r.expires_at.getTime() })));
}

async function ownerOrg(userId: string): Promise<string | null> {
  const context = await agencyContextFor(userId);
  return context?.role === "owner" ? context.orgId : null;
}

// The token is returned once, to be put in the link. A new link for the same email replaces the old one.
export async function createInvite(userId: string, input: { email: string; role: string }): Promise<Result<{ token: string; email: string }>> {
  const email = Email.safeParse(input.email);
  if (!email.success) return fail("Type a full email address, such as name@example.com.");
  if (!isRole(input.role)) return fail("Choose what they can do.");
  const role = input.role;
  const orgId = await ownerOrg(userId);
  if (!orgId) return fail(OWNER_ONLY);
  const token = randomBytes(32).toString("base64url");
  return withUser(userId, async (c) => {
    const there = await c.query("select 1 from memberships m join users u on u.id = m.user_id where m.org_id = $1 and lower(u.email) = $2", [orgId, email.data]);
    if (there.rowCount) return fail(`${email.data} is already on the team.`);
    const { rows } = await c.query<{ n: number }>("select count(*)::int as n from invites where org_id = $1 and email <> $2", [orgId, email.data]);
    if (rows[0].n >= MAX_INVITES) return fail("There are too many open invitations. Cancel some first.");
    await c.query(
      `insert into invites (org_id, email, role, token_hash, invited_by) values ($1, $2, $3, $4, $5)
       on conflict (org_id, email) do update set role = excluded.role, token_hash = excluded.token_hash, invited_by = excluded.invited_by, created_at = now(), expires_at = excluded.expires_at`,
      [orgId, email.data, role, fingerprint(token), userId]);
    return { ok: true as const, token, email: email.data };
  });
}

export async function cancelInvite(userId: string, id: string): Promise<Result> {
  if (!Id.safeParse(id).success) return fail("That invitation was not found.");
  if (!(await ownerOrg(userId))) return fail(OWNER_ONLY);
  return withUser(userId, async (c) => ((await c.query("delete from invites where id = $1", [id])).rowCount ? { ok: true } : fail("That invitation was not found.")));
}

// Nobody can change or remove themselves, and changes happen one at a time, so there is always an owner left.
async function changePerson(userId: string, personId: string, sql: string, extra: string[]): Promise<Result> {
  if (!Id.safeParse(personId).success) return fail("That person was not found.");
  if (personId === userId) return fail("You cannot change your own place on the team. Ask another owner.");
  const orgId = await ownerOrg(userId);
  if (!orgId) return fail(OWNER_ONLY);
  return withUser(userId, async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext($1))", [`team:${orgId}`]);
    return (await c.query(sql, [orgId, personId, ...extra])).rowCount ? { ok: true } : fail("That person was not found.");
  });
}

export async function changeRole(userId: string, personId: string, role: string): Promise<Result> {
  if (!isRole(role)) return fail("Choose what they can do.");
  return changePerson(userId, personId, "update memberships set role = $3 where org_id = $1 and user_id = $2 and client_id is null", [role]);
}

export async function removePerson(userId: string, personId: string): Promise<Result> {
  return changePerson(userId, personId, "delete from memberships where org_id = $1 and user_id = $2", []);
}

export async function inviteInfo(token: string): Promise<{ business: string; email: string; role: Role } | null> {
  return withUser(null, async (c) => (await c.query<{ business: string; email: string; role: Role }>("select * from app_invite_info($1)", [fingerprint(token)])).rows[0] ?? null);
}

export type JoinResult = "joined" | "ended" | "other-email" | "already" | "signed-out";
// The email must come from the sign-in service, never from the browser.
export async function acceptInvite(user: { id: string; email: string }, token: string): Promise<JoinResult> {
  return withUser(user.id, async (c) => (await c.query<{ r: JoinResult }>("select app_accept_invite($1, $2) as r", [fingerprint(token), user.email])).rows[0].r);
}
