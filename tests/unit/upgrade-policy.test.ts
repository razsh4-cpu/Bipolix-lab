import { describe, expect, it } from "vitest";
import { branchName, checkPath, checkProposal } from "@/modules/upgrades/policy";

const existing = new Set(["20261112180000_material_color_loaded"]);

describe("upgrade proposal policy", () => {
  it("allows ordinary app files and new migrations", () => {
    expect(checkPath("src/app/(app)/inventory/page.tsx", existing)).toBeNull();
    expect(checkPath("src/modules/inventory/[id]/x.ts", existing)).toBeNull();
    expect(checkPath("tests/unit/new.test.ts", existing)).toBeNull();
    expect(checkPath("prisma/schema.prisma", existing)).toBeNull();
    expect(checkPath("prisma/migrations/20270101000000_add_field/migration.sql", existing)).toBeNull();
  });

  it("blocks security, deployment and build files", () => {
    for (const path of [
      ".github/workflows/ci.yml",
      ".env",
      "vercel.json",
      "package.json",
      "package-lock.json",
      "CLAUDE.md",
      "src/lib/auth.ts",
      "src/lib/auth-client.ts",
      "src/lib/permissions.ts",
      "src/lib/session.ts",
      "src/app/api/auth/[...all]/route.ts",
      "src/app/api/mcp/route.ts",
      "src/app/(app)/users/page.tsx",
      "src/modules/upgrades/policy.ts",
      "scripts/bootstrap.ts",
      "vercel.ts",
      "next.config.mjs",
      ".npmrc",
      "src/proxy.ts",
      "src/instrumentation.ts",
      "README.md",
    ]) {
      expect(checkPath(path, existing), path).not.toBeNull();
    }
  });

  it("rejects path tricks and edits to existing migrations", () => {
    for (const path of ["/etc/passwd", "../x", "src/../vercel.json", "src//a.ts", "src\\a.ts", "a b.ts", ""]) {
      expect(checkPath(path, existing), path).not.toBeNull();
    }
    expect(checkPath("prisma/migrations/20261112180000_material_color_loaded/migration.sql", existing)).toMatch("מיגרציה קיימת");
    expect(checkPath("prisma/migrations/20270101000000_x/seed.ts", existing)).not.toBeNull();
  });

  it("allows additive SQL only", () => {
    const ok = `CREATE TABLE "Kit" ("id" TEXT NOT NULL);
ALTER TABLE "Kit" ADD CONSTRAINT "Kit_org_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Equipment" ADD COLUMN "shelf" TEXT;`;
    const file = (content: string) => [{ path: "prisma/migrations/20270101000000_kits/migration.sql", content }];
    expect(checkProposal(file(ok), existing)).toEqual([]);
    for (const bad of ['DROP TABLE "Task";', 'ALTER TABLE "Task" DROP COLUMN "notes";', 'DELETE FROM "Task";', 'UPDATE "Task" SET x = 1;', 'TRUNCATE "Task";', 'ALTER TABLE "Task" RENAME COLUMN a TO b;', 'ALTER TABLE "Task" ALTER COLUMN "x" TYPE INT;']) {
      expect(checkProposal(file(bad), existing).join(), bad).toMatch("מוחקת או משנה");
    }
  });

  it("limits size and count, and rejects duplicates", () => {
    expect(checkProposal([], existing)).not.toEqual([]);
    const many = Array.from({ length: 31 }, (_, i) => ({ path: `src/a${i}.ts`, content: "" }));
    expect(checkProposal(many, existing).join()).toMatch("עד 30");
    expect(checkProposal([{ path: "src/a.ts", content: "x".repeat(200_001) }], existing).join()).toMatch("גדול מדי");
    expect(checkProposal([{ path: "src/a.ts", content: "" }, { path: "src/a.ts", content: "" }], existing).join()).toMatch("פעמיים");
  });

  it("names branches staff/<name>-<time>", () => {
    expect(branchName("Dana Levi", new Date("2027-01-02T03:04:05Z"))).toBe("staff/dana-levi-20270102030405");
    expect(branchName("דנה", new Date("2027-01-02T03:04:05Z"))).toBe("staff/user-20270102030405");
  });
});
