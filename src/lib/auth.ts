import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { jwt } from "better-auth/plugins";
import { db } from "@/lib/db";

// On Vercel the production address is known without extra setup.
const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const baseURL = process.env.BETTER_AUTH_URL || (vercelUrl ? `https://${vercelUrl}` : undefined);

// Staff connect their own Claude to the dashboard as a custom connector (see src/app/api/mcp).
// The dashboard is the OAuth server: Claude signs the person in with their dashboard account.
export const MCP_RESOURCE = baseURL ? `${baseURL.replace(/\/$/, "")}/api/mcp` : undefined;
const OAUTH_SCOPES = ["openid", "profile", "email", "offline_access"];

function mcpPlugins() {
  if (!MCP_RESOURCE) return [];
  return [
    // Signs access tokens; its own /token route is disabled below.
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      loginPage: "/login",
      consentPage: "/oauth/consent",
      resource: MCP_RESOURCE,
      scopes: OAUTH_SCOPES,
      resources: [{ identifier: MCP_RESOURCE, name: "LabOps", allowedScopes: OAUTH_SCOPES }],
      // Claude can identify itself either way; both still need a dashboard login and consent.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      clientRegistrationDefaultApplicationType: "infer",
      clientRegistrationDefaultScopes: OAUTH_SCOPES,
      refreshTokenReuseInterval: 0,
    }),
    cimd({ fetchClientMetadataResource }),
  ];
}

export const auth = betterAuth({
  baseURL,
  disabledPaths: ["/token"],
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Accounts are created by an administrator, never by self sign-up.
    disableSignUp: true,
    minPasswordLength: 10,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      isPlatformAdmin: { type: "boolean", input: false, defaultValue: false },
      isActive: { type: "boolean", input: false, defaultValue: true },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Deactivated users cannot open new sessions.
        before: async (session) => {
          const user = await db.user.findUnique({
            where: { id: session.userId },
            select: { isActive: true },
          });
          return user?.isActive ? { data: session } : false;
        },
      },
    },
  },
  plugins: [...mcpPlugins(), nextCookies()],
});
