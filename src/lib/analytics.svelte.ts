import { onConsentChange, shouldTrack } from "./consent.svelte.ts";
import { initFirebase, logPageView, setCollectionEnabled } from "./firebase.ts";
import type { PageView } from "./page-view.ts";

let started: Promise<boolean> | null = null;
let current: PageView | null = null;

async function start(configJson: string, view: PageView): Promise<boolean> {
  const ready = await initFirebase(configJson, view);
  if (!ready) return false;
  const followConsent = () => setCollectionEnabled(shouldTrack());
  onConsentChange(followConsent);
  followConsent();
  if (shouldTrack() && current) logPageView(current);
  return true;
}

export async function startAnalytics(configJson: string): Promise<void> {
  if (started || !configJson || !current || !shouldTrack()) return;
  started = start(configJson, current);
  if (!(await started)) started = null;
}

export function trackPage(view: PageView): void {
  current = view;
  if (shouldTrack()) logPageView(view);
}
