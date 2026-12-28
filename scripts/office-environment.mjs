import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// Both adapters are imported by the Nest database provider even when the
// selected database is SQLite. Generate the missing clients before tsc.
export function ensureOfficeClients(api, env) {
  const clients = ["prisma", "postgres"];
  if (
    clients.every((name) =>
      existsSync(join(api, "src/generated", name, "client.ts")),
    )
  )
    return;
  execFileSync("npm", ["run", "db:generate"], {
    cwd: api,
    env,
    stdio: "inherit",
  });
}

// Review subprocesses need OS tooling, never the deployment environment.
// Keep the empty PostgreSQL override so dotenv cannot select a shared DB.
export function officeEnvironment(
  source,
  database,
  { disposable = false } = {},
) {
  const system = Object.fromEntries(
    Object.entries(source).filter(([name]) =>
      /^(PATH|HOME|USERPROFILE|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|TMP|TEMP|TMPDIR|LANG|LC_ALL|TZ|TERM|NO_COLOR|FORCE_COLOR)$/i.test(
        name,
      ),
    ),
  );
  const tools = {
    ...system,
    NODE_ENV: "development",
    DATABASE_URL: database,
    C2T_POSTGRES_URL: "",
    C2T_OFFICE_REVIEW: "local-only",
    ...(disposable && { C2T_OFFICE_TEST: "disposable" }),
  };
  const api = {
    ...tools,
    OPENROUTER_API_KEY: disposable ? "" : (source.OPENROUTER_API_KEY ?? ""),
    open_router_api_key: disposable ? "" : (source.open_router_api_key ?? ""),
    C2T_OLLAMA_MODEL: disposable ? "" : (source.C2T_OLLAMA_MODEL ?? ""),
  };
  return { tools, api };
}
