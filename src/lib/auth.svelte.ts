import { homeHref } from "#lib/site-chrome.ts";
export interface AuthContext {
  user: {
    banExpiresAt?: string | null;
    banReason?: string | null;
    bio?: string | null;
    createdAt?: string;
    deletedAt?: string | null;
    displayName?: string | null;
    email: string;
    id: string;
    image?: string | null;
    name: string;
    onboardingCompleted?: boolean;
    onboardingStep?: number | null;
    role?: string;
    status?: "active" | "suspended" | "deactivated" | null;
    timezone?: string | null;
  } | null;
  isPending: boolean;
  isAdmin: boolean;
  logout: (redirectTo: string) => Promise<void>;
}

export function createSignOut(auth: AuthContext) {
  let pending = $state(false);
  return {
    get pending() {
      return pending;
    },
    async run() {
      pending = true;
      try {
        await auth.logout(homeHref());
      } finally {
        pending = false;
      }
    },
  };
}
