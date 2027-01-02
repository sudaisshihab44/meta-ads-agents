import { z } from "zod";
import { withUser } from "../db/tenant";
import { isCountry } from "./countries";
import { agencyContextFor } from "./load";
import { parsePageId, parsePastedAds } from "./paste";

// Writes made by a signed-in agency user. Row-level security is the real gate; the checks here
// only turn refusals into plain messages.
export type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const NO_AGENCY = "Your account is not linked to a business.";
const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });
const Name = z.string().trim().min(1).max(100);
const Id = z.guid();

function pgCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
}

export interface ClientRow { id: string; name: string; competitors: number }

export async function listClients(userId: string): Promise<ClientRow[]> {
  return withUser(userId, async (c) => (await c.query<ClientRow>(
    `select cl.id, cl.name, (select count(*)::int from competitors co where co.client_id = cl.id) as competitors
       from clients cl where app_agency_role(cl.org_id) is not null order by lower(cl.name)`)).rows);
}

export async function addClient(userId: string, input: { name: string }): Promise<Result> {
  const name = Name.safeParse(input.name);
  if (!name.success) return fail("Type the business name, up to 100 characters.");
  const context = await agencyContextFor(userId);
  if (!context) return fail(NO_AGENCY);
  if (context.role === "analyst") return fail("Only an owner or manager can add the business.");
  return withUser(userId, async (c) => {
    const taken = await c.query("select 1 from clients where org_id = $1 and lower(name) = lower($2)", [context.orgId, name.data]);
    if (taken.rowCount) return fail(`${name.data} is already saved.`);
    await c.query("insert into clients (org_id, name) values ($1, $2)", [context.orgId, name.data]);
    return { ok: true };
  });
}

export async function renameClient(userId: string, input: { clientId: string; name: string }): Promise<Result> {
  if (!Id.safeParse(input.clientId).success) return fail("That business was not found.");
  const name = Name.safeParse(input.name);
  if (!name.success) return fail("Type the business name, up to 100 characters.");
  const context = await agencyContextFor(userId);
  if (!context) return fail(NO_AGENCY);
  if (context.role === "analyst") return fail("Only an owner or manager can rename the business.");
  return withUser(userId, async (c) => {
    const taken = await c.query("select 1 from clients where org_id = $1 and lower(name) = lower($2) and id <> $3", [context.orgId, name.data, input.clientId]);
    if (taken.rowCount) return fail(`${name.data} is already saved.`);
    const { rowCount } = await c.query("update clients set name = $1 where id = $2 and org_id = $3", [name.data, input.clientId, context.orgId]);
    return rowCount ? { ok: true } : fail("That business was not found.");
  });
}

const sameName = (typed: string, name: string) => typed.trim().toLowerCase() === name.trim().toLowerCase();

// Deletes a client with everything saved for it, all or nothing. The typed name guards against a slip.
export async function deleteClient(userId: string, input: { clientId: string; typedName: string }): Promise<Result> {
  if (!Id.safeParse(input.clientId).success) return fail("That business was not found.");
  const context = await agencyContextFor(userId);
  if (!context) return fail(NO_AGENCY);
  if (context.role === "analyst") return fail("Only an owner or manager can delete a business.");
  try {
    return await withUser(userId, async (c) => {
      const { rows } = await c.query<{ name: string }>("select name from clients where id = $1 and org_id = $2 for update", [input.clientId, context.orgId]);
      if (!rows[0]) return fail("That business was not found.");
      if (!sameName(input.typedName, rows[0].name)) return fail(`Nothing was deleted. Type ${rows[0].name} exactly.`);
      await c.query("delete from competitor_ads where competitor_id in (select id from competitors where client_id = $1)", [input.clientId]);
      await c.query("delete from competitors where client_id = $1", [input.clientId]);
      const { rowCount } = await c.query("delete from clients where id = $1", [input.clientId]);
      if (!rowCount) throw new Error("client delete was refused"); // undoes the two deletes above
      return { ok: true };
    });
  } catch (error) {
    if (pgCode(error) === "23503") return fail("Nothing was deleted. Someone still has a login for this business.");
    throw error;
  }
}

