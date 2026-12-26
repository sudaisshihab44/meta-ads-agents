# Control: plan (Phase 0)

Status: Phase 0 draft, 25 Dec 2026. No app code written.

## 1. What exists

| Item | State |
|---|---|
| `reference/dashboard-main.html` | Agency design, Overview/Agents/Skills/Runs/Clients. Matches the earlier static version, not the interactive rebuild in the Claude artifact. Keep layout and wording; replace sample data. |
| `reference/client-portal.html` | Mobile portal, Home/Work/Reports/Messages, Approve and Request change. Same caveat as above. |
| `reference/ad-research-demo.html` | Competitor research demo with rule-based tagger and score. Replace the rule tagger with Haiku plus schema validation. |
| Meta Ads plugin | Installed at `/root/.claude/plugins/synced/…/meta-ads`. Version 1.0.0, MIT, 16 skills, 9 agents. |

## 2. Plugin inventory and workflow mapping

Count check: 16 skills (orchestrator `meta-ads` plus 15 sub-skills) and 9 agents. This matches the prompt.

| # | Workflow | Skills (plugin) | Agents (plugin) | Output |
|---|---|---|---|---|
| 1 | Onboard | meta-dna, meta-plan | meta-creative-strategist | Brand profile, media plan |
| 2 | Research | meta-competitor | none | Tagged and scored competitor ads |
| 3 | Audit | meta-ads, meta-audit, meta-analyze, meta-capi, meta-attribution, meta-landing | meta-audit-core, meta-audit-tracking, meta-audit-budget, meta-audit-creative, meta-audit-compliance | One health score, one ranked fix list |
| 4 | Create | meta-create, meta-generate, meta-photoshoot | meta-creative-strategist, meta-copy-writer, meta-visual-designer, meta-format-adapter | Concepts, copy, images, spec check |
| 5 | Test | meta-test | none | Test plan, sample size, stop date |
| 6 | Optimise | meta-budget, meta-creative, meta-math | meta-audit-budget, meta-audit-creative | Pause, scale, refresh proposals |

Coverage check: every one of the 16 skills and 9 agents appears in at least one workflow.
- Skills: 6 (audit) + 2 (onboard) + 1 (research) + 3 (create) + 1 (test) + 3 (optimise) = 16.
- Agents: 5 (audit) + 4 (create, with strategist shared with onboard) = 9.
- `meta-audit-budget` and `meta-audit-creative` run in both Audit and Optimise. The Audit run is the single one; Optimise reuses its output.

Excluded from the app: `anthropic-skills:chrome-browser` (not part of the Meta plugin).

## 3. Phases

Each phase ends with its check and a stop for your go-ahead.

- **Phase 0 (this document).** Inspect, verify section 3 facts, check licence, write three docs.
- **Phase 1. Foundation.** Repo, environments, auth, roles, Postgres with RLS, app shell in both layouts. Check: cross-tenant read and write tests fail, build and CI pass.
- **Phase 2. Research, end to end.** Section 6.3 for one competitor, through the `AdSource` interface. Check: one real Indian brand returns tagged ads in under 2 minutes, and a second run makes no new tagging calls.
- **Phase 3. Read-only Meta.** OAuth, account selection, insights sync, profit engine, client home. Check: 7 days of spend match Ads Manager for the same dates, time zone and attribution setting.
- **Phase 4. Agents.** Worker, registry, six workflows, Runs screen, cost limits. Check: an audit on your own account produces one score with evidence per finding.
- **Phase 5. Create and launch.** Builder, approvals, executor, caps, kill switch, undo. Check on your own account: a campaign is created PAUSED and read back correctly. Tests prove refusal for a changed payload, missing approval, exceeded cap and repeated request.
- **Phase 6. Optimise and report.** Rules, alerts, reports, actual-sales comparison. Check: replayed data triggers each rule once with the right numbers.
- **Phase 7. Production.** Security review, load test, tested restore, monitoring, runbook, App Review pack, staging then production. Check: written go-live list, each item passed or named open.

## 4. Open risks

Ordered by severity.

