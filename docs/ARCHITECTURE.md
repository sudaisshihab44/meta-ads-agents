# Control: architecture (Phase 0 draft)

Stack as the prompt specifies. No changes proposed. Two design points need care and are called out below.

## 1. Components

```
Browser (agency app, 1280 px; client portal, 390 px)
   │  HTTPS, Supabase Auth session
   ▼
Next.js (App Router) ── server actions / route handlers ── Zod at every boundary
   │                         │
   │                         ▼
   │                   Supabase Postgres (RLS on every table)
   │                         ▲
   │                         │ service role, scoped per job
   ▼                         │
pg-boss queue ───────▶ Node worker (long-running, separate deploy)
                             │  Claude Agent SDK, plugin loaded from vendor/meta-ads
                             │  Plain Claude API (structured output) for tagging
                             │  Meta Marketing API v27.0 (pinned in one constant)
                             │  Meta Ads MCP (mcp.facebook.com/ads), read-only use
                             ▼
                        Executor (plain tested code) ── only writer to Meta
```

Serverless requests never run agents. A request enqueues a job and returns. The worker runs the job and writes results to Postgres. The UI reads results.

## 2. Trust boundaries

| Boundary | Rule |
|---|---|
| Browser → server | Session from Supabase Auth. Every request is checked against membership and role. |
| Server → Postgres | RLS on every table with `org_id`, and `client_id` where relevant. The worker uses a service role, which **bypasses RLS**, so the worker must add the org and client filters itself, and tests must cover it. See design point A. |
| Worker → model | Prompt carries outside text (ad copy, pages, comments) only inside marked data blocks. Output must pass a Zod schema. Retry once, then Failed. |
| Model → Meta | None. Agents return proposals. |
| Proposal → Meta | Executor only: policy checks, approval hash match, spend cap, kill-switch state, idempotency key, then write, read-back, audit. |

## 3. Agent runs

Each run has:
- a fresh temporary folder, deleted after the output is parsed into the database; no folder is shared between clients;
- a tool allowlist. **Plugin agents must not receive `Bash`, `Write` beyond the run folder, or any Meta write tool.** Phase 4 test proves this;
- a turn limit, a timeout and a cost limit;
- a log row with model, tokens, cost, status and output (on the Runs screen).

Model per agent comes from an environment variable, not from plugin frontmatter (see PLAN risk 9).

## 4. Workflow registry

`capabilities` table plus a typed config in code. Each row: skill or agent name, workflow, enabled flag (with reason when off), model variable, tool allowlist, schema name. Six workflows, mapped in PLAN section 2.

Feature-off reasons that must show in the UI:
- `meta-generate`, `meta-photoshoot`: "Needs banana-claude image tool. Not configured."
- Any audit run without a connected account: "Not connected."

## 5. Executor

Sequence: proposal → policy checks → approval (user with right, hash of exact payload) → spend cap check (daily and monthly, per client) → kill-switch check → write with idempotency key → read back and compare → audit log (append-only).

- Created entities always PAUSED. Activation is a separate approved step.
- Before and after values stored; undo offered for budget and status changes.
- Half-created campaign: leave PAUSED and report what exists.
- Rate limits: exponential backoff with jitter, honouring Meta's usage headers.
- Set explicit values for every field where Meta's defaults changed in v26/v27 (for example Product showcase and device expansion). Do not inherit defaults.

## 6. Profit engine

Pure functions in `lib/profit/`, unit-tested, money as integer minor units with currency code (INR paise). Formulas as stated in the prompt, section 6.6. A zero or negative contribution stops budget suggestions.

## 7. Data

Tables from the prompt, section 7. Times stored in UTC; reporting days in the ad account's time zone. `audit_log` is append-only: no UPDATE or DELETE grants, enforced in Postgres.

## 8. Design points needing your review

**A. Service-role worker and RLS.** A Supabase service-role key bypasses RLS. If the worker queries with it, one bug can cross tenants. Proposed approach: the worker reads and writes through a per-job database role (or sets `request.jwt.claims` for each job) so RLS still applies, and the cross-tenant tests run against the worker too. This is a change to how the stack is used, so per your rule I am raising it rather than deciding it.

**B. Plugin in a hosted product.** The plugin was written for Claude Code and Cowork, with shell scripts and browser tools. We load only its skill and agent text through the SDK, with our own tool allowlist. Its scripts and Playwright usage are not used (PLAN risks 2 and 4). This keeps the plugin useful without giving it our machine.

## 9. Environments

Local, staging, production. Migrations in the repo. CI runs types, lint and tests. Secrets in `.env.local` (never in chat); `.env.example` kept current. Each env line the user must fill is listed in the README when Phase 1 starts.
