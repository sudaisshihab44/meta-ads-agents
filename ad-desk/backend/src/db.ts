import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.ts";
import type { Client, Output } from "./workflows.ts";

export type Status = "waiting" | "running" | "done" | "failed" | "stopped";
export interface RunStep { id: string; label: string; uses: string; stage: number; status: Status; output?: Output; error?: string; partial?: string; tokens?: { input: number; output: number }; ms?: number }
export interface Run { id: string; clientId: string; clientName: string; workflow: string; workflowName: string; model: string; status: Status; error?: string; input: Record<string, any>; steps: RunStep[]; created: string; finished?: string; by?: { id: string; name: string }; sendPersonal?: boolean }
export type Role = "admin" | "member";
export interface User { id: string; username: string; name: string; role: Role; active: boolean; mustChange: boolean; dailyLimit: number; clients: string[]; created: string }
export interface Event { id: number; at: string; userName: string; action: string; clientName: string | null; detail: string }

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
const db = new DatabaseSync(config.dbFile);
db.exec(`pragma journal_mode = wal;
  create table if not exists clients (id text primary key, body text not null);
  create table if not exists runs (id text primary key, client_id text not null, created text not null, body text not null);
  create index if not exists runs_created on runs (created desc);
  create table if not exists users (id text primary key, username text not null unique, password text not null, body text not null);
  create table if not exists sessions (token text primary key, user_id text not null, expires integer not null);
  create table if not exists activity (id integer primary key autoincrement, at text not null, user_id text, user_name text not null, action text not null, client_id text, client_name text, detail text not null);
  create index if not exists activity_use on activity (user_id, at);`);

const parse = <T>(row: unknown) => JSON.parse((row as { body: string }).body) as T;

export const clients = {
  all: () => db.prepare("select body from clients").all().map((r) => parse<Client>(r)).sort((a, b) => a.name.localeCompare(b.name)),
  get: (id: string) => { const r = db.prepare("select body from clients where id = ?").get(id); return r ? parse<Client>(r) : null; },
  save: (c: Client) => { db.prepare("insert into clients (id, body) values (?, ?) on conflict (id) do update set body = excluded.body").run(c.id, JSON.stringify(c)); return c; },
  remove: (id: string) => { db.prepare("delete from runs where client_id = ?").run(id); db.prepare("delete from clients where id = ?").run(id); },
};

export const runs = {
  list: (clientId?: string) => (clientId ? db.prepare("select body from runs where client_id = ? order by created desc limit 200").all(clientId) : db.prepare("select body from runs order by created desc limit 200").all()).map((r) => parse<Run>(r)),
  get: (id: string) => { const r = db.prepare("select body from runs where id = ?").get(id); return r ? parse<Run>(r) : null; },
  // An update only, so a run deleted while it was working does not come back.
  add: (r: Run) => { db.prepare("insert into runs (id, client_id, created, body) values (?, ?, ?, ?)").run(r.id, r.clientId, r.created, JSON.stringify(r)); },
  save: (r: Run) => { db.prepare("update runs set body = ? where id = ?").run(JSON.stringify({ ...r, steps: r.steps.map(({ partial: _p, ...s }) => s) }), r.id); },
  remove: (id: string) => { db.prepare("delete from runs where id = ?").run(id); },
};

type Row = { body: string; password: string };
const asUser = (r: unknown) => (r ? parse<User>(r) : null);
export const users = {
  count: () => (db.prepare("select count(*) as n from users").get() as { n: number }).n,
  all: () => db.prepare("select body from users").all().map((r) => parse<User>(r)).sort((a, b) => a.name.localeCompare(b.name)),
  get: (id: string) => asUser(db.prepare("select body from users where id = ?").get(id)),
  find: (username: string) => { const r = db.prepare("select body, password from users where username = ?").get(username) as Row | undefined; return r ? { user: parse<User>(r), password: r.password } : null; },
  add: (u: User, password: string) => { db.prepare("insert into users (id, username, password, body) values (?, ?, ?, ?)").run(u.id, u.username, password, JSON.stringify(u)); return u; },
  save: (u: User) => { db.prepare("update users set body = ? where id = ?").run(JSON.stringify(u), u.id); return u; },
  setPassword: (id: string, password: string) => { db.prepare("update users set password = ? where id = ?").run(password, id); },
};

// Only a fingerprint of each sign-in is stored, so a copy of this file cannot be used to sign in.
export const sessions = {
  add: (token: string, userId: string, expires: number) => { db.prepare("delete from sessions where expires < ?").run(Date.now()); db.prepare("insert into sessions (token, user_id, expires) values (?, ?, ?)").run(token, userId, expires); },
  user: (token: string) => asUser(db.prepare("select users.body from sessions join users on users.id = sessions.user_id where sessions.token = ? and sessions.expires > ?").get(token, Date.now())),
  remove: (token: string) => { db.prepare("delete from sessions where token = ?").run(token); },
  removeUser: (userId: string) => { db.prepare("delete from sessions where user_id = ?").run(userId); },
};

// Nothing in the app edits or deletes these rows.
export const activity = {
  add: (user: Pick<User, "id" | "name"> | null, action: string, client: Pick<Client, "id" | "name"> | null = null, detail = "") => { db.prepare("insert into activity (at, user_id, user_name, action, client_id, client_name, detail) values (?, ?, ?, ?, ?, ?, ?)").run(new Date().toISOString(), user?.id ?? null, user?.name ?? "Ad Desk", action, client?.id ?? null, client?.name ?? null, detail); },
  page: (before: number) => db.prepare("select id, at, user_name as userName, action, client_name as clientName, detail from activity where id < ? order by id desc limit 100").all(before) as unknown as Event[],
  // AI uses since midnight on this computer. Counted here so deleting a run does not hand back its use.
  usedToday: (userId: string) => { const d = new Date(); d.setHours(0, 0, 0, 0); return (db.prepare("select count(*) as n from activity where user_id = ? and at >= ? and action in ('Started a run', 'Started a final check', 'Asked a question')").get(userId, d.toISOString()) as { n: number }).n; },
};

// Work does not survive a restart, so anything left running is marked honestly.
for (const r of runs.list()) {
  if (r.status !== "running") continue;
  const message = "The app restarted while this was working. Run it again.";
  const checking = r.steps.find((s) => s.id === "check" && s.status !== "done");
  for (const s of r.steps) if (s.status === "running" || s.status === "waiting") s.status = "stopped";
  // The work itself had finished. Only the optional check was lost.
  if (checking) { checking.error = "The app restarted during the check. Check it again."; runs.save({ ...r, status: "done" }); continue; }
  runs.save({ ...r, status: "failed", error: message, finished: new Date().toISOString() });
}
