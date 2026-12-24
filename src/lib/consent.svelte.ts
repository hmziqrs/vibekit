import { openConsent, readConsent, writeConsent } from "@hmziqrs/brand-core/consent";

const STORAGE_KEY = "consent";
export const CHOICES_KEY = "consent-choices";

let status = $state<"accepted" | "declined" | null>(null);

function read(): "accepted" | "declined" | null {
  if (typeof localStorage === "undefined") return null;
  const val = localStorage.getItem(STORAGE_KEY);
  if (val === "accepted" || val === "declined") return val;
  return null;
}

export function isDoNotTrack(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.doNotTrack === "1";
}

export function shouldTrack(): boolean {
  if (isDoNotTrack()) return false;
  return status === "accepted";
}

export function getConsentStatus(): "accepted" | "declined" | null {
  return status;
}

const listeners = new Set<() => void>();

export function onConsentChange(listener: () => void) {
  listeners.add(listener);
}

function apply(next: "accepted" | "declined" | null) {
  status = next;
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) apply(read());
  });
}

export function initConsent() {
  status = read();
  if (status && readConsent(CHOICES_KEY) === null) writeConsent({ analytics: status === "accepted" }, CHOICES_KEY);
}

export function acceptConsent() {
  localStorage.setItem(STORAGE_KEY, "accepted");
  apply("accepted");
  writeConsent({ analytics: true }, CHOICES_KEY);
}

export function declineConsent() {
  localStorage.setItem(STORAGE_KEY, "declined");
  apply("declined");
  writeConsent({ analytics: false }, CHOICES_KEY);
}

export function withdrawConsent() {
  localStorage.removeItem(STORAGE_KEY);
  apply(null);
  localStorage.removeItem(CHOICES_KEY);
  openConsent(CHOICES_KEY);
}
