// Keeps tests away from the real database and keys.
process.env.DB_FILE = ":memory:";
for (const k of ["OPENCODE_API_KEY", "ANTHROPIC_API_KEY", "OPENCODE_PLAN", "OPENCODE_MODEL", "DEFAULT_MODEL", "CHECK_MODEL", "PUBLIC_URL", "HOST", "PORT"]) delete process.env[k];
