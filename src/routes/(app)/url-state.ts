import { goto } from "$app/navigation";

export function withParams(url: { href: string }, changes: Record<string, string | null>): string {
  const next = new URL(url.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null || value === "") next.searchParams.delete(key);
    else next.searchParams.set(key, value);
  }
  return `${next.pathname}${next.search}`;
}

export function setParams(url: { href: string }, changes: Record<string, string | null>): Promise<void> {
  return goto(withParams(url, changes), { replace: true, reset: false });
}

export function pageParam(url: { searchParams: { get(name: string): string | null } }, name = "page"): number {
  const page = Number(url.searchParams.get(name) ?? "1");
  return Number.isInteger(page) && page > 0 ? page : 1;
}
