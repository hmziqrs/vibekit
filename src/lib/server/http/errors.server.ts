import type { RequestEvent } from "@sveltejs/kit";

import { HyperError } from "#hyper/error.ts";
import { track } from "#lib/server/http/inflight.server.ts";

export class ApiError extends HyperError {
  constructor(status: number, code: string, message: string, details?: unknown) {
    super({ status, code, message, ...(details === undefined ? {} : { details: details as Record<string, unknown> }) });
    this.name = "ApiError";
  }
}

export interface ErrorOptions {
  details?: unknown;
  headers?: Record<string, string>;
}

export function errorResponse(status: number, code: string, message: string, options: ErrorOptions = {}): Response {
  const error = { code, message, status, ...(options.details === undefined ? {} : { details: options.details }) };
  return Response.json({ error }, { status, ...(options.headers ? { headers: options.headers } : {}) });
}

export function apiEndpoint<Event extends RequestEvent>(
  handler: (event: Event) => Response | Promise<Response>,
): (event: Event) => Promise<Response> {
  return (event) =>
    track(async () => {
      try {
        return await handler(event);
      } catch (error) {
        if (error instanceof HyperError && error.status < 500) {
          return Response.json(error.toJSON(), { status: error.status });
        }
        throw error;
      }
    });
}
