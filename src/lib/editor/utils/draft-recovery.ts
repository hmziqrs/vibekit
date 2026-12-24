const DRAFT_KEY_PREFIX = "vibekit-draft-";

export function saveDraft(id: string, json: object, base?: string): boolean {
  try {
    const data = { base, json, savedAt: Date.now() };
    localStorage.setItem(DRAFT_KEY_PREFIX + id, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(id: string): { base?: string; json: object; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY_PREFIX + id);
    if (!raw) return null;
    return JSON.parse(raw) as { base?: string; json: object; savedAt: number };
  } catch {
    return null;
  }
}

export function clearDraft(id: string): boolean {
  try {
    localStorage.removeItem(DRAFT_KEY_PREFIX + id);
    return true;
  } catch {
    return false;
  }
}

export function hasDraft(id: string): boolean {
  return loadDraft(id) !== null;
}
