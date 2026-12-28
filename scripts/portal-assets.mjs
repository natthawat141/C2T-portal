import { readFileSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";

// The entry HTML lists only eager dependencies. Workspace pages and member
// routes can be requested hours after login, so check the full Vite manifest.
export function verifyPortalAssets(webRoot) {
  for (const [app, entry, prefix] of [
    ["member", "index.html", "/"],
    ["admin", "office.html", "/admin/"],
  ]) {
    const root = resolve(webRoot, app);
    const html = readFileSync(resolve(root, entry), "utf8");
    if (html.includes("c2t-local-workspace"))
      throw Error("Local Workspace assets require start:portal:local");
    const manifest = JSON.parse(
      readFileSync(resolve(root, ".vite/manifest.json"), "utf8"),
    );
    const assets = new Set();
    const entryFiles = new Set();
    for (const chunk of Object.values(manifest)) {
      if (chunk.isEntry) entryFiles.add(chunk.file);
      for (const key of [
        ...(chunk.imports ?? []),
        ...(chunk.dynamicImports ?? []),
      ]) {
        if (!Object.hasOwn(manifest, key))
          throw Error("Incomplete Vite manifest for " + app);
      }
      for (const file of [
        chunk.file,
        ...(chunk.css ?? []),
        ...(chunk.assets ?? []),
      ])
        assets.add(file);
    }
    let linked = false;
    for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
      if (!url.startsWith(prefix)) throw Error("Wrong public path for " + app);
      const file = url.slice(prefix.length).split(/[?#]/, 1)[0];
      if (file.endsWith(".js") && entryFiles.has(file)) linked = true;
      assets.add(file);
    }
    if (!linked) throw Error("HTML and Vite manifest disagree for " + app);
    for (const file of assets) {
      const asset = resolve(root, file);
      if (!asset.startsWith(root + sep))
        throw Error("Invalid build path for " + app);
      const stat = statSync(asset);
      if (!stat.isFile() || stat.size === 0)
        throw Error("Missing or empty build file for " + app);
    }
  }
}
