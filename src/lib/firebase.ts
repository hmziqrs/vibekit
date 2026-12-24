import type { Analytics } from "firebase/analytics";

let analytics: Analytics | null = null;
let applyCollection: ((enabled: boolean) => void) | null = null;

export function setCollectionEnabled(enabled: boolean) {
  applyCollection?.(enabled);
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

export async function initFirebase(configJson: string): Promise<boolean> {
  if (!configJson || analytics) {
    return false;
  }

  try {
    const config: FirebaseConfig = JSON.parse(configJson);
    const [{ initializeApp, getApp, getApps }, { getAnalytics, isSupported, setAnalyticsCollectionEnabled }] =
      await Promise.all([import("firebase/app"), import("firebase/analytics")]);

    const app = getApps().length ? getApp() : initializeApp(config);

    if (typeof window !== "undefined") {
      const supported = await isSupported();
      if (supported) {
        const instance = getAnalytics(app);
        analytics = instance;
        applyCollection = (enabled) => setAnalyticsCollectionEnabled(instance, enabled);
      }
    }

    return true;
  } catch {
    return false;
  }
}
