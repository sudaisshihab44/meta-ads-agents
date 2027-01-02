import { z } from "zod";
import { withUser } from "../db/tenant";
import type { Turn } from "../ask/question";

export type Ending = "done" | "cut" | "stopped";
export interface Exchange { id: string; agent: string; question: string; answer: string; ending: Ending; tookMs: number; kept: boolean; settled: number[]; atMs: number }
export interface Run extends Exchange { client: string | null }

type Row = { id: string; agent: string; question: string; answer: string; ending: Ending; took_ms: number; kept: boolean; settled: number[]; created_at: Date };
const COLUMNS = "m.id, m.agent, m.question, m.answer, m.ending, m.took_ms, m.kept, m.settled, m.created_at";
const toExchange = (r: Row): Exchange => ({ id: r.id, agent: r.agent, question: r.question, answer: r.answer, ending: r.ending, tookMs: r.took_ms, kept: r.kept, settled: r.settled, atMs: r.created_at.getTime() });
const Id = z.guid();

// The newest chats with every agent about one client (or about all clients), oldest first.
export async function listChats(userId: string, clientId: string | null, perAgent = 20): Promise<Exchange[]> {
  return withUser(userId, async (c) => (await c.query<Row>(
    `select * from (select ${COLUMNS}, row_number() over (partition by m.agent order by m.created_at desc, m.id) as n
       from agent_messages m where m.client_id is not distinct from $1::uuid) m where n <= $2 or kept order by created_at, id`, [clientId, perAgent])).rows.map(toExchange));
}

export async function listRuns(userId: string, limit = 50): Promise<Run[]> {
  return withUser(userId, async (c) => (await c.query<Row & { client: string | null }>(
    `select ${COLUMNS}, cl.name as client from agent_messages m left join clients cl on cl.id = m.client_id order by m.created_at desc, m.id limit $1`, [limit])).rows.map((r) => ({ ...toExchange(r), client: r.client })));
}

// What this agent remembers: the last five exchanges, shortened so one long answer cannot fill the next question.
export async function memory(userId: string, agent: string, clientId: string | null): Promise<Turn[]> {
  const { rows } = await withUser(userId, (c) => c.query<{ question: string; answer: string }>(
    "select question, left(answer, 12000) as answer from agent_messages where agent = $1 and client_id is not distinct from $2::uuid order by created_at desc, id limit 5", [agent, clientId]));
  return rows.reverse().flatMap((r): Turn[] => [{ role: "user", content: r.question }, { role: "assistant", content: r.answer }]);
}

export async function saveExchange(userId: string, orgId: string, e: { agent: string; clientId: string | null; question: string; answer: string; ending: Ending; tookMs: number }): Promise<Exchange> {
  return withUser(userId, async (c) => toExchange((await c.query<Row>(
    `insert into agent_messages as m (org_id, user_id, client_id, agent, question, answer, ending, took_ms) values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${COLUMNS}`,
    [orgId, userId, e.clientId, e.agent, e.question, e.answer.slice(0, 60_000), e.ending, Math.round(e.tookMs)])).rows[0]));
}

const changed = (userId: string, sql: string, params: unknown[]) => withUser(userId, async (c) => ((await c.query(sql, params)).rowCount ?? 0) > 0);

export async function keepExchange(userId: string, id: string, kept: boolean): Promise<boolean> {
  return Id.safeParse(id).success && changed(userId, "update agent_messages set kept = $2 where id = $1", [id, kept]);
}

export async function settleHandoff(userId: string, id: string, index: number): Promise<boolean> {
  if (!Id.safeParse(id).success || !Number.isInteger(index) || index < 0 || index > 9) return false;
  return changed(userId, "update agent_messages set settled = array_append(array_remove(settled, $2::smallint), $2::smallint) where id = $1", [id, index]);
}

// Saved results stay.
export async function clearChat(userId: string, agent: string, clientId: string | null): Promise<void> {
  if (clientId !== null && !Id.safeParse(clientId).success) return;
  await changed(userId, "delete from agent_messages where agent = $1 and client_id is not distinct from $2::uuid and not kept", [agent, clientId]);
}
