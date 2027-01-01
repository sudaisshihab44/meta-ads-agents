// For a forgotten admin password. Run on the computer that holds the app: npm run reset-password -- <username>
import { hashPassword, temporaryPassword } from "./auth.ts";
import { activity, sessions, users } from "./db.ts";

const found = users.find((process.argv[2] ?? "").trim().toLowerCase());
if (!found) { console.error(`Give one of these usernames: ${users.all().map((u) => u.username).join(", ") || "none yet"}`); process.exit(1); }
const password = temporaryPassword();
users.setPassword(found.user.id, await hashPassword(password));
users.save({ ...found.user, active: true, mustChange: true });
sessions.removeUser(found.user.id);
activity.add(null, "Reset a password", null, `${found.user.name} (${found.user.username}), from the computer itself`);
console.log(`Temporary password for ${found.user.username}: ${password}`);
