import { withUser } from "../db/tenant";

// Resolves a signed-in user to their agency org and role. Clients and non-members resolve to null.
export interface AgencyContext {
  orgId: string;
  role: "owner" | "manager" | "analyst";
}

export async function agencyContextFor(userId: string): Promise<AgencyContext | null> {
  return withUser(userId, async (client) => {
    const { rows } = await client.query<{ org_id: string; role: AgencyContext["role"] }>(
      "select org_id, role from memberships where user_id = $1 and role in ('owner', 'manager', 'analyst') limit 1",
      [userId],
    );
    if (rows.length === 0) return null;
    return { orgId: rows[0].org_id, role: rows[0].role };
  });
}

export interface CompetitorRow {
  id: string;
  name: string;
  pageId: string;
  country: string;
}

// Row-level security does the scoping: only the caller's org's competitors come back.
export async function listCompetitors(userId: string): Promise<CompetitorRow[]> {
  return withUser(userId, async (client) => {
    const { rows } = await client.query<{ id: string; name: string; page_id: string; country: string }>(
      "select id, name, page_id, country from competitors order by name",
    );
    return rows.map((r) => ({ id: r.id, name: r.name, pageId: r.page_id, country: r.country }));
  });
}

export interface ScoredAdRow {
  id: string;
  name: string; // page name, as Meta gives it
  group: string; // hook type from the tag, or "untagged"
  total: number;
  longevity: number;
  hookRepetition: number;
  fit: number;
  confidence: "high" | "medium" | "low";
}

// Only ads that have a score. Untagged ads count as low confidence, never as a guessed hook type.
export async function listScoredAds(userId: string, clientId: string | null = null): Promise<ScoredAdRow[]> {
  return withUser(userId, async (client) => {
    const { rows } = await client.query<{
      id: string; page_name: string; hook: string | null; conf: string | null;
      total: string; longevity: string; hook_repetition: string; fit: string;
    }>(
      `select ca.id, ca.page_name,
              t.tag->>'hook_type' as hook, t.tag->>'confidence' as conf,
              s.total, s.longevity, s.hook_repetition, s.fit
         from ad_scores s
         join competitor_ads ca on ca.id = s.competitor_ad_id
         left join lateral (
           select tag from ad_tags where competitor_ad_id = ca.id order by created_at desc limit 1
         ) t on true
        where $1::uuid is null or exists (select 1 from competitors co where co.id = ca.competitor_id and co.client_id = $1)`, [clientId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.page_name,
      group: r.hook ?? "untagged",
      total: Number(r.total),
      longevity: Number(r.longevity),
      hookRepetition: Number(r.hook_repetition),
      fit: Number(r.fit),
      confidence: r.hook && (r.conf === "high" || r.conf === "medium") ? r.conf : "low",
    }));
  });
}

export async function agencyName(userId: string): Promise<string | null> {
  return withUser(userId, async (c) => (await c.query<{ name: string }>(
    "select name from orgs where app_agency_role(id) is not null limit 1")).rows[0]?.name ?? null);
}
