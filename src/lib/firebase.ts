import type { Analytics } from "firebase/analytics";

import type { PageView } from "./page-view.ts";

let analytics: Analytics | null = null;
let applyCollection: ((enabled: boolean) => void) | null = null;
let sendPageView: ((view: PageView) => void) | null = null;

const NO_AD_SIGNALS = { allow_ad_personalization_signals: false, allow_google_signals: false };

export function setCollectionEnabled(enabled: boolean) {
  applyCollection?.(enabled);
}

export function logPageView(view: PageView) {
  sendPageView?.(view);
}

interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

export async function initFirebase(configJson: string, view: PageView): Promise<boolean> {
  if (!configJson || analytics) {
    return false;
  }

  try {
    const config: FirebaseConfig = JSON.parse(configJson);
    const [{ initializeApp, getApp, getApps }, firebase] = await Promise.all([
      import("firebase/app"),
      import("firebase/analytics"),
    ]);
    if (!(await firebase.isSupported())) return false;

    const app = getApps().length ? getApp() : initializeApp(config);
    firebase.setDefaultEventParameters({ ...view });
    const instance = firebase.initializeAnalytics(app, {
      config: { ...NO_AD_SIGNALS, ...view, send_page_view: false },
    });
    analytics = instance;
    applyCollection = (enabled) => firebase.setAnalyticsCollectionEnabled(instance, enabled);
    sendPageView = (next) => {
      firebase.setDefaultEventParameters({ ...next });
      firebase.logEvent(instance, "page_view", { ...next });
    };
    return true;
  } catch {
    return false;
  }
}
