# Ad Desk

A website that runs Meta ads agents using an OpenCode key, a Claude API key, or both. It plans campaigns, writes ad copy, scores competitor ads, audits exported results and suggests changes. It never connects to or changes an ad account.

## Start it

You need Node 24 or newer.

1. Install the parts (first time only): `npm run setup`
2. Copy `backend/.env.example` to `backend/.env` and paste a key after `OPENCODE_API_KEY=` or `ANTHROPIC_API_KEY=`.
3. Run `npm run dev` and open http://localhost:5173.
4. Create the first admin, then open Settings and check your key.

To run the built version on one address instead: `npm run build`, then `npm start`, then open http://localhost:8787.

## Settings (`backend/.env`)

| Name | Meaning |
|---|---|
| `OPENCODE_API_KEY` | OpenCode key. Only the backend reads it. |
| `ANTHROPIC_API_KEY` | Claude API key from the Claude Console. Paid by use. Adds Opus, Sonnet and Haiku to the model lists. |
| `OPENCODE_PLAN` | `go` (default) for an OpenCode Go key, `zen` for a pay-per-use OpenCode key. |
| `DEFAULT_MODEL` | Model used when nobody picks one: `glm-5.3`, or `claude-opus-5-6` if there is only a Claude key. |
| `CHECK_MODEL` | Model for the optional final check on a finished run. Same defaults. |
| `PUBLIC_URL` | The `https://` address other people use. Leave it out to keep the app on this computer. |

OpenCode describes Go as a plan for coding agents and monitors traffic. If it objects to this use, switch to `zen` with a pay-per-use key.

## People and security

- Admins manage people and clients, see everything and read the activity record. Members only see the clients they are given.
- New people get a temporary password and must choose their own. Five wrong passwords lock a username for 15 minutes. Sign-ins last 12 hours.
- Each run, final check or question counts towards a person's daily AI limit, 40 unless changed.
- Emails, phone numbers, card numbers and PANs typed into a form are caught before sending. In saved client details, web pages and past reports they are hidden from the AI. Names and postal addresses cannot be spotted.
- Forgotten admin password: run `npm run reset-password -- <username>` on the computer that holds the app.

To let a team in, run an HTTPS proxy on the same computer that passes your address to port 8787, set `PUBLIC_URL`, then `npm run build` and `npm start`. The backend window shows a setup code for the first admin. Keep it on a private network, encrypt the disk, and back up `backend/data`, which is not encrypted by the app.

## How it is built

- `backend/`: Express and TypeScript, with data in SQLite at `backend/data/ad-desk.db`.
  - `src/workflows.ts`: the workflows, their forms, steps and prompts.
  - `src/runner.ts`: runs steps, retries badly formed answers once, and saves progress.
  - `src/models.ts`: picks the service. `src/opencode.ts` and `src/claude.ts` are the only files that talk to them.
  - `src/auth.ts`: passwords, sign-ins, roles and limits. `src/personal.ts`: finds personal details.
  - `src/calc.ts`: profit, sample size and scores. Models never do the sums.
  - `vendor/meta-ads/`: agent and skill text from the Meta Ads plugin, MIT licence included.
- `frontend/`: React and Vite.

Run the tests with `npm test`. They use a pretend OpenCode and Claude, so they cost nothing.
