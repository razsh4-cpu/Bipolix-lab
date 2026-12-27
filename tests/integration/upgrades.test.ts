import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { listUpgrades, proposeUpgrade, updateUpgrade, upgradeStatus, type UpgradeRepo } from "@/modules/upgrades/service";
import { createOrgWithAdmin, testDb } from "../helpers";

const db = testDb();
afterAll(() => db.$disconnect());

let prCounter = 900_000 + Math.floor(Math.random() * 90_000);

// In-memory stand-in for GitHub: records commits and pull requests.
function fakeRepo() {
  const commits: { branch: string; createFrom?: string; paths: string[] }[] = [];
  const prs = new Map<number, { state: "open" | "closed"; merged: boolean; branch: string }>();
  const repo: UpgradeRepo = {
    base: "main",
    listTree: async () => [
      { path: "prisma/migrations", type: "tree" },
      { path: "prisma/migrations/20261112180000_material_color_loaded", type: "tree" },
      { path: "prisma/migrations/20261112180000_material_color_loaded/migration.sql", type: "blob" },
    ],
    readFile: async () => null,
    commitFiles: async (o) => {
      commits.push({ branch: o.branch, createFrom: o.createFrom, paths: o.files.map((f) => f.path) });
      return "a".repeat(40);
    },
    openPullRequest: async (o) => {
      const number = ++prCounter;
      prs.set(number, { state: "open", merged: false, branch: o.branch });
      return { number, html_url: `https://github.test/pull/${number}` };
    },
    getPullRequest: async (n) => {
      const pr = prs.get(n)!;
      return { number: n, html_url: `https://github.test/pull/${n}`, state: pr.state, merged: pr.merged, head: { sha: "b".repeat(40) } };
    },
    listChecks: async () => [
      { id: 1, name: "checks", status: "completed", conclusion: "failure", html_url: "" },
      { id: 2, name: "build", status: "in_progress", conclusion: null, html_url: "" },
    ],
    failedJobLogTail: async () => "Type error: x is not a string",
  };
  return { repo, commits, prs };
}

async function staff(db: ReturnType<typeof testDb>, organizationId: string, name: string) {
  const user = await db.user.create({ data: { id: randomUUID(), name, email: `${randomUUID()}@test.local` } });
  await db.membership.create({ data: { userId: user.id, organizationId, role: "INSTRUCTOR" } });
  return { organizationId, userId: user.id, userName: name };
}

const file = { path: "src/app/(app)/inventory/page.tsx", content: "export default function P() { return null; }\n" };

describe("staff upgrade proposals", () => {
  it("opens a pull request on a staff branch and records who asked", async () => {
    const { org } = await createOrgWithAdmin(db);
    const dana = await staff(db, org.id, "Dana Levi");
    const { repo, commits } = fakeRepo();

    const proposal = await proposeUpgrade(db, repo, dana, { title: "כפתור הדפסה", description: "מוסיף כפתור", files: [file] });
    expect(proposal.branch).toMatch(/^staff\/dana-levi-\d{14}$/);
    expect(commits).toEqual([{ branch: proposal.branch, createFrom: "main", paths: [file.path] }]);
    const listed = await listUpgrades(db, org.id);
    expect(listed.map((p) => [p.title, p.author.name])).toEqual([["כפתור הדפסה", "Dana Levi"]]);
    expect(await db.auditLog.count({ where: { entityId: proposal.id, action: "upgrade.propose" } })).toBe(1);
  });

  it("refuses protected files and destructive migrations before touching GitHub", async () => {
    const { org } = await createOrgWithAdmin(db);
    const dana = await staff(db, org.id, "Dana");
    const { repo, commits } = fakeRepo();
    await expect(proposeUpgrade(db, repo, dana, { title: "x", description: "y", files: [{ path: "vercel.json", content: "{}" }] })).rejects.toThrow("מוגן");
    await expect(
      proposeUpgrade(db, repo, dana, { title: "x", description: "y", files: [{ path: "prisma/migrations/20270101000000_x/migration.sql", content: 'DROP TABLE "Task";' }] }),
    ).rejects.toThrow("מוחקת");
    await expect(
      proposeUpgrade(db, repo, dana, { title: "x", description: "y", files: [{ path: "prisma/migrations/20261112180000_material_color_loaded/migration.sql", content: "" }] }),
    ).rejects.toThrow("מיגרציה קיימת");
    expect(commits).toEqual([]);
  });

  it("lets only the author update an open proposal, and reports checks with failure logs", async () => {
    const { org } = await createOrgWithAdmin(db);
    const dana = await staff(db, org.id, "Dana");
    const omer = await staff(db, org.id, "Omer");
    const other = await createOrgWithAdmin(db);
    const { repo, commits, prs } = fakeRepo();
    const proposal = await proposeUpgrade(db, repo, dana, { title: "t", description: "d", files: [file] });

    await updateUpgrade(db, repo, dana, { prNumber: proposal.prNumber, message: "fix", files: [file] });
    expect(commits.at(-1)).toEqual({ branch: proposal.branch, createFrom: undefined, paths: [file.path] });
    await expect(updateUpgrade(db, repo, omer, { prNumber: proposal.prNumber, message: "x", files: [file] })).rejects.toThrow("של מישהו אחר");

    const status = await upgradeStatus(db, repo, dana, proposal.prNumber);
    expect(status.state).toBe("ממתינה לאישור המנהל");
    expect(status.checks).toEqual([{ name: "checks", result: "נכשלה" }, { name: "build", result: "רצה עכשיו" }]);
    expect(status.failureLogs).toEqual([{ name: "checks", log: "Type error: x is not a string" }]);
    await expect(upgradeStatus(db, repo, { organizationId: other.org.id, userId: other.user.id, userName: "A" }, proposal.prNumber)).rejects.toThrow("לא נמצאה");

    prs.set(proposal.prNumber, { state: "closed", merged: true, branch: proposal.branch });
    expect((await upgradeStatus(db, repo, dana, proposal.prNumber)).state).toBe("מוזגה ועלתה לאתר");
    await expect(updateUpgrade(db, repo, dana, { prNumber: proposal.prNumber, message: "x", files: [file] })).rejects.toThrow("נסגרה");
  });
});
