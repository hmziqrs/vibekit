import { redirect } from "@sveltejs/kit";

import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = ({ depends, locals, url }) => {
  depends("app:auth");
  if (!locals.user) {
    redirect(302, `/login?next=${encodeURIComponent(url.pathname)}`);
  }
  return { vapidPublicKey: locals.deps.env.vapid?.publicKey ?? null };
};
