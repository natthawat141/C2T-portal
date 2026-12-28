import { readFileSync, globSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";
import assert from "node:assert/strict";
import { test } from "node:test";

// Follow eager ESM edges only. Type-only and on-demand dependencies are not
// evaluated at initialization. TypeScript separately checks module resolution.
test("application source has no static import cycles", () => {
  const files = new Set(
    globSync([
      "apps/*/src/**/*.{ts,tsx,js,mjs}",
      "packages/*/src/**/*.{ts,tsx,js,mjs}",
    ]).filter(
      (file) => !file.includes("/generated/") && !file.endsWith(".d.ts"),
    ),
  );
  const packages = new Map();
  for (const file of globSync("packages/*/package.json")) {
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    for (const [key, value] of Object.entries(
      typeof pkg.exports === "string"
        ? { ".": pkg.exports }
        : (pkg.exports ?? {}),
    ))
      if (typeof value === "string")
        packages.set(join(pkg.name, key), join(dirname(file), value));
  }
  const edges = new Map();
  for (const file of files) {
    const parsed = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
    );
    const references = [];
    for (const stmt of parsed.statements) {
      if (
        !(ts.isImportDeclaration(stmt) || ts.isExportDeclaration(stmt)) ||
        !stmt.moduleSpecifier
      )
        continue;
      const clause = stmt.importClause ?? stmt;
      const bindings = clause.namedBindings ?? stmt.exportClause;
      if (
        clause.isTypeOnly ||
        (!clause.name &&
          bindings?.elements?.length &&
          bindings.elements.every((e) => e.isTypeOnly))
      )
        continue;
      const name = stmt.moduleSpecifier.text;
      const base = name.startsWith("@/")
        ? join(...file.split("/").slice(0, 3), name.slice(2))
        : name.startsWith(".")
          ? join(dirname(file), name)
          : packages.get(name);
      if (!base) continue;
      const path = base.replace(/\.js$/, "");
      const target = [
        base,
        path + ".ts",
        path + ".tsx",
        path + "/index.ts",
        path + "/index.tsx",
      ].find((f) => files.has(f));
      if (target) references.push(target);
    }
    edges.set(file, references);
  }

  const done = new Set();
  const path = new Set();
  function visit(file) {
    if (path.has(file)) {
      const trace = [...path];
      assert.fail(
        "Circular import: " +
          trace.slice(trace.indexOf(file)).concat(file).join(" → "),
      );
    }
    if (done.has(file)) return;
    path.add(file);
    for (const ref of edges.get(file)) visit(ref);
    path.delete(file);
    done.add(file);
  }
  for (const file of files) visit(file);
});
