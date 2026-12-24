import type { z } from "zod/v4";

export type FormResult = { message: string; field?: string } | undefined;

export function invalid({ issues }: z.ZodError): { message: string; field?: string } {
  const [issue] = issues;
  const field = issue?.path[0];
  const message = issue?.message ?? "";
  return field === undefined ? { message } : { message, field: String(field) };
}
