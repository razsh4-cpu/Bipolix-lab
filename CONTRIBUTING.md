# Upgrading the dashboard with Claude

Any staff member can propose a change to the dashboard (a new screen, a button, a field) by asking
their own Claude. The change arrives as a pull request, and it reaches the live site only after the
admin approves and merges it. The in-app guide for staff is at `/upgrade` (Hebrew).

## For a staff member

1. Have a free GitHub account and a Claude account (claude.ai).
2. Accept the admin's invitation to this repository (GitHub sends it by email).
3. Open https://claude.ai/code, connect GitHub when asked, and choose this repository.
4. Describe the change in Hebrew. Claude follows the rules in `CLAUDE.md`, builds the change, and
   opens a pull request.
5. The admin reviews it. You will see the change on the site once it is merged.

## For the admin (one-time setup)

1. Repository → Settings → Collaborators → Add people: invite each staff member's GitHub user
   (role: Write).
2. Repository → Settings → Rules → Rulesets → New branch ruleset, target the default branch, and turn
   on: Restrict deletions, Block force pushes, Require a pull request before merging with 1 required
   approval, and Require review from Code Owners. Add yourself to the bypass list so you can still
   merge your own changes. (Free on public repositories; private repositories need GitHub Pro.)
3. Preview deploys never touch the live database (see `scripts/vercel-db-setup.mjs`). Optional: give
   the Vercel Preview environment its own Neon branch as `DATABASE_URL`, plus `PREVIEW_DB_MIGRATE=1`,
   so previews of changes with migrations work fully.