1. **Plugin agents have shell and write access (high).** All 9 agents list `Bash` and/or `Write` (`Read, Bash, Write, Glob, Grep` for the five audit agents). Prompt rule 1 says agents must have no way to change an ad account. Mitigation: run agents with an SDK tool allowlist that excludes Bash and any Meta write tool, and enforce it in the worker, not just in the prompt. Verify by test in Phase 4.
2. **Plugin browser and URL fetch (high).** `meta-dna` uses Playwright to open arbitrary website URLs. `scripts/fetch_page.py` and `capture_screenshot.py` fetch URLs. A competitor or client URL could point at internal addresses (SSRF) or hostile pages (prompt injection). Mitigation: no Playwright or direct fetch in the worker. Brand and landing capture goes through a sandboxed fetcher with a private-network block and no shell. Rule 7 applies to any page content.
3. **Scraping rule (medium).** `meta-competitor` points at `facebook.com/ads/library`. Rule 9 forbids scraping the Ad Library site. Mitigation: `meta-competitor` must take input only from `AdSource` adapters, never from the web page.
4. **Image tooling is a separate dependency (medium).** `meta-generate` and `meta-photoshoot` need banana-claude. The plugin's own `generate_image.py` is labelled DEPRECATED and uses `requests.get`. Mitigation: keep both skills off and say why in the UI, as the prompt asks. Do not use `generate_image.py`.
5. **Two Meta documents disagree on check count (low, but confirm).** `CLAUDE.md` and the skill text say 130+ checks. `CHANGELOG.md` for 1.0.0 says a 50-check Meta catalog. The score in the app must rest on one catalog. Decision needed: which catalog we treat as authoritative. I suggest the one that the tests check (`tests/fixtures/check-catalog.yaml`), after reading it.
6. **Plugin audit is manual-first (medium).** The plugin's MCP guide says it works from pasted exports by default. Live data needs our own sync. This is already in the plan (Phase 3), but the audit's score inputs must come from our database, not from the plugin's own reading.
7. **Graph API version (medium, needs your decision).** The prompt says pin v26.0. Meta's versioning page now says the current Marketing API version is v27.0 (released 4 Nov 2026). Section on version choice in `docs/META_ACCESS.md`.
8. **Rate of change in Meta's API (ongoing).** Several v26/v27 changes alter defaults for ads created through the API, such as Product showcase and device expansion. The executor must set these explicitly, not inherit them.
9. **Model choice (low).** Each plugin agent sets its own model in frontmatter: strategist Opus, format-adapter Haiku, the other seven Sonnet. Our rule (prompt section 5) is Haiku for tagging and spec checks, Sonnet for most work, Opus only for strategy and the final audit summary. The worker must set models from environment variables and ignore plugin frontmatter. Phase 4 test.
10. **Licence (cleared, with a condition).** MIT. Commercial hosted use is allowed. Condition: keep the copyright and permission notice in `vendor/meta-ads/LICENSE`.
11. **Full text read incomplete.** Phase 0 asks for every SKILL.md and agent file to be read. This pass checked names, descriptions, tool permissions, the MCP guide and risky patterns across the whole tree (about 197 KB of skill and agent text). The full body of each file still needs a read before Phase 1 starts. This is an open item, not done.
12. **Meta access depends on you (high, schedule risk).** Business Verification, App Review and Advanced Access can take days or weeks. See `docs/META_ACCESS.md`. Until approved, support only ad accounts you own or have a role on.

## 5. Decisions (recorded 25 Dec 2026, on your "run")

1. **Graph API version: v27.0.** Current per Meta. Pinned in one constant when Phase 1 starts. The explicit-value rule in ARCHITECTURE section 5 covers v27 default changes. Reversible: change the constant and re-test. Your prompt said v26.0; tell me if you want that instead.
2. **Licence: MIT, accepted.** Copy made to `vendor/meta-ads`, byte-identical to the installed plugin (diff checked). Keep `vendor/meta-ads/LICENSE` and its notice.
3. **Authoritative check catalog: the 50-check catalog** in `tests/fixtures/check-catalog.yaml`. The fixture lists 50 unique IDs (M01–M40 plus 10 hyphenated IDs), matches the 1.0.0 changelog, and is enforced by the plugin's pytest. "130+" appears only in marketing text. Only the 50 IDs are scored in the app.
4. **First client:** demo data until you name one.

## 5a. New risks from the agent review

13. **Agents read files from `~/.claude/skills/…`.** Strategist, copy-writer, visual-designer and format-adapter all point at paths that exist only on a machine with the plugin installed as a global skill. Mitigation: the worker must map those paths to the run's copy of the plugin, or the agents fail silently. Phase 4 test.
14. **Visual designer falls back to a deprecated script.** When banana is unavailable, `meta-visual-designer` tells the user to use `scripts/generate_image.py`, which needs `GOOGLE_API_KEY` and is labelled DEPRECATED. Mitigation: the fallback is disabled in the worker config. No Google key is used.
15. **Agents write files to the working folder.** Output files such as `campaign-brief.md` and `generation-manifest.json` are the normal pattern. This fits the per-run folder design, but the folder must be deleted after parsing (prompt section 5).
16. **Audit agents run `Bash`.** The five audit agents list `Bash` for calculations. Mitigation: deterministic maths moves to tested TypeScript (prompt section 5, `meta-math` rule), and `Bash` is removed from the allowlist. Phase 4 test.

## 6. Status

Phase 0 complete, with one gap: the full body of each skill is not yet read (agents and risky skills are done; see risk 11). No app code, no Meta calls, no ad account changes. Nothing is activated.

## 7. Not doing yet

No app code, no `vendor/` copy, no Meta API calls, no ad account changes. Nothing is activated.
