// Resolve missing application symbols using the installed TypeScript compiler.
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
const config = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
const { fileNames, options } = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  process.cwd(),
);
const program = ts.createProgram(fileNames, options);
const checker = program.getTypeChecker();
const modules = new Map();
for (const src of program.getSourceFiles()) {
  const name = path.relative(process.cwd(), src.fileName);
  if (!/^(generated|components|hooks|lib)\/.*\.tsx?$/.test(name)) continue;
  const sym = checker.getSymbolAtLocation(src);
  if (!sym) continue;
  for (const key of checker.getExportsOfModule(sym)) {
    const n = key.name;
    if (n === "default") continue;
    modules.set(n, modules.has(n) ? null : "@/" + name.replace(/\.tsx?$/, ""));
  }
}
for (const src of program.getSourceFiles()) {
  if (!path.relative(process.cwd(), src.fileName).startsWith("app/")) continue;
  const needed = new Map();
  for (const d of program.getSemanticDiagnostics(src)) {
    if (d.code !== 2304 && d.code !== 2552) continue;
    const name = src.text.slice(d.start, d.start + d.length),
      mod = modules.get(name);
    if (
      !mod ||
      ((mod === "@/generated/server" || mod.startsWith("@/generated/kiln/")) &&
        /^\s*["']use client/.test(src.text))
    )
      continue;
    if (!needed.has(mod)) needed.set(mod, new Set());
    needed.get(mod).add(name);
  }
  if (!needed.size) continue;
  const imports = Array.from(
    needed,
    ([mod, names]) =>
      "import { " +
      Array.from(names).join(", ") +
      " } from " +
      JSON.stringify(mod) +
      ";\n",
  ).join("");
  const first = src.statements.find(
    (s) => !ts.isExpressionStatement(s) || !ts.isStringLiteral(s.expression),
  );
  if (first)
    fs.writeFileSync(
      src.fileName,
      src.text.slice(0, first.getStart()) +
        imports +
        src.text.slice(first.getStart()),
    );
}
