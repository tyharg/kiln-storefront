import { build } from "esbuild";
import {
  existsSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname, relative } from "node:path";
import { routes } from "./router.mjs";

const dev = process.argv.includes("--dev");
const root = process.cwd();
const q = JSON.stringify;
function files(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) =>
      relative(dir, resolve(e.parentPath, e.name)).replaceAll("\\", "/"),
    )
    .filter((path) => !path.split("/").some((p) => p.startsWith(".")))
    .sort();
}
const assets = {
  name: "public-paths",
  setup(b) {
    b.onResolve({ filter: /^[/]/ }, (a) =>
      a.kind === "url-token" ? { path: a.path, external: true } : undefined,
    );
  },
};
const common = {
  bundle: true,
  write: false,
  jsx: "automatic",
  target: "es2022",
  format: "esm",
  minify: !dev,
  define: { "process.env.NODE_ENV": q(dev ? "development" : "production") },
};

async function compile(dir = ".kiln", revision = null) {
  const source = files("app");
  const table = routes(source);
  if (!table.length) throw Error("No app/**/page.tsx routes");
  const pages = [...new Set(table.flatMap((r) => [r.file, ...r.layouts]))];
  const clients = new Map();
  // Ask esbuild for actual runtime exports after it erases TypeScript types.
  const candidates = ["app", "components", "hooks", "lib"]
    .flatMap((dir) => files(dir).map((f) => dir + "/" + f))
    .filter(
      (f) =>
        /\.[jt]sx?$/.test(f) &&
        /^\s*["']use client["']/.test(readFileSync(f, "utf8")),
    );
  for (const file of candidates) {
    const meta = await build({
      entryPoints: [file],
      write: false,
      bundle: false,
      format: "esm",
      metafile: true,
      jsx: "automatic",
    });
    const names = Object.values(meta.metafile.outputs)[0].exports;
    clients.set(resolve(file), { file, names, index: clients.size });
  }
  const browserImports = [],
    entries = [];
  for (const { file, names, index } of clients.values()) {
    browserImports.push("import * as c" + index + " from " + q("./" + file));
    for (const name of names)
      entries.push(q(file + "#" + name) + ":c" + index + "[" + q(name) + "]");
  }
  const outputs = [];
  const refresh = dev && entries.length > 0 && hasRefresh();
  if (refresh) {
    const shared = await build({
      ...common,
      platform: "browser",
      outfile: dir + "/runtime.js",
      stdin: {
        resolveDir: root,
        contents: `const runtime = require("react-refresh/runtime");
        runtime.injectIntoGlobalHook(window);
        globalThis.__kilnReact = {
          runtime, react: require("react"), "react-dom":require("react-dom"),
          "react-dom/client":require("react-dom/client"), "react/jsx-runtime":require("react/jsx-runtime"),
          "react/jsx-dev-runtime":require("react/jsx-dev-runtime")
        };`,
      },
    });
    outputs.push(...shared.outputFiles);
  }
  if (entries.length) {
    const browser = await build({
      ...common,
      platform: "browser",
      outfile: dir + "/client.js",
      banner: refresh ? { js: 'import "/_kiln/runtime.js";' } : {},
      stdin: {
        resolveDir: root,
        contents: [
          ...browserImports,
          'import {hydrate} from "./generated/kiln/hydrate.mjs"',
          ...(refresh
            ? [
                'import {refresh} from "./generated/kiln/refresh.mjs"',
                "refresh({" + entries.join(",") + "}, hydrate)",
              ]
            : ["hydrate({" + entries.join(",") + "})"]),
        ].join("\n"),
      },
      plugins: [
        assets,
        {
          name: "kiln-browser",
          setup(b) {
            if (refresh) {
              b.onResolve(
                {
                  filter:
                    /^react(?:-dom(?:\/client)?|\/jsx-(?:dev-)?runtime)?$/,
                },
                (args) => ({ path: args.path, namespace: "kiln-react" }),
              );
              b.onLoad({ filter: /.*/, namespace: "kiln-react" }, (args) => ({
                contents:
                  "module.exports=globalThis.__kilnReact[" + q(args.path) + "]",
              }));
            }
            b.onLoad(
              {
                filter:
                  /\/generated\/(server\.ts|kiln\/request\.ts)$|\/payload\.config\.ts$|\.server\.[jt]sx?$/,
              },
              (args) => {
                throw Error(
                  "Server module imported by a client component: " + args.path,
                );
              },
            );
          },
        },
      ],
    });
    outputs.push(...browser.outputFiles);
  }
  const imports = pages.map(
    (f, i) => "import * as p" + i + " from " + q("./app/" + f),
  );
  const modules = pages.map((f, i) => q(f) + ":p" + i).join(",");
  const server = await build({
    ...common,
    platform: "node",
    packages: "external",
    outfile: dir + "/server.mjs",
    stdin: {
      resolveDir: root,
      contents: [
        ...imports,
        'import {serve} from "./generated/kiln/http.mjs"',
        "serve(" +
          q(table) +
          ",{" +
          modules +
          "}," +
          q(files("public")) +
          "," +
          Boolean(entries.length) +
          "," +
          q(revision) +
          ")",
      ].join("\n"),
    },
    plugins: [
      assets,
      {
        name: "kiln-ssr",
        setup(b) {
          b.onResolve({ filter: /^kiln-original:/ }, (args) => ({
            path: args.path.slice(14),
            namespace: "original",
          }));
          b.onLoad({ filter: /.*/, namespace: "original" }, ({ path }) => ({
            contents: readFileSync(path, "utf8"),
            loader: path.endsWith("x") ? "tsx" : "ts",
            resolveDir: dirname(path),
          }));
          b.onLoad({ filter: /\.[jt]sx?$/, namespace: "file" }, ({ path }) => {
            const item = clients.get(path);
            if (!item) return;
            const code = [
              'import {island} from "./generated/kiln/island"',
              "import * as raw from " + q("kiln-original:" + path),
            ];
            for (const name of item.names) {
              const keyword =
                name === "default"
                  ? "export default "
                  : "export const " + name + "=";
              code.push(
                keyword +
                  "island(raw[" +
                  q(name) +
                  "]," +
                  q(item.file + "#" + name) +
                  ")",
              );
            }
            return { contents: code.join("\n"), resolveDir: root };
          });
        },
      },
    ],
  });
  outputs.push(...server.outputFiles);
  mkdirSync(dir, { recursive: true });
  for (const name of ["client.js", "server.css", "client.css"]) {
    if (!outputs.some((o) => o.path === resolve(dir, name)))
      rmSync(dir + "/" + name, { force: true });
  }
  for (const output of outputs) writeFileSync(output.path, output.contents);
  console.log(
    "Kiln built",
    table.length,
    "routes,",
    entries.length,
    "client exports",
  );
  return {
    refresh,
    clients: new Set(candidates),
    boundaries: entries.join("|"),
    styles: outputs
      .filter((o) => o.path.endsWith(".css"))
      .map((o) => relative(dir, o.path))
      .join("|"),
  };
}

function hasRefresh() {
  try {
    createRequire(import.meta.url).resolve("react-refresh/runtime");
    return true;
  } catch {
    return false;
  }
}
if (dev) {
  const { develop } = await import("./dev.mjs");
  await develop(compile);
} else await compile();
