import { initAnalyticsIfConsented } from "./analytics.svelte.ts";

let initializing = $state(false);

export function useAnalytics(configJson?: string) {
  if (initializing) {
    return;
  }
  if (typeof localStorage === "undefined") {
    return;
  }

  const consent = localStorage.getItem("consent");
  if (consent === "accepted" && configJson) {
    initializing = true;
    void initAnalyticsIfConsented(configJson).finally(() => {
      initializing = false;
    });
  }
}
