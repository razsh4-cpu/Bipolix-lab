# Upgrading the dashboard with Claude

Any signed-in staff member can change the dashboard itself (a new screen, a button, a field) by asking
their own Claude, without a GitHub account. Every change arrives as a pull request, the automatic
checks run on it, and it reaches the live site only after the admin merges it.

## How it works

1. The staff member adds the dashboard to their Claude once: Claude → Settings → Connectors →
   Add custom connector, with the address shown on the "הצעות לשיפור" page
   (`https://<site>/api/mcp`). Claude signs them in with their dashboard account and asks for consent.
   Custom connectors work on every Claude plan, including Free (one custom connector).
2. They describe the change in Hebrew. Their Claude reads the code through the connector
   (`get_guidelines`, `list_files`, `read_file`, `search_code`) and follows `CLAUDE.md`.
3. `propose_change` sends the complete new files. The dashboard checks them against
   `src/modules/upgrades/policy.ts`, commits them to a new `staff/<name>-<time>` branch with
   `GITHUB_UPGRADES_TOKEN`, and opens a pull request that names who asked.
4. `.github/workflows/checks.yml` runs typecheck, lint, tests and build. Their Claude reads the
   result with `proposal_status` and fixes failures with `update_proposal` (own open proposals only).
5. The admin reviews and merges. Only then does Vercel deploy it.

## Safety

- Staff never get GitHub access. The connector can only create `staff/*` branches and pull requests.
- Vercel does not deploy `staff/*` branches (`vercel.json`), so proposed code never runs against the
  live database before it is merged.
- Proposals may only touch `src/`, `tests/`, `public/`, `docs/`, `prisma/schema.prisma` and new
  migrations. Authentication, permissions, user management, the connector itself, `.github/`,
  `scripts/` and every root config file are blocked. New migrations may only add (no DROP, DELETE,
  UPDATE, RENAME, TRUNCATE or column type changes).
- The checks workflow runs without secrets and with read-only permissions.

## Admin setup (once)

1. GitHub → Settings → Developer settings → Fine-grained tokens → Generate: repository access
   "Only select repositories" → this repository; permissions Contents and Pull requests: Read and
   write, Actions and Checks: Read.
2. Vercel → Project → Settings → Environment Variables: `GITHUB_UPGRADES_TOKEN` = the token,
   environment **Production** only. Redeploy.
3. Recommended: GitHub → repository Settings → Rules → new branch ruleset on the default branch
   requiring a pull request before merging, so nothing reaches `main` without a pull request.
