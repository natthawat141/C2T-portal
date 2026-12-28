import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyPortalAssets } from "../scripts/portal-assets.mjs";

test("the release check includes lazy routes and rejects local role-picker and stale bundles", (t) => {
  const root = mkdtempSync(join(tmpdir(), "c2t-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const app of ["admin", "member"]) {
    const folder = join(root, app);
    mkdirSync(join(folder, ".vite"), { recursive: true });
    const html = app === "admin" ? "office.html" : "index.html";
    const prefix = app === "admin" ? "/admin/" : "/";
    writeFileSync(
      join(folder, html),
      '<script src="' + prefix + 'app.js"></script>',
    );
    writeFileSync(
      join(folder, ".vite/manifest.json"),
      JSON.stringify({
        [html]: { file: "app.js", isEntry: true, dynamicImports: ["report"] },
        report: { file: "report.js", css: ["table.css"] },
      }),
    );
    for (const file of ["app.js", "report.js", "table.css"])
      writeFileSync(join(folder, file), "/* bundled */");
  }
  verifyPortalAssets(root);
  const chunk = join(root, "admin/report.js");
  rmSync(chunk);
  assert.throws(() => verifyPortalAssets(root), /report.js/);
  writeFileSync(chunk, "");
  assert.throws(() => verifyPortalAssets(root), /empty/);
  writeFileSync(chunk, "/* bundled */");
  writeFileSync(
    join(root, "admin/office.html"),
    '<script src="/admin/old.js"></script>',
  );
  assert.throws(() => verifyPortalAssets(root), /disagree/);
  writeFileSync(
    join(root, "admin/office.html"),
    '<meta name="c2t-local-workspace"><script src="/admin/app.js"></script>',
  );
  assert.throws(() => verifyPortalAssets(root), /Local Workspace/);
});
