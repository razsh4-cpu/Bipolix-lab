@AGENTS.md

# Working on LabOps

LabOps is the live management dashboard of a mobile technology lab (a truck with 3D printers, laser
cutters, a CNC and a Cricut). It runs at https://bipolix-lab.vercel.app and every merge to `main`
goes live immediately. Read README.md for the stack and the design rules.

## How you reach the code

You are either working in a clone of this repository, or through the dashboard connector (tools such as
`read_file` and `propose_change`). Through the connector you cannot run anything: read the existing code
carefully before changing it, send complete files, then check `proposal_status` and fix what failed.

## Who you are working for

The person asking you for a change is usually a staff member of the lab (an instructor or operator),
not a developer. They describe what they want in Hebrew.

- Answer them in simple Hebrew, without jargon. Do not ask them technical questions you can answer
  by reading the code; ask only about what they want the screen to do.
- If the request is unclear, describe in one or two sentences what you plan to build and wait for
  their yes before writing code.
- The repository owner (Raz, the admin) reviews and approves every change. Nothing the staff member
  asks for reaches the live site until Raz merges the pull request. Tell the staff member this at
  the end.

## Hard rules

1. **Never push to `main`, never merge, never approve.** Work on a new branch and open a pull request
   (through the connector, `propose_change` does this for you).
   One pull request per request, kept small.
2. **Never delete or rewrite data.** Database migrations must be additive only: add tables, add
   nullable columns or columns with defaults, add enum values. Never drop, rename or change the type
   of a column or table, and never edit or rename an existing migration folder.
3. **No new paid services, API keys, external accounts or environment variables.** If the request
   needs one, stop and explain that Raz has to decide.
4. **Do not touch** authentication (`src/lib/auth*.ts`, `src/app/api/auth`), permissions
   (`src/lib/permissions.ts`), user management (`src/app/(app)/users`), `scripts/bootstrap.ts`,
   `scripts/vercel-db-setup.mjs`, `vercel.json`, `.github/` or `src/modules/upgrades/`, unless the request
   is explicitly about them; if it is, say so clearly in the pull request. (The connector refuses them.)
5. **Keep permissions.** Every change of data goes through a server action that checks the user's
   role with `requirePermission` / `can`. Guests (public view) and viewers stay read-only.
6. **Hebrew, right to left.** All user-facing text is professional Hebrew. Code, identifiers,
   comments and commit messages are in English.
7. **No invented data.** Do not seed fake equipment, materials, people or numbers into migrations.
   Demo data belongs only in `scripts/seed-demo.ts`.
8. The app must work on a phone and on a desktop.

## Before opening the pull request

Run and fix until they pass:

```bash
npm run typecheck
npm run lint
npm test     # needs PostgreSQL with a database whose name ends in _test, see README
npm run build
```

If you cannot run the tests (no database), say so in the pull request instead of skipping silently.
Never skip, delete or weaken a test to make it pass.

Through the connector you cannot run these: the checks workflow runs them on every proposal. Read the
result with `proposal_status` and fix failures with `update_proposal`.

When working in a clone, take screenshots of the changed screens (desktop and phone width) and describe them in the pull
request. Fill in every section of `.github/pull_request_template.md`, writing the description in
Hebrew so Raz can read it quickly.
