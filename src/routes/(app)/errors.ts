import { refusalText } from "#lib/refusal-text.ts";

export function errorText(error: unknown, fallback: string): string {
  const fromBrowser = error instanceof TypeError || error instanceof DOMException;
  return error instanceof Error && !fromBrowser && error.message ? error.message : fallback;
}

export async function readApiError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string; details?: { message?: string }[] } };
    const message = body.error?.details?.[0]?.message ?? body.error?.message;
    return refusalText({ message, status: response.status }, fallback);
  } catch {
    return fallback;
  }
}

export async function request<T>(url: string, fallback: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    ...(body === undefined
      ? undefined
      : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
  if (!response.ok) throw new Error(await readApiError(response, fallback));
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function attempt(
  task: () => Promise<unknown>,
  fallback: string,
): Promise<{ message: string } | undefined> {
  try {
    await task();
    return undefined;
  } catch (error) {
    return { message: errorText(error, fallback) };
  }
}
