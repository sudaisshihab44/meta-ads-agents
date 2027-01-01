import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { config } from "./config.ts";
import { activity, sessions, users, type Role, type User } from "./db.ts";

// A message that is safe to show, with the status to send it with.
export class Refused extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

// ---- Passwords ----
const COST = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const stretch = (password: string, salt: Buffer) => new Promise<Buffer>((ok, bad) => scrypt(password.normalize("NFKC"), salt, 32, COST, (e, k) => (e ? bad(e) : ok(k))));
export async function hashPassword(password: string) { const salt = randomBytes(16); return `${salt.toString("base64")}.${(await stretch(password, salt)).toString("base64")}`; }
async function matches(password: string, stored: string) { const [salt, key] = stored.split(".").map((x) => Buffer.from(x, "base64")); return timingSafeEqual(await stretch(password, salt), key); }
const NOBODY = await hashPassword(randomUUID()); // checked when the username is unknown, so both answers take as long

export function passwordProblem(password: string, username: string) {
  if (password.length < 12) return "Use at least 12 characters. A few random words work well.";
  if (password.length > 200) return "Use at most 200 characters.";
  if (new Set(password).size < 5 || password.toLowerCase().includes(username.split("@")[0])) return "That password is too easy to guess. Pick another.";
  return null;
}
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const code = (groups: number) => Array.from({ length: groups }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("")).join("-");
export const temporaryPassword = () => code(4);

// ---- Too many wrong passwords ----
const WAIT = 15 * 60_000;
const tries = new Map<string, { n: number; since: number }>();
function tooMany(key: string, limit: number) {
  const now = Date.now();
  if (tries.size > 5000) for (const [k, t] of tries) if (now - t.since > WAIT) tries.delete(k);
  const t = tries.get(key);
  if (!t || now - t.since > WAIT) { tries.set(key, { n: 1, since: now }); return false; }
  t.n++; // counted before the password is checked, so many guesses sent at once do not slip through
  return t.n > limit;
}

// ---- Sign-ins ----
const COOKIE = config.publicUrl ? "__Host-ad-desk" : "ad-desk";
const LASTS = 12 * 3600_000;
const print = (token: string) => createHash("sha256").update(token).digest("hex");
const cookie = { httpOnly: true, sameSite: "strict", path: "/", secure: !!config.publicUrl } as const;
const tokenOf = (q: Request) => (q.headers.cookie ?? "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? "";

function start(r: Response, user: User) {
  const token = randomBytes(32).toString("base64url");
  sessions.add(print(token), user.id, Date.now() + LASTS);
  r.cookie(COOKIE, token, { ...cookie, maxAge: LASTS });
}
export function currentUser(q: Request): User | null { const t = tokenOf(q); const u = t ? sessions.user(print(t)) : null; return u?.active ? u : null; }
export function signOut(q: Request, r: Response) { const t = tokenOf(q); if (t) sessions.remove(print(t)); r.clearCookie(COOKIE, cookie); }

export async function signIn(q: Request, r: Response, username: string, password: string): Promise<User> {
  const name = username.trim().toLowerCase();
  const found = users.find(name);
  if (tooMany(`ip ${q.ip}`, 50) || tooMany(`user ${name}`, 5)) {
    if (found && tries.get(`user ${name}`)?.n === 6) activity.add(found.user, "Locked for 15 minutes", null, "Too many wrong passwords");
    throw new Refused(429, "Too many wrong passwords. Wait 15 minutes, then try again.");
  }
  const right = await matches(password, found?.password ?? NOBODY);
  // Read again, in case the account was switched off or given a new password meanwhile.
  const now = users.find(name);
  if (!right || !now?.user.active || now.password !== found?.password) {
    if (found) activity.add(found.user, "Wrong password");
    throw new Refused(401, "That username or password is not right.");
  }
  tries.delete(`user ${name}`);
  start(r, now.user);
  activity.add(now.user, "Signed in");
  return now.user;
}

export async function changePassword(q: Request, r: Response, user: User, current: string, next: string) {
  if (tooMany(`change ${user.id}`, 10)) throw new Refused(429, "Too many tries. Wait 15 minutes, then try again.");
  const problem = passwordProblem(next, user.username);
  if (problem) throw new Refused(400, problem);
  const stored = users.find(user.username)!.password;
  if (!(await matches(current, stored))) throw new Refused(400, "Your current password is not right.");
  if (current === next) throw new Refused(400, "Choose a password you have not used here.");
  const hash = await hashPassword(next);
  const now = users.get(user.id);
  if (!now?.active || users.find(user.username)!.password !== stored) throw new Refused(409, "Your account changed meanwhile. Sign in again.");
  users.setPassword(user.id, hash);
  users.save({ ...now, mustChange: false });
  sessions.removeUser(user.id); // signs out every other browser
  start(r, now);
  tries.delete(`change ${user.id}`);
  activity.add(now, "Changed their password");
}

// ---- The first admin ----
// On this computer only, whoever opens the app first sets it up. If others can reach it, a code from the backend window is needed.
const shared = !!config.publicUrl;
export const setupCode = shared && users.count() === 0 ? code(3) : null;
export async function firstAdmin(q: Request, r: Response, b: { name: string; username: string; password: string; code: string }) {
  if (users.count() > 0) throw new Refused(409, "Ad Desk is already set up. Sign in instead.");
  if (setupCode) {
    if (tooMany(`setup ${q.ip}`, 10)) throw new Refused(429, "Too many tries. Wait 15 minutes, then try again.");
    if (b.code.trim().toLowerCase() !== setupCode) throw new Refused(403, "That setup code is not right. It is shown in the backend window.");
  }
  const problem = passwordProblem(b.password, b.username);
  if (problem) throw new Refused(400, problem);
  const hash = await hashPassword(b.password);
  if (users.count() > 0) throw new Refused(409, "Ad Desk is already set up. Sign in instead.");
  const user = users.add(newUser({ name: b.name, username: b.username, role: "admin", clients: [], dailyLimit: 40 }, false), hash);
  activity.add(user, "Set up Ad Desk");
  start(r, user);
}
export const newUser = (u: { name: string; username: string; role: Role; clients: string[]; dailyLimit: number }, mustChange: boolean): User => ({ ...u, id: randomUUID(), active: true, mustChange, created: new Date().toISOString() });

// ---- Who may see what ----
export const canSee = (u: User, clientId: string) => u.role === "admin" || u.clients.includes(clientId);

// Records one AI use, or refuses it when the day's allowance is gone. Runs without a pause, so two clicks cannot both take the last one.
export function useAi(u: User, action: "Started a run" | "Started a final check" | "Asked a question", client: { id: string; name: string }, detail: string) {
  const limit = users.get(u.id)?.dailyLimit ?? 0;
  if (activity.usedToday(u.id) >= limit) throw new Refused(429, `You have used all ${limit} of your AI uses for today. They reset at midnight, or an admin can raise your limit.`);
  activity.add(u, action, client, detail);
}