export async function addCompetitor(userId: string, input: { clientId: string; name: string; page: string; country: string }): Promise<Result<{ id: string }>> {
  if (!Id.safeParse(input.clientId).success) return fail("Add your business first.");
  const name = Name.safeParse(input.name);
  if (!name.success) return fail("Type the competitor's name, up to 100 characters.");
  const pageId = parsePageId(input.page);
  if (!pageId) return fail("I could not find a page ID there. Open their page in the Ad Library and copy the whole address, or type the page's ID number.");
  if (!isCountry(input.country)) return fail("Choose a country.");
  const context = await agencyContextFor(userId);
  if (!context) return fail(NO_AGENCY);
  try {
    return await withUser(userId, async (c) => {
      const { rows } = await c.query<{ id: string }>(
        "insert into competitors (org_id, client_id, name, page_id, country) values ($1, $2, $3, $4, $5) returning id",
        [context.orgId, input.clientId, name.data, pageId, input.country]);
      return { ok: true as const, id: rows[0].id };
    });
  } catch (error) {
    if (pgCode(error) === "23505") return fail("That page and country are already saved.");
    if (pgCode(error) === "23503") return fail("That business was not found.");
    throw error;
  }
}

export async function updateCompetitor(userId: string, input: { competitorId: string; name: string; page: string; country: string }): Promise<Result> {
  if (!Id.safeParse(input.competitorId).success) return fail("That competitor was not found.");
  const name = Name.safeParse(input.name);
  if (!name.success) return fail("Type the competitor's name, up to 100 characters.");
  const pageId = parsePageId(input.page);
  if (!pageId) return fail("I could not find a page ID there. Open their page in the Ad Library and copy the whole address, or type the page's ID number.");
  if (!isCountry(input.country)) return fail("Choose a country.");
  if (!(await agencyContextFor(userId))) return fail(NO_AGENCY);
  try {
    return await withUser(userId, async (c) => {
      const { rows } = await c.query<{ page_id: string }>("select page_id from competitors where id = $1 for update", [input.competitorId]);
      if (!rows[0]) return fail("That competitor was not found.");
      if (rows[0].page_id !== pageId) {
        // The saved ads came from the old page, so moving them to a new one would mislabel them.
        const ads = await c.query("select 1 from competitor_ads where competitor_id = $1 limit 1", [input.competitorId]);
        if (ads.rowCount) return fail("Nothing was changed. The saved ads came from the old page. Remove them first, or add the new page as another competitor.");
      }
      await c.query("update competitors set name = $1, page_id = $2, country = $3 where id = $4", [name.data, pageId, input.country, input.competitorId]);
      await c.query("update competitor_ads set page_name = $1 where competitor_id = $2 and source = 'manual'", [name.data, input.competitorId]);
      return { ok: true };
    });
  } catch (error) {
    if (pgCode(error) === "23505") return fail("That page and country are already saved.");
    throw error;
  }
}

export async function deleteCompetitor(userId: string, input: { competitorId: string; typedName: string }): Promise<Result> {
  if (!Id.safeParse(input.competitorId).success) return fail("That competitor was not found.");
  return withUser(userId, async (c) => {
    const { rows } = await c.query<{ name: string }>("select name from competitors where id = $1 for update", [input.competitorId]);
    if (!rows[0]) return fail("That competitor was not found.");
    if (!sameName(input.typedName, rows[0].name)) return fail(`Nothing was deleted. Type ${rows[0].name} exactly.`);
    await c.query("delete from competitor_ads where competitor_id = $1", [input.competitorId]);
    const { rowCount } = await c.query("delete from competitors where id = $1", [input.competitorId]);
    if (!rowCount) throw new Error("competitor delete was refused"); // undoes the delete above
    return { ok: true };
  });
}

export interface CompetitorDetail { id: string; name: string; pageId: string; country: string; clientName: string }

export async function getCompetitor(userId: string, id: string): Promise<CompetitorDetail | null> {
  if (!Id.safeParse(id).success) return null;
  return withUser(userId, async (c) => (await c.query<CompetitorDetail>(
    `select co.id, co.name, co.page_id as "pageId", co.country, cl.name as "clientName"
       from competitors co join clients cl on cl.id = co.client_id where co.id = $1`, [id])).rows[0] ?? null);
}

export interface SavedAd { id: string; bodyText: string | null; linkTitle: string; startMs: number; snapshotUrl: string }

export async function listAds(userId: string, competitorId: string): Promise<SavedAd[]> {
  if (!Id.safeParse(competitorId).success) return [];
  return withUser(userId, async (c) => {
    const { rows } = await c.query<{ id: string; body_text: string | null; link_title: string; delivery_start_ms: string; snapshot_url: string }>(
      "select id, body_text, link_title, delivery_start_ms, snapshot_url from competitor_ads where competitor_id = $1 order by delivery_start_ms, id", [competitorId]);
    return rows.map((r) => ({ id: r.id, bodyText: r.body_text, linkTitle: r.link_title, startMs: Number(r.delivery_start_ms), snapshotUrl: r.snapshot_url }));
  });
}

