import { auth } from "@/lib/auth";

// OAuth discovery for the Claude connector at the root of the domain:
//   /.well-known/oauth-protected-resource[/api/mcp]   (RFC 9728)
//   /.well-known/oauth-authorization-server[/api/auth] (RFC 8414)
//   /.well-known/openid-configuration[/api/auth]
// Better Auth builds these documents; everything else here is a 404.
const ALLOWED = new Set([
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/api/mcp",
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-authorization-server/api/auth",
  "/.well-known/openid-configuration",
  "/.well-known/openid-configuration/api/auth",
]);

export async function GET(request: Request) {
  const { pathname } = new URL(request.url);
  if (!ALLOWED.has(pathname)) return new Response("Not found", { status: 404 });
  const response = await auth.handler(request);
  if (response.status !== 404 || pathname.endsWith("/api/auth")) return response;
  // Issuer-less form: answer from the issuer path under /api/auth.
  const url = new URL(request.url);
  url.pathname = `/api/auth${pathname}`;
  return auth.handler(new Request(url, { headers: request.headers }));
}
