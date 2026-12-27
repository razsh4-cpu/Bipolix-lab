import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";

// oauthProviderClient carries a Claude connector sign-in (OAuth) through the login and consent pages.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
