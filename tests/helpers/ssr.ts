import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { compile, compileModule } from "svelte/compiler";

const root = Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, "");
const transpiler = new Bun.Transpiler({ loader: "ts" });
const resolved = (specifier: string) => Bun.fileURLToPath(import.meta.resolve(specifier));

const STUBS: Record<string, string> = {
  "$app/env": "export const browser = false, dev = false, building = false, version = 'test';",
  "$app/env/public": "export const PUBLIC_BETTER_AUTH_URL = '', PUBLIC_FIREBASE_CONFIG = '';",
  "$app/navigation":
    "export const goto = () => {}, afterNavigate = () => {}, beforeNavigate = () => {}, onNavigate = () => {}, invalidateAll = () => {}, replaceState = () => {};",
  "$app/paths": "export const resolve = (path) => path, base = '';",
  "$app/state": "export const page = { url: new URL('http://localhost/app'), data: {}, params: {}, state: {} };",
};

const virtualModules: import("bun").BunPlugin = {
  name: "ssr",
  setup(build) {
    build.onResolve({ filter: /^svelte\/internal\// }, ({ path }) => ({ path: resolved(path) }));
    build.onResolve({ filter: /^\$app\// }, ({ path }) => ({ path, namespace: "stub" }));
    build.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({ contents: STUBS[path] ?? "", loader: "js" }));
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
      contents: compile(await Bun.file(path).text(), { filename: path, generate: "server", css: "external" }).js.code,
      loader: "ts",
    }));
    build.onLoad({ filter: /\.svelte\.(ts|js)$/ }, async ({ path }) => ({
      contents: compileModule(transpiler.transformSync(await Bun.file(path).text()), {
        filename: path,
        generate: "server",
      }).js.code,
      loader: "js",
    }));
  },
};

export interface RenderOptions {
  props?: Record<string, unknown>;
  context?: [string, unknown][];
  queries?: [unknown[], unknown][];
}

export type ServerRender = (options?: RenderOptions) => string;

export async function serverRenderer(component: string): Promise<ServerRender> {
  const source = mkdtempSync(join(tmpdir(), "vibekit-ssr-source-"));
  const output = mkdtempSync(join(tmpdir(), "vibekit-ssr-"));
  await Bun.write(
    join(source, "wrapper.svelte"),
    `<script>
  import { QueryClient, QueryClientProvider } from ${JSON.stringify(resolved("@tanstack/svelte-query"))}
  import Component from ${JSON.stringify(resolved(component))}
  const { props, queries } = $props()
  const client = new QueryClient()
  for (const [key, data] of queries) client.setQueryData(key, data)
</script>
<QueryClientProvider {client}><Component {...props} /></QueryClientProvider>`,
  );
  const server = resolved("svelte").replace(/src[\\/].*$/, "src/server/index.js");
  await Bun.write(
    join(source, "source.ts"),
    `export { default as Wrapper } from "./wrapper.svelte";
export { render } from ${JSON.stringify(server)};`,
  );
  const built = await Bun.build({
    entrypoints: [join(source, "source.ts")],
    outdir: output,
    target: "bun",
    plugins: [virtualModules],
  });
  if (!built.success) throw new AggregateError(built.logs, "server build failed");
  const bundle = (await import(join(output, "source.js"))) as {
    Wrapper: unknown;
    render: (component: unknown, options: unknown) => { body: string };
  };
  rmSync(source, { force: true, recursive: true });
  rmSync(output, { force: true, recursive: true });
  return ({ props = {}, context = [], queries = [] } = {}) =>
    bundle.render(bundle.Wrapper, { props: { props, queries }, context: new Map(context) }).body;
}
