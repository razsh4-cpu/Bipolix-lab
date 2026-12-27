import type { PrismaClient } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { DomainError, type Actor } from "@/modules/types";
import { branchName, checkProposal, type ProposedFile } from "./policy";

// The GitHub operations the service needs. Production uses ./github; tests pass a fake.
export type UpgradeRepo = {
  base: string;
  listTree(ref: string): Promise<{ path: string; type: "blob" | "tree"; size?: number }[]>;
  readFile(path: string, ref: string): Promise<string | null>;
  commitFiles(opts: { branch: string; createFrom?: string; files: ProposedFile[]; message: string }): Promise<string>;
  openPullRequest(opts: { branch: string; base: string; title: string; body: string }): Promise<{ number: number; html_url: string }>;
  getPullRequest(number: number): Promise<{ number: number; html_url: string; state: "open" | "closed"; merged: boolean; head: { sha: string } }>;
  listChecks(sha: string): Promise<{ id: number; name: string; status: string; conclusion: string | null; html_url: string }[]>;
  failedJobLogTail(checkRunId: number): Promise<string>;
};

export type UpgradeActor = Actor & { userName: string };

async function existingMigrationDirs(repo: UpgradeRepo, ref: string) {
  const tree = await repo.listTree(ref);
  return new Set(
    tree.filter((e) => e.type === "tree" && /^prisma\/migrations\/[^/]+$/.test(e.path)).map((e) => e.path.split("/")[2]),
  );
}

function prBody(actor: UpgradeActor, description: string) {
  return [
    `**הוצע על ידי:** ${actor.userName}, דרך ה-Claude שלו/ה והחיבור לדשבורד.`,
    "",
    "## מה השתנה",
    "",
    description.trim(),
    "",
    "---",
    "_בקשת השינוי נפתחה אוטומטית מהדשבורד. הבדיקות האוטומטיות רצות עליה, והיא עולה לאתר רק אחרי שהמנהל ממזג אותה._",
  ].join("\n");
}

export async function proposeUpgrade(
  db: PrismaClient,
  repo: UpgradeRepo,
  actor: UpgradeActor,
  input: { title: string; description: string; files: ProposedFile[] },
  now = new Date(),
) {
  const title = input.title.trim();
  if (!title || title.length > 120) throw new DomainError("כותרת חובה, עד 120 תווים");
  if (!input.description.trim()) throw new DomainError("חסר תיאור של השינוי");
  const errors = checkProposal(input.files, await existingMigrationDirs(repo, repo.base));
  if (errors.length) throw new DomainError(errors.join("\n"));

  const branch = branchName(actor.userName, now);
  await repo.commitFiles({ branch, createFrom: repo.base, files: input.files, message: `${title}\n\nProposed by ${actor.userName} through the dashboard connector.` });
  const pr = await repo.openPullRequest({ branch, base: repo.base, title, body: prBody(actor, input.description) });

  return db.$transaction(async (tx) => {
    const proposal = await tx.upgradeProposal.create({
      data: { organizationId: actor.organizationId, authorId: actor.userId, title, branch, prNumber: pr.number, prUrl: pr.html_url },
    });
    await writeAudit(tx, {
      organizationId: actor.organizationId,
      actorId: actor.userId,
      action: "upgrade.propose",
      entityType: "UpgradeProposal",
      entityId: proposal.id,
      details: { prNumber: pr.number, files: input.files.map((f) => f.path) },
    });
    return proposal;
  });
}

async function ownOpenProposal(db: PrismaClient, repo: UpgradeRepo, actor: UpgradeActor, prNumber: number) {
  const proposal = await db.upgradeProposal.findFirst({ where: { prNumber, organizationId: actor.organizationId } });
  if (!proposal || proposal.authorId !== actor.userId) throw new DomainError("ההצעה לא נמצאה, או שהיא של מישהו אחר");
  const pr = await repo.getPullRequest(prNumber);
  if (pr.state !== "open") throw new DomainError("ההצעה כבר נסגרה או מוזגה. פתחו הצעה חדשה.");
  return proposal;
}

export async function updateUpgrade(
  db: PrismaClient,
  repo: UpgradeRepo,
  actor: UpgradeActor,
  input: { prNumber: number; message: string; files: ProposedFile[] },
) {
  const proposal = await ownOpenProposal(db, repo, actor, input.prNumber);
  const errors = checkProposal(input.files, await existingMigrationDirs(repo, repo.base));
  if (errors.length) throw new DomainError(errors.join("\n"));
  const message = input.message.trim() || "Update proposal";
  await repo.commitFiles({ branch: proposal.branch, files: input.files, message: `${message}\n\nBy ${actor.userName} through the dashboard connector.` });
  await db.upgradeProposal.update({ where: { id: proposal.id }, data: { updatedAt: new Date() } });
  return proposal;
}

const CHECK_LABELS: Record<string, string> = { success: "עברה", failure: "נכשלה", cancelled: "בוטלה", skipped: "דולגה", timed_out: "חרגה מהזמן" };

export async function upgradeStatus(db: PrismaClient, repo: UpgradeRepo, actor: UpgradeActor, prNumber: number) {
  const proposal = await db.upgradeProposal.findFirst({ where: { prNumber, organizationId: actor.organizationId } });
  if (!proposal) throw new DomainError("ההצעה לא נמצאה");
  const pr = await repo.getPullRequest(prNumber);
  const checks = await repo.listChecks(pr.head.sha);
  const failed = checks.filter((c) => c.conclusion === "failure");
  const logs = await Promise.all(failed.map(async (c) => ({ name: c.name, log: await repo.failedJobLogTail(c.id) })));
  const state = pr.merged ? "מוזגה ועלתה לאתר" : pr.state === "closed" ? "נסגרה בלי מיזוג" : "ממתינה לאישור המנהל";
  return {
    title: proposal.title,
    url: pr.html_url,
    state,
    checks: checks.map((c) => ({ name: c.name, result: c.status === "completed" ? (CHECK_LABELS[c.conclusion ?? ""] ?? c.conclusion) : "רצה עכשיו" })),
    failureLogs: logs,
  };
}

export function listUpgrades(db: PrismaClient, organizationId: string, authorId?: string) {
  return db.upgradeProposal.findMany({
    where: { organizationId, ...(authorId ? { authorId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { author: { select: { name: true } } },
  });
}
