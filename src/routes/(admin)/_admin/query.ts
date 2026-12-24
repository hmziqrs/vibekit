import { goto } from "$app/navigation";
import { page } from "$app/state";

export function param(name: string, fallback = ""): string {
  return page.url.searchParams.get(name) ?? fallback;
}

export function pageParam(): number {
  const value = Number(param("page", "1"));
  return Number.isInteger(value) && value > 0 ? value : 1;
}

export function hrefWith(patch: Record<string, string | number>): string {
  const next = new URLSearchParams(page.url.searchParams.toString());
  for (const [key, value] of Object.entries(patch)) {
    if (value === "") next.delete(key);
    else next.set(key, String(value));
  }
  const query = next.toString();
  return query ? `${page.url.pathname}?${query}` : page.url.pathname;
}

export function setQuery(patch: Record<string, string | number>): void {
  void goto(hrefWith(patch), { replace: true, reset: false });
}

export function sortParam(fallback: string): { key: string; dir: "asc" | "desc" } {
  const [key = "", dir] = param("sort", fallback).split(":");
  return { key, dir: dir === "asc" ? "asc" : "desc" };
}

export function toggleSort(key: string, current: { key: string; dir: "asc" | "desc" }): void {
  const dir = current.key === key && current.dir === "asc" ? "desc" : "asc";
  setQuery({ sort: `${key}:${dir}`, page: "" });
}
