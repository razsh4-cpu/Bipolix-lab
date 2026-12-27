import "server-only";
import { gunzipSync } from "node:zlib";

// Minimal GitHub REST client for staff upgrade proposals.
// GITHUB_UPGRADES_TOKEN: a fine-grained token for this repository only (Contents and Pull requests:
// read and write; Actions and Checks: read). Set it for the Production environment only.

const API = "https://api.github.com";

export function githubConfig() {
  const token = process.env.GITHUB_UPGRADES_TOKEN?.trim();
  const repo = process.env.GITHUB_UPGRADES_REPO?.trim() || "razsh4-cpu/Bipolix-lab";
  const base = process.env.GITHUB_UPGRADES_BASE?.trim() || "main";
  return token ? { token, repo, base } : null;
}

export class GitHubError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function gh<T>(path: string, init: RequestInit & { raw?: boolean } = {}): Promise<T> {
  const config = githubConfig();
  if (!config) throw new GitHubError(503, "החיבור ל-GitHub עדיין לא הוגדר. המנהל צריך להוסיף את GITHUB_UPGRADES_TOKEN.");
  const url = path.startsWith("http") ? path : `${API}${path.replace("{repo}", config.repo)}`;
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "labops-upgrades",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new GitHubError(response.status, `GitHub ${response.status}: ${text.slice(0, 300)}`);
  }
  if (init.raw) return (await response.text()) as T;
  return (await response.json()) as T;
}

type TreeEntry = { path: string; type: "blob" | "tree"; size?: number };

export async function listTree(ref: string): Promise<TreeEntry[]> {
  const data = await gh<{ tree: TreeEntry[]; truncated: boolean }>(`/repos/{repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  return data.tree;
}

export async function readFile(path: string, ref: string): Promise<string | null> {
  try {
    return await gh<string>(`/repos/{repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(ref)}`, {
      raw: true,
      headers: { Accept: "application/vnd.github.raw+json" },
    });
  } catch (error) {
    if (error instanceof GitHubError && error.status === 404) return null;
    throw error;
  }
}

// Plain-text search over one branch: downloads the branch archive and scans its text files.
// (GitHub's code search does not index every repository, so it cannot be relied on.)
export async function searchCode(query: string, ref: string): Promise<string[]> {
  const config = githubConfig();
  if (!config) throw new GitHubError(503, "החיבור ל-GitHub עדיין לא הוגדר. המנהל צריך להוסיף את GITHUB_UPGRADES_TOKEN.");
  const response = await fetch(`${API}/repos/${config.repo}/tarball/${encodeURIComponent(ref)}`, {
    headers: { Authorization: `Bearer ${config.token}`, "User-Agent": "labops-upgrades", Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (!response.ok) throw new GitHubError(response.status, `GitHub ${response.status}`);
  const archive = gunzipSync(Buffer.from(await response.arrayBuffer()));
  const needle = query.toLowerCase();
  const hits: string[] = [];
  for (const { path, content } of readTar(archive)) {
    if (path.startsWith("src/generated/") || path.endsWith(".png") || path.endsWith(".ico") || path.includes("package-lock")) continue;
    const lines = content.split("\n");
    for (let i = 0; i < lines.length && hits.length < 100; i++) {
      if (lines[i].toLowerCase().includes(needle)) hits.push(`${path}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
    }
    if (hits.length >= 100) break;
  }
  return hits;
}

// Minimal ustar reader: yields regular files, without the archive's top folder.
function* readTar(buf: Buffer): Generator<{ path: string; content: string }> {
  let offset = 0;
  let longName: string | null = null;
  while (offset + 512 <= buf.length) {
    const header = buf.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;
    const field = (start: number, len: number) => header.subarray(start, start + len).toString("utf8").replace(/\0[\s\S]*$/, "");
    const size = parseInt(field(124, 12).trim() || "0", 8);
    const type = field(156, 1);
    const prefix = field(345, 155);
    const name = longName ?? (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100));
    longName = null;
    const body = buf.subarray(offset + 512, offset + 512 + size);
    offset += 512 + Math.ceil(size / 512) * 512;
    if (type === "L") {
      longName = body.toString("utf8").replace(/\0[\s\S]*$/, "");
      continue;
    }
    if ((type === "0" || type === "") && size <= 200_000) {
      const path = name.split("/").slice(1).join("/");
      if (path && !body.includes(0)) yield { path, content: body.toString("utf8") };
    }
  }
}

async function headSha(branch: string): Promise<string> {
  const ref = await gh<{ object: { sha: string } }>(`/repos/{repo}/git/ref/heads/${branch}`);
  return ref.object.sha;
}

// One commit with all files, on top of the branch head (creating the branch from base when new).
export async function commitFiles(opts: { branch: string; createFrom?: string; files: { path: string; content: string }[]; message: string }) {
  const parent = await headSha(opts.createFrom ?? opts.branch);
  const parentCommit = await gh<{ tree: { sha: string } }>(`/repos/{repo}/git/commits/${parent}`);
  const tree = await gh<{ sha: string }>(`/repos/{repo}/git/trees`, {
    method: "POST",
    body: JSON.stringify({
      base_tree: parentCommit.tree.sha,
      tree: opts.files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })),
    }),
  });
  const commit = await gh<{ sha: string }>(`/repos/{repo}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message: opts.message, tree: tree.sha, parents: [parent] }),
  });
  if (opts.createFrom) {
    await gh(`/repos/{repo}/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${opts.branch}`, sha: commit.sha }) });
  } else {
    await gh(`/repos/{repo}/git/refs/heads/${opts.branch}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: false }) });
  }
  return commit.sha;
}

export type PullRequest = { number: number; html_url: string; state: "open" | "closed"; merged: boolean; head: { sha: string; ref: string } };

export function openPullRequest(opts: { branch: string; base: string; title: string; body: string }) {
  return gh<PullRequest>(`/repos/{repo}/pulls`, {
    method: "POST",
    body: JSON.stringify({ head: opts.branch, base: opts.base, title: opts.title, body: opts.body }),
  });
}

export function getPullRequest(number: number) {
  return gh<PullRequest>(`/repos/{repo}/pulls/${number}`);
}

export type CheckRun = { id: number; name: string; status: string; conclusion: string | null; html_url: string };

export async function listChecks(sha: string): Promise<CheckRun[]> {
  const data = await gh<{ check_runs: CheckRun[] }>(`/repos/{repo}/commits/${sha}/check-runs?per_page=50`);
  return data.check_runs;
}

// The end of a failed GitHub Actions job log (a check run id is the job id).
export async function failedJobLogTail(checkRunId: number, lines = 120): Promise<string> {
  try {
    const log = await gh<string>(`/repos/{repo}/actions/jobs/${checkRunId}/logs`, { raw: true });
    return log.split("\n").slice(-lines).join("\n");
  } catch {
    return "";
  }
}
