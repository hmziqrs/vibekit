import { postTwin } from "#src/routes/(blog)/blog/twin.server.ts";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = ({ locals, params }) => postTwin(locals.deps.db, params.slug, "txt");
