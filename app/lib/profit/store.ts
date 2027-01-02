import { z } from "zod";
import { withUser } from "../db/tenant";
import { agencyContextFor } from "../research/load";
import type { Result } from "../research/manage";
import type { OrderEconomics } from "./engine";

export interface ClientOverview { id: string; name: string; competitors: number; economics: OrderEconomics | null; updatedMs: number | null }

const SELECT = `select cl.id, cl.name, (select count(*)::int from competitors co where co.client_id = cl.id) as competitors,
  u.order_value_minor, u.margin_bp, u.fulfilment_minor, u.return_rate_bp, u.return_cost_minor, u.ad_tax_bp, u.agency_fee_minor, u.updated_at
  from clients cl left join unit_economics u on u.client_id = cl.id where app_agency_role(cl.org_id) is not null`;

type Row = { id: string; name: string; competitors: number; order_value_minor: string | null; margin_bp: number; fulfilment_minor: string; return_rate_bp: number; return_cost_minor: string; ad_tax_bp: number; agency_fee_minor: string; updated_at: Date };

function toOverview(r: Row): ClientOverview {
  return {
    id: r.id, name: r.name, competitors: r.competitors, updatedMs: r.updated_at?.getTime() ?? null,
    economics: r.order_value_minor === null ? null : {
      orderValueMinor: Number(r.order_value_minor), marginBp: r.margin_bp, fulfilmentMinor: Number(r.fulfilment_minor), returnRateBp: r.return_rate_bp,
      returnCostMinor: Number(r.return_cost_minor), adTaxBp: r.ad_tax_bp, agencyFeeMinor: Number(r.agency_fee_minor),
    },
  };
}

// Every business saved here, the one in use first. Normally there is only one.
export async function listClientOverviews(userId: string): Promise<ClientOverview[]> {
  return withUser(userId, async (c) => (await c.query<Row>(`${SELECT} order by cl.is_main desc, cl.created_at, cl.id`)).rows.map(toOverview));
}

// The business this team works on.
export async function getBusiness(userId: string): Promise<ClientOverview | null> {
  return (await listClientOverviews(userId))[0] ?? null;
}

export async function switchBusiness(userId: string, id: string): Promise<Result> {
  const context = await agencyContextFor(userId);
  if (!context || !(await getClientOverview(userId, id))) return { ok: false, message: "That business was not found." };
  if (context.role === "analyst") return { ok: false, message: "Only an owner or manager can switch the business." };
  await withUser(userId, async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext($1))", [`main:${context.orgId}`]);
    await c.query("update clients set is_main = false where org_id = $1 and is_main", [context.orgId]);
    await c.query("update clients set is_main = true where org_id = $1 and id = $2", [context.orgId, id]);
  });
  return { ok: true };
}

export async function getClientOverview(userId: string, id: string): Promise<ClientOverview | null> {
  if (!z.guid().safeParse(id).success) return null;
  return withUser(userId, async (c) => { const { rows } = await c.query<Row>(`${SELECT} and cl.id = $1`, [id]); return rows[0] ? toOverview(rows[0]) : null; });
}

export async function saveEconomics(userId: string, clientId: string, e: OrderEconomics): Promise<Result> {
  const context = await agencyContextFor(userId);
  if (!context || !(await getClientOverview(userId, clientId))) return { ok: false, message: "That business was not found." };
  if (context.role === "analyst") return { ok: false, message: "Only an owner or manager can change these numbers." };
  await withUser(userId, (c) => c.query(
    `insert into unit_economics (client_id, org_id, order_value_minor, margin_bp, fulfilment_minor, return_rate_bp, return_cost_minor, ad_tax_bp, agency_fee_minor)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (client_id) do update set order_value_minor = excluded.order_value_minor, margin_bp = excluded.margin_bp, fulfilment_minor = excluded.fulfilment_minor,
       return_rate_bp = excluded.return_rate_bp, return_cost_minor = excluded.return_cost_minor, ad_tax_bp = excluded.ad_tax_bp, agency_fee_minor = excluded.agency_fee_minor, updated_at = now()`,
    [clientId, context.orgId, e.orderValueMinor, e.marginBp, e.fulfilmentMinor, e.returnRateBp, e.returnCostMinor, e.adTaxBp, e.agencyFeeMinor]));
  return { ok: true };
}
