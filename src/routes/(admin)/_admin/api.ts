import { common_generic_error } from "#lib/paraglide/messages/common_generic_error.js";
import { refusalText } from "#lib/refusal-text.ts";

interface ErrorBody {
  error?: { message?: unknown; details?: unknown };
}

function detailMessage(details: unknown): string | undefined {
  if (!Array.isArray(details)) return undefined;
  const [first] = details as { message?: unknown }[];
  return typeof first?.message === "string" ? first.message : undefined;
}

export function errorText(body: unknown, fallback: string): string {
  const error = (body as ErrorBody | null)?.error;
  const message = typeof error?.message === "string" && error.message !== "" ? error.message : undefined;
  return refusalText({ message: detailMessage(error?.details) ?? message }, fallback);
}

export async function getJson<T>(url: string, fallback: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(errorText(await res.json().catch(() => null), fallback));
  return (await res.json()) as T;
}

export async function send<T = unknown>(url: string, method: string, fallback: string, body?: unknown): Promise<T> {
  const init: RequestInit =
    body === undefined
      ? { method }
      : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" }, method };
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(errorText(await res.json().catch(() => null), fallback));
  return (await res.json().catch(() => null)) as T;
}

export async function attempt(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return "";
  } catch (error) {
    return error instanceof Error && !(error instanceof TypeError) ? error.message : common_generic_error();
  }
}

export async function confirmed(action: () => Promise<unknown>): Promise<{ message: string } | undefined> {
  const message = await attempt(action);
  return message ? { message } : undefined;
}
