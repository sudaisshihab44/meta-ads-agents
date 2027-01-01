// Starts the backend (8787) and the frontend (5173) together. Ctrl+C stops both.
import { spawn } from "node:child_process";
// A launcher may set PORT for the website. The backend must not take it: the website looks for it on 8787.
const run = (dir, args) => spawn(process.execPath, args, { cwd: dir, stdio: "inherit", env: { ...process.env, PORT: "8787" } });
const children = [
  run("backend", ["--watch", "--env-file-if-exists=.env", "src/server.ts"]),
  run("frontend", ["node_modules/vite/bin/vite.js"]),
];
const stop = () => { for (const c of children) c.kill(); process.exit(); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
for (const c of children) c.on("exit", stop);
