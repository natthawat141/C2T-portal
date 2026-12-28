import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

type AppliedMigration = { name: string; digest: string };

// The CLI imports this module from source before a first build. The API
// resolves its own packaged migration directory independently of the cwd.
export function migrationCatalog(base: URL) {
  const migrationNames = readdirSync(base)
    .filter((name) => /^\d+_/.test(name))
    .sort();
  if (!migrationNames.length) throw Error("C2T migrations missing");
  function migration(name: string) {
    const source = readFileSync(new URL(name + "/migration.sql", base), "utf8");
    return {
      source,
      digest: createHash("sha256").update(source).digest("hex"),
    };
  }
  function currentHistory(history: AppliedMigration[]) {
    return (
      history.length === migrationNames.length &&
      migrationNames.every(
        (name, i) =>
          history[i]?.name === name &&
          history[i]?.digest === migration(name).digest,
      )
    );
  }
  return { migrationNames, migration, currentHistory };
}
