import { migrate } from "../lib/admin/migrate";
import { ownerPool } from "../lib/db/owner";

async function main() {
  await migrate(ownerPool(), console.log);
  await ownerPool().end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