export async function addPastedAds(userId: string, input: { competitorId: string; text: string; fallbackDate?: string }, nowMs = Date.now()): Promise<Result<{ added: number; updated: number }>> {
  const competitor = await getCompetitor(userId, input.competitorId);
  const context = await agencyContextFor(userId);
  if (!competitor || !context) return fail("That competitor was not found.");
  const parsed = parsePastedAds({ text: input.text, fallbackDate: input.fallbackDate, pageId: competitor.pageId, pageName: competitor.name, nowMs });
  if (parsed.problems.length) return fail(`Nothing was saved. ${parsed.problems.slice(0, 5).join(" ")}`);
  let added = 0;
  let updated = 0;
  try {
    await withUser(userId, async (c) => {
      for (const ad of parsed.ads) {
        const { rows } = await c.query<{ inserted: boolean }>(
          `insert into competitor_ads (org_id, competitor_id, ad_id, page_id, page_name, link_title, body_text, delivery_start_ms, snapshot_url, source)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           on conflict (org_id, ad_id) do update
             set body_text = excluded.body_text, delivery_start_ms = excluded.delivery_start_ms, snapshot_url = excluded.snapshot_url, fetched_at = now()
             where competitor_ads.competitor_id = excluded.competitor_id
           returning (xmax = 0) as inserted`,
          [context.orgId, competitor.id, ad.adId, ad.pageId, ad.pageName, ad.linkTitle, ad.bodyText, ad.deliveryStartMs, ad.snapshotUrl, ad.source]);
        // No row back: this agency already holds the ad under another competitor entry.
        if (rows.length === 0) throw new SavedElsewhere();
        if (rows[0].inserted) added += 1; else updated += 1;
      }
    });
  } catch (error) {
    if (error instanceof SavedElsewhere) return fail("Nothing was saved. One of these ads is already saved under another competitor.");
    throw error;
  }
  return { ok: true, added, updated };
}

class SavedElsewhere extends Error {}

export async function removeAd(userId: string, adId: string): Promise<Result> {
  if (!Id.safeParse(adId).success) return fail("That ad was not found.");
  return withUser(userId, async (c) => {
    const { rowCount } = await c.query("delete from competitor_ads where id = $1", [adId]);
    return rowCount ? { ok: true } : fail("That ad was not found.");
  });
}

export interface CompetitorOverview { id: string; name: string; country: string; clientName: string; ads: number; oldestMs: number | null }

export async function listCompetitorOverviews(userId: string, clientId: string | null = null): Promise<CompetitorOverview[]> {
  return withUser(userId, async (c) => {
    const { rows } = await c.query<{ id: string; name: string; country: string; client: string; ads: number; oldest: string | null }>(
      `select co.id, co.name, co.country, cl.name as client, count(a.id)::int as ads, min(a.delivery_start_ms) as oldest
         from competitors co join clients cl on cl.id = co.client_id left join competitor_ads a on a.competitor_id = co.id
        where $1::uuid is null or co.client_id = $1
        group by co.id, cl.name order by lower(co.name), co.country`, [clientId]);
    return rows.map((r) => ({ id: r.id, name: r.name, country: r.country, clientName: r.client, ads: r.ads, oldestMs: r.oldest === null ? null : Number(r.oldest) }));
  });
}

export interface TopAd { id: string; competitorId: string; competitor: string; text: string; startMs: number }

// The ads that started longest ago: often the ones a competitor keeps paying for.
export async function listLongestAds(userId: string, limit: number, clientId: string | null = null): Promise<TopAd[]> {
  return withUser(userId, async (c) => {
    const { rows } = await c.query<{ id: string; competitor_id: string; name: string; text: string; start: string }>(
      `select a.id, a.competitor_id, co.name, coalesce(nullif(a.body_text, ''), a.link_title) as text, a.delivery_start_ms as start
         from competitor_ads a join competitors co on co.id = a.competitor_id
        where $2::uuid is null or co.client_id = $2 order by a.delivery_start_ms, a.id limit $1`, [limit, clientId]);
    return rows.map((r) => ({ id: r.id, competitorId: r.competitor_id, competitor: r.name, text: r.text, startMs: Number(r.start) }));
  });
}
