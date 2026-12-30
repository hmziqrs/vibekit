import webpush from "web-push";

let configured = false;

export function configureWebPush(vapidPublicKey: string, vapidPrivateKey: string, vapidSubject: string) {
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  configured = true;
}

export function isWebPushConfigured(): boolean {
  return configured;
}
