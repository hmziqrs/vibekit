import { mock } from "bun:test";

import "#root/tests/helpers/svelte-modules.ts";

void mock.module("$env/dynamic/private", () => ({ env: process.env }));
void mock.module("$env/dynamic/public", () => ({ env: process.env }));
void mock.module("$app/server", () => ({
  getRequestEvent: () => {
    throw new Error("getRequestEvent has no request under bun test");
  },
}));
void mock.module("$app/env", () => ({ browser: false, building: false, dev: false, version: "test" }));
void mock.module("$app/environment", () => ({ browser: false, building: false, dev: false, version: "test" }));
