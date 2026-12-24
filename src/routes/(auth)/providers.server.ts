import type { RequestEvent } from "@sveltejs/kit";

const PROVIDERS = [
  { id: "google", prefix: "GOOGLE" },
  { id: "github", prefix: "GITHUB" },
] as const;

export function loadProviders({ locals }: Pick<RequestEvent, "locals">) {
  const { providerEnv } = locals.deps.env;
  const configured = PROVIDERS.filter(
    ({ prefix }) => providerEnv[`${prefix}_CLIENT_ID`] && providerEnv[`${prefix}_CLIENT_SECRET`],
  );
  return { providers: configured.map(({ id }) => id) };
}
