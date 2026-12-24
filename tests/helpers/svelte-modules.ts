import { plugin } from "bun";
import { compile, compileModule } from "svelte/compiler";

const transpiler = new Bun.Transpiler({ loader: "ts" });

void plugin({
  name: "svelte-modules",
  setup(build) {
    build.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => {
      const source = transpiler.transformSync(await Bun.file(path).text());
      return { contents: compileModule(source, { filename: path, generate: "client" }).js.code, loader: "js" };
    });
    build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
      const source = await Bun.file(path).text();
      return { contents: compile(source, { filename: path, generate: "client", runes: true }).js.code, loader: "ts" };
    });
  },
});
