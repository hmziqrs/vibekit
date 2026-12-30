import { homeHref } from "#lib/site-chrome.ts";
export interface AuthContext {
  user: {
    banExpiresAt?: string | null;
    banReason?: string | null;
    bio?: string | null;
    createdAt?: Date | string;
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

export interface SessionSnapshot {
  isPending: boolean;
  user: AuthContext["user"];
}

export async function watchSession(onChange: (snapshot: SessionSnapshot) => void): Promise<() => void> {
  try {
    const { authClient } = await import("#lib/auth-client.ts");
    return authClient.useSession().subscribe((session) => {
      onChange({ isPending: session.isPending, user: session.data?.user ?? null });
    });
  } catch {
    onChange({ isPending: false, user: null });
    return () => {};
  }
}

export async function endSession(): Promise<void> {
  const { signOut } = await import("#lib/auth-client.ts");
  await signOut();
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
