import "server-only";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { DomainError } from "@/modules/types";
import * as github from "./github";
import { MAX_FILES } from "./policy";
import { listUpgrades, proposeUpgrade, updateUpgrade, upgradeStatus, type UpgradeActor, type UpgradeRepo } from "./service";

const INSTRUCTIONS = `You are connected to LabOps, the live dashboard of a mobile technology lab (Hebrew, right-to-left UI).
The person talking to you is a staff member, usually not a developer. Speak to them in simple Hebrew.

How to upgrade the dashboard for them:
1. Call get_guidelines first and follow the rules in it.
2. Ask what they want to see or do, then describe your plan in one or two sentences and wait for their yes.
3. Read the relevant code with list_files, search_code and read_file before you change anything. Follow the existing patterns.
4. Call propose_change with the COMPLETE new content of every file you add or change. Nothing reaches the live site yet:
   it opens a proposal that runs the automatic checks (typecheck, lint, tests, build) and waits for the admin's approval.
5. Wait a few minutes, then call proposal_status. If a check failed, read the log, fix the files and call update_proposal.
6. Tell the person, in Hebrew, that the change was sent and will go live after the admin (Raz) approves it.
You cannot run the code yourself, so be careful: keep changes small, and do not invent APIs; read the code that exists.`;

function text(value: unknown) {
  return { content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] };
}

function errorText(error: unknown) {
  const message = error instanceof DomainError || error instanceof github.GitHubError ? error.message : "שגיאה לא צפויה. נסו שוב בעוד רגע.";
  if (!(error instanceof DomainError)) console.error("mcp tool error", error);
  return { ...text(message), isError: true };
}

const FileSchema = z.object({
  path: z.string().describe("Repository-relative path, for example src/app/(app)/inventory/page.tsx"),
  content: z.string().describe("The complete new content of the file"),
});

export function productionRepo(): UpgradeRepo {
  const config = github.githubConfig();
  return {
    base: config?.base ?? "main",
    listTree: github.listTree,
    readFile: github.readFile,
    commitFiles: github.commitFiles,
    openPullRequest: github.openPullRequest,
    getPullRequest: github.getPullRequest,
    listChecks: github.listChecks,
    failedJobLogTail: (id) => github.failedJobLogTail(id),
  };
}

export function buildUpgradeServer(actor: UpgradeActor, repo: UpgradeRepo = productionRepo()) {
  const server = new McpServer({ name: "labops-upgrades", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  // Branches a person may read: main, or the branch of one of their own proposals.
  async function resolveRef(proposal?: number) {
    if (!proposal) return repo.base;
    const row = await db.upgradeProposal.findFirst({ where: { prNumber: proposal, organizationId: actor.organizationId, authorId: actor.userId } });
    if (!row) throw new DomainError("ההצעה לא נמצאה, או שהיא של מישהו אחר");
    return row.branch;
  }

  server.registerTool(
    "get_guidelines",
    { title: "Project rules", description: "Read this first: the rules every change must follow (CLAUDE.md) and the project overview.", inputSchema: z.object({}), annotations: { readOnlyHint: true } },
    async () => {
      try {
        const [rules, readme] = await Promise.all([repo.readFile("CLAUDE.md", repo.base), repo.readFile("README.md", repo.base)]);
        return text(`${INSTRUCTIONS}\n\n# CLAUDE.md\n\n${rules ?? ""}\n\n# README.md\n\n${readme ?? ""}`);
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "list_files",
    {
      title: "List files",
      description: "List the repository's files under a folder (default: src/). Optionally from one of your own open proposals.",
      inputSchema: z.object({ folder: z.string().optional(), proposal: z.number().int().optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ folder, proposal }) => {
      try {
        const prefix = (folder ?? "src/").replace(/^\/+/, "");
        const tree = await repo.listTree(await resolveRef(proposal));
        const files = tree.filter((e) => e.type === "blob" && e.path.startsWith(prefix) && !e.path.startsWith("src/generated/")).map((e) => e.path);
        return text(files.length ? files.slice(0, 1000).join("\n") : "לא נמצאו קבצים");
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "read_file",
    {
      title: "Read a file",
      description: "Read one file from the repository (main), or from one of your own open proposals.",
      inputSchema: z.object({ path: z.string(), proposal: z.number().int().optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ path, proposal }) => {
      try {
        const content = await repo.readFile(path.replace(/^\/+/, ""), await resolveRef(proposal));
        return content === null ? { ...text(`הקובץ ${path} לא קיים`), isError: true } : text(content);
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "search_code",
    {
      title: "Search code",
      description: "Search the code for a word or phrase (case-insensitive). Returns file:line: text, up to 100 matches.",
      inputSchema: z.object({ query: z.string().min(2).max(100), proposal: z.number().int().optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ query, proposal }) => {
      try {
        const hits = await github.searchCode(query, await resolveRef(proposal));
        return text(hits.length ? hits.join("\n") : "לא נמצאו תוצאות");
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "propose_change",
    {
      title: "Propose a change",
      description: `Send a change for the admin's approval. Give the complete new content of each added or changed file (up to ${MAX_FILES}). Opens a pull request on a new branch and starts the automatic checks. It never changes the live site.`,
      inputSchema: z.object({
        title: z.string().describe("Short title in Hebrew"),
        description: z.string().describe("What changed and why, in Hebrew, for the admin"),
        files: z.array(FileSchema).min(1).max(MAX_FILES),
      }),
    },
    async (input) => {
      try {
        const proposal = await proposeUpgrade(db, repo, actor, input);
        return text(`ההצעה נשלחה (מספר ${proposal.prNumber}): ${proposal.prUrl}\nהבדיקות האוטומטיות רצות עכשיו. בדקו את התוצאה בעוד כמה דקות עם proposal_status.`);
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "update_proposal",
    {
      title: "Update a proposal",
      description: "Add a fix to one of your own open proposals: give the complete new content of each file to change.",
      inputSchema: z.object({ proposal: z.number().int(), message: z.string(), files: z.array(FileSchema).min(1).max(MAX_FILES) }),
    },
    async ({ proposal, message, files }) => {
      try {
        await updateUpgrade(db, repo, actor, { prNumber: proposal, message, files });
        return text(`ההצעה ${proposal} עודכנה. הבדיקות רצות שוב.`);
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "proposal_status",
    {
      title: "Proposal status",
      description: "Whether a proposal was approved, and the results of its automatic checks, with the end of the log of any failed check.",
      inputSchema: z.object({ proposal: z.number().int() }),
      annotations: { readOnlyHint: true },
    },
    async ({ proposal }) => {
      try {
        return text(await upgradeStatus(db, repo, actor, proposal));
      } catch (error) {
        return errorText(error);
      }
    },
  );

  server.registerTool(
    "list_my_proposals",
    { title: "My proposals", description: "The proposals you sent, newest first.", inputSchema: z.object({}), annotations: { readOnlyHint: true } },
    async () => {
      const rows = await listUpgrades(db, actor.organizationId, actor.userId);
      return text(rows.length ? rows.map((r) => `${r.prNumber}: ${r.title} (${r.prUrl})`).join("\n") : "עדיין לא שלחת הצעות");
    },
  );

  return server;
}
