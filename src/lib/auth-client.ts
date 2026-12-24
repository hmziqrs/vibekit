import { PUBLIC_BETTER_AUTH_URL } from "$app/env/public";
import { passkeyClient } from "@better-auth/passkey/client";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/svelte";

export const authClient = createAuthClient({
  baseURL: PUBLIC_BETTER_AUTH_URL === "" ? undefined : PUBLIC_BETTER_AUTH_URL,
  plugins: [
    passkeyClient(),
    twoFactorClient({
      twoFactorPage: "/two-factor",
    }),
  ],
});

export const { signIn, signUp, signOut, useSession } = authClient;
