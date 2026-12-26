import { z } from "zod";
import { linkAgencyOwner } from "../lib/admin/link-agency";
import { ownerPool } from "../lib/db/owner";

// npm run link-agency -- <Supabase user ID> <email> <agency name>
async function main() {
  const [userId, email, agency] = process.argv.slice(2);
  const input = z.object({ userId: z.guid(), email: z.email(), agency: z.string().trim().min(1) }).parse({ userId, email, agency });
  const result = await linkAgencyOwner(ownerPool(), input);
  console.log(result.created ? `Linked: owner of ${input.agency}.` : `Already the owner of ${input.agency}.`);
  await ownerPool().end();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
