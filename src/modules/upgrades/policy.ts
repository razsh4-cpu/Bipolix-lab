// What a staff member's Claude may change through the dashboard connector.
// The connector is the only way staff write code, so these rules hold for every proposal.

export type ProposedFile = { path: string; content: string };

export const MAX_FILES = 30;
export const MAX_FILE_BYTES = 200_000;

// Only app code, tests, static files and database schema changes; never root config files
// (vercel.json / vercel.ts, package.json, next.config, ...), which control the build and deployment.
const ALLOWED_PREFIXES = ["src/", "tests/", "public/", "docs/", "prisma/migrations/"];
const ALLOWED_FILES = new Set(["prisma/schema.prisma"]);

// Inside those: files that control security, request handling, or these rules themselves.
const BLOCKED_PREFIXES = [
  ".github/",
  ".env",
  "src/lib/auth",
  "src/lib/session.ts",
  "src/lib/permissions.ts",
  "src/lib/db.ts",
  "src/app/api/auth/",
  "src/app/api/mcp/",
  "src/app/.well-known/",
  "src/app/oauth/",
  "src/app/(app)/users/",
  "src/modules/upgrades/",
  "src/generated/",
  "src/proxy.ts",
  "src/middleware.ts",
  "src/instrumentation",
  "scripts/",
  "tests/helpers.ts",
  "tests/global-setup.ts",
  "node_modules/",
];

const BLOCKED_FILES = new Set([
  "vercel.json",
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "prisma.config.ts",
  "tsconfig.json",
  "eslint.config.mjs",
  "vitest.config.ts",
  "docker-compose.yml",
  "CLAUDE.md",
  "AGENTS.md",
  "prisma/migrations/migration_lock.toml",
]);

// SQL that removes or rewrites existing data. Migrations may only add.
const DESTRUCTIVE_SQL = /\b(DROP|TRUNCATE|DELETE|UPDATE|RENAME|ALTER\s+COLUMN|ALTER\s+TYPE)\b/i;

// Foreign keys say ON DELETE / ON UPDATE; that is not a data change.
function withoutForeignKeyActions(sql: string) {
  return sql.replace(/\bON\s+(DELETE|UPDATE)\s+(CASCADE|RESTRICT|SET\s+NULL|SET\s+DEFAULT|NO\s+ACTION)\b/gi, "");
}

export function checkPath(path: string, existingMigrationDirs: ReadonlySet<string>): string | null {
  if (!path || path.length > 200) return `נתיב לא תקין: ${path}`;
  if (path.startsWith("/") || path.includes("\\") || path.split("/").some((part) => part === ".." || part === "." || part === "")) {
    return `נתיב לא תקין: ${path}`;
  }
  if (!/^[\w\-./()[\]@]+$/.test(path)) return `נתיב לא תקין: ${path}`;
  const inAllowedArea = ALLOWED_FILES.has(path) || ALLOWED_PREFIXES.some((p) => path.startsWith(p));
  if (!inAllowedArea || BLOCKED_FILES.has(path) || BLOCKED_PREFIXES.some((p) => path.startsWith(p))) {
    return `הקובץ ${path} מוגן ואי אפשר לשנות אותו דרך הדשבורד. רק המנהל יכול לשנות אותו.`;
  }
  if (path.startsWith("prisma/migrations/")) {
    const dir = path.split("/")[2];
    if (existingMigrationDirs.has(dir)) return `אי אפשר לשנות מיגרציה קיימת (${dir}). צרו מיגרציה חדשה.`;
    if (!path.endsWith("/migration.sql") || path.split("/").length !== 4) return `במיגרציה חדשה מותר רק הקובץ migration.sql (${path})`;
  }
  return null;
}

export function checkProposal(files: ProposedFile[], existingMigrationDirs: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (files.length === 0) errors.push("לא נשלחו קבצים");
  if (files.length > MAX_FILES) errors.push(`אפשר לשלוח עד ${MAX_FILES} קבצים בהצעה אחת`);
  const seen = new Set<string>();
  for (const file of files) {
    const pathError = checkPath(file.path, existingMigrationDirs);
    if (pathError) errors.push(pathError);
    if (seen.has(file.path)) errors.push(`הקובץ ${file.path} מופיע פעמיים`);
    seen.add(file.path);
    if (Buffer.byteLength(file.content, "utf8") > MAX_FILE_BYTES) errors.push(`הקובץ ${file.path} גדול מדי`);
    if (file.content.includes("\u0000")) errors.push(`הקובץ ${file.path} אינו קובץ טקסט`);
    if (file.path.startsWith("prisma/migrations/") && DESTRUCTIVE_SQL.test(withoutForeignKeyActions(file.content))) {
      errors.push(`המיגרציה ${file.path} מוחקת או משנה נתונים קיימים. מותר רק להוסיף טבלאות ועמודות.`);
    }
  }
  return errors;
}

// staff/<name>-<time>: never main, and Vercel does not deploy these branches (vercel.json).
export function branchName(userName: string, now: Date): string {
  const slug = userName
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20);
  const stamp = now.toISOString().replace(/[-:T]/g, "").slice(0, 14);
  return `staff/${slug || "user"}-${stamp}`;
}
