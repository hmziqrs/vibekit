import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Window } from "happy-dom";
import { compile, compileModule } from "svelte/compiler";

const root = Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, "");
const transpiler = new Bun.Transpiler({ loader: "ts" });
const resolved = (specifier: string) => Bun.fileURLToPath(import.meta.resolve(specifier));

const svelteSource = resolved("svelte").replace(/src[\\/].*$/, "src/");

let backendFetch: (input: string | URL | Request, init?: RequestInit) => Promise<Response> = () =>
  Promise.reject(new Error("No backend is routed"));

const DOM_CLASSES = ["Event", "CustomEvent", "EventTarget", "KeyboardEvent", "MouseEvent", "FocusEvent", "FormData"];

function installDom(url: string): void {
  if ("window" in globalThis && "document" in globalThis) return;
  const window = new Window({ url }) as unknown as Record<string, unknown>;
  const target = globalThis as unknown as Record<string, unknown>;
  for (let owner: object | null = window; owner && owner !== Object.prototype; owner = Object.getPrototypeOf(owner)) {
    for (const name of Object.getOwnPropertyNames(owner)) {
      if (name in target) continue;
      const value = window[name];
      target[name] = typeof value === "function" && /^[a-z]/.test(name) ? value.bind(window) : value;
    }
  }
  for (const name of DOM_CLASSES) target[name] = window[name];
  for (const name of ["document", "navigator", "location"]) target[name] = window[name];
  target["window"] = globalThis;
}

function stubs(pageUrl: string): Record<string, string> {
  return {
    "$app/env": "export const browser = true, dev = false, building = false, version = 'test';",
    "$app/env/public": "export const PUBLIC_BETTER_AUTH_URL = '', PUBLIC_FIREBASE_CONFIG = '';",
    "$app/navigation":
      "export const goto = async () => {}, afterNavigate = () => {}, beforeNavigate = () => {}, onNavigate = () => {}, invalidateAll = async () => {}, replaceState = () => {};",
    "$app/paths": "export const resolve = (path) => path, base = '';",
    "$app/state": `export const page = { url: new URL(${JSON.stringify(pageUrl)}), data: {}, params: {}, state: {} };`,
  };
}

function clientModules(pageUrl: string): import("bun").BunPlugin {
  const virtual = stubs(pageUrl);
  return {
    name: "client",
    setup(build) {
      build.onResolve({ filter: /^svelte\/internal\// }, ({ path }) => ({
        path: path.endsWith("/init-operations") ? join(svelteSource, "internal/init-operations.js") : resolved(path),
      }));
      build.onResolve({ filter: /^\$app\// }, ({ path }) => ({ path, namespace: "stub" }));
      build.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({
        contents: virtual[path] ?? "",
        loader: "js",
      }));
      build.onResolve({ filter: /\?raw$/ }, ({ path }) => ({
        path: resolved(path.replace("?raw", "")),
        namespace: "raw",
      }));
      build.onLoad({ filter: /.*/, namespace: "raw" }, async ({ path }) => ({
        contents: `export default ${JSON.stringify(await Bun.file(path).text())};`,
        loader: "js",
      }));
      build.onResolve({ filter: /^\$paraglide\// }, ({ path }) => ({
        path: join(root, "src/lib/paraglide", path.slice("$paraglide/".length)),
      }));
      build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({
        contents: compile(await Bun.file(path).text(), { filename: path, generate: "client", css: "external" }).js.code,
        loader: "ts",
      }));
      build.onLoad({ filter: /\.svelte\.(ts|js)$/ }, async ({ path }) => ({
        contents: compileModule(transpiler.transformSync(await Bun.file(path).text()), {
          filename: path,
          generate: "client",
        }).js.code,
        loader: "js",
      }));
    },
  };
}

export type ClientMount = (props?: object) => () => void;

export async function clientMounter(component: string, pageUrl: string): Promise<ClientMount> {
  const source = mkdtempSync(join(tmpdir(), "vibekit-client-source-"));
  const output = mkdtempSync(join(tmpdir(), "vibekit-client-"));
  await Bun.write(
    join(source, "wrapper.svelte"),
    `<script>
  import { QueryClient, QueryClientProvider } from ${JSON.stringify(resolved("@tanstack/svelte-query"))}
  import Component from ${JSON.stringify(resolved(component))}
  const { props } = $props()
  const client = new QueryClient()
</script>
<QueryClientProvider {client}><Component {...props} /></QueryClientProvider>`,
  );
  await Bun.write(
    join(source, "source.ts"),
    `export { default as Wrapper } from "./wrapper.svelte";
export { mount, unmount } from ${JSON.stringify(join(svelteSource, "index-client.js"))};`,
  );
  const built = await Bun.build({
    entrypoints: [join(source, "source.ts")],
    outdir: output,
    target: "browser",
    conditions: ["browser", "svelte"],
    plugins: [clientModules(pageUrl)],
  });
  if (!built.success) throw new AggregateError(built.logs, "client build failed");
  installDom(pageUrl);
  // why: Better Auth's client keeps the fetch that exists when its module loads, so this must be set before the import.
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => backendFetch(input, init)) as typeof fetch;
  const bundle = (await import(join(output, "source.js"))) as {
    Wrapper: unknown;
    mount: (component: unknown, options: unknown) => object;
    unmount: (mounted: object) => Promise<void>;
  };
  rmSync(source, { force: true, recursive: true });
  rmSync(output, { force: true, recursive: true });
  return (props = {}) => {
    const mounted = bundle.mount(bundle.Wrapper, { target: document.body, props: { props } });
    return () => {
      void bundle.unmount(mounted);
      document.body.innerHTML = "";
    };
  };
}

interface Backend {
  request: (path: string, method: string, body?: string) => Promise<Response>;
}

export interface Call {
  method: string;
  path: string;
  status: number;
  body: string;
}

export function routeFetch(backend: Backend, origin: string): Call[] {
  const calls: Call[] = [];
  backendFetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(new URL(String(input), origin), init);
    const url = new URL(request.url);
    const body = request.method === "GET" ? "" : await request.text();
    const response = await backend.request(url.pathname + url.search, request.method, body || undefined);
    calls.push({ method: request.method, path: url.pathname, status: response.status, body });
    return response;
  };
  return calls;
}

export async function until(ready: () => unknown, what: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (ready()) return;
    await Bun.sleep(10);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

export function pageText(): string {
  return document.body.textContent?.replaceAll(/\s+/g, " ") ?? "";
}

export function buttons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll("button")].filter((button) => button.textContent?.trim() === name);
}

export function click(name: string): void {
  const [button] = buttons(name);
  if (!button) throw new Error(`No button named ${name}`);
  button.click();
}

export function fill(selector: string, value: string): void {
  const input = document.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`Nothing matches ${selector}`);
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export function submit(selector = "form"): void {
  const form = document.querySelector<HTMLFormElement>(selector);
  if (!form) throw new Error(`Nothing matches ${selector}`);
  form.requestSubmit();
}
