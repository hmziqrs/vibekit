import { defineEnvVars } from "@sveltejs/kit/env";

const optional = (value: string | undefined): string => value ?? "";

export const variables = defineEnvVars({
  PUBLIC_BETTER_AUTH_URL: { public: true, schema: optional },
  PUBLIC_FIREBASE_CONFIG: { public: true, schema: optional },
});
