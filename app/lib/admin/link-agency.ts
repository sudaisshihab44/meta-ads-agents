import type { Pool } from "pg";

export interface LinkInput { userId: string; email: string; agency: string }

// Makes a signed-in user the owner of an agency. Safe to repeat: nothing is duplicated.
// userId must be the user's Supabase ID, because the app looks people up by it.
export async function linkAgencyOwner(pool: Pool, { userId, email, agency }: LinkInput): Promise<{ orgId: string; created: boolean }> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("insert into users (id, email) values ($1, $2) on conflict (id) do update set email = excluded.email", [userId, email]);
    const existing = await client.query<{ org_id: string; name: string; role: string }>(
      "select m.org_id, o.name, m.role from memberships m join orgs o on o.id = m.org_id where m.user_id = $1", [userId]);
    if (existing.rows.length > 0) {
      const same = existing.rows.find((r) => r.name === agency && r.role === "owner");
      if (!same) throw new Error("This user already belongs to another agency. Nothing was changed.");
      await client.query("commit");
      return { orgId: same.org_id, created: false };
    }
    // Never join an existing agency by name alone: two agencies may share a name.
    const taken = await client.query("select 1 from orgs where name = $1", [agency]);
    if (taken.rowCount) throw new Error("An agency with this name already exists. Nothing was changed.");
    const { rows } = await client.query<{ id: string }>("insert into orgs (name) values ($1) returning id", [agency]);
    await client.query("insert into memberships (org_id, user_id, role) values ($1, $2, 'owner')", [rows[0].id, userId]);
    await client.query("commit");
    return { orgId: rows[0].id, created: true };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
