import { datetime, number } from "#lib/paraglide/registry.js";
import { getLocale } from "#lib/paraglide/runtime.js";

export function formatDate(date: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  const locale = getLocale();
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return datetime(locale, d, options);
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return number(getLocale(), value, options);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return formatNumber(bytes, { style: "unit", unit: "byte" });
  if (bytes < 1024 * 1024)
    return formatNumber(bytes / 1024, { style: "unit", unit: "kilobyte", maximumFractionDigits: 1 });
  return formatNumber(bytes / (1024 * 1024), { style: "unit", unit: "megabyte", maximumFractionDigits: 1 });
}
