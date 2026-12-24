import { onConsentChange, shouldTrack } from "./consent.svelte.ts";
import { initFirebase, setCollectionEnabled } from "./firebase.ts";

let initialized = $state(false);

export async function initAnalyticsIfConsented(configJson?: string) {
  if (initialized) {
    return;
  }

  if (shouldTrack() && configJson) {
    initialized = await initFirebase(configJson);
    if (!initialized) return;
    const followConsent = () => setCollectionEnabled(shouldTrack());
    onConsentChange(followConsent);
    followConsent();
  }
}
