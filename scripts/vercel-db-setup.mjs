// Runs in the Vercel build (see "vercel-build" in package.json).
// Only the production deploy (a push to main) touches the database: it applies migrations and runs
// scripts/bootstrap.ts. Preview deploys of pull requests skip both, so a proposed change cannot alter
// the live database before an admin approves and merges it.
// To give previews their own database, set a separate DATABASE_URL for the Preview environment in
// Vercel (for example a Neon branch) and PREVIEW_DB_MIGRATE=1; previews then migrate that database.
import { execSync } from "node:child_process";

const env = process.env.VERCEL_ENV;
const run = (cmd) => execSync(cmd, { stdio: "inherit" });

if (env === "production") {
  try {
    // One-time repair of a failed migration in November 2026; harmless when there is nothing to resolve.
    run("prisma migrate resolve --rolled-back 20261112180000_material_color_loaded");
  } catch {}
  run("prisma migrate deploy");
  run("tsx scripts/bootstrap.ts");
} else if (env === "preview" && process.env.PREVIEW_DB_MIGRATE === "1") {
  run("prisma migrate deploy");
} else {
  console.log(`vercel-db-setup: VERCEL_ENV=${env ?? "unset"}, database untouched (no migrations, no bootstrap)`);
}
