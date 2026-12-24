import type { createAuth } from "#lib/domains/auth/instance.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import type { AppServices } from "#lib/server/services/types.ts";

type Auth = ReturnType<typeof createAuth>;
type AuthUser = Auth["$Infer"]["Session"]["user"];
type AuthSession = Auth["$Infer"]["Session"]["session"];

declare global {
  namespace App {
    interface Locals {
      clientAddress: string;
      deps: Deps;
      impersonatedBy?: { email: string; id: string; name: string };
      services: AppServices;
      user?: AuthUser;
      session?: AuthSession;
      auth: Auth;
    }
  }

  interface Window {
    Scalar?: {
      createApiReference(element: HTMLElement, options: Record<string, unknown>): void;
    };
  }
}
