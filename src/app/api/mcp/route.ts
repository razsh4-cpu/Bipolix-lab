import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { auth, MCP_RESOURCE } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { buildUpgradeServer } from "@/modules/upgrades/mcp-server";

// The connector staff add to their own Claude. Claude signs them in with their dashboard
// account (OAuth); every tool acts as that person and can only propose changes for review.

function forbidden(message: string) {
  return Response.json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }, { status: 403 });
}

async function handle(request: Request, claims: { sub?: string }) {
  const user = claims.sub
    ? await db.user.findUnique({ where: { id: claims.sub }, select: { id: true, name: true, isActive: true } })
    : null;
  if (!user?.isActive) return forbidden("המשתמש לא פעיל");
  const membership = await db.membership.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  if (!membership || !can(membership.role, "upgrade.propose")) return forbidden("אין הרשאה להציע שינויים");

  const actor = { organizationId: membership.organizationId, userId: user.id, userName: user.name };
  return createMcpHandler(() => buildUpgradeServer(actor)).fetch(request);
}

const notConfigured = () => new Response("MCP connector is not configured", { status: 503 });

export const POST = MCP_RESOURCE ? requireMcpAuth(auth, handle, { resource: MCP_RESOURCE }) : notConfigured;
