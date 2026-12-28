import assert from "node:assert/strict";
import { test } from "node:test";
import { officeEnvironment } from "../scripts/office-environment.mjs";
import { currentHistory, install } from "../scripts/portal-schema.mjs";

const ambient = {
  PATH: "/usr/bin",
  NODE_ENV: "production",
  C2T_POSTGRES_URL: "shared",
  DATABASE_URL: "file:shared",
  C2T_OTP_SECRET: "private",
  C2T_AUTH_PROVIDER: "private",
  C2T_AUTH_STATE_KEY: "private",
  C2T_SUPABASE_SECRET_KEY: "private",
  C2T_SUPABASE_URL: "private",
  C2T_SUPABASE_PUBLISHABLE_KEY: "private",
  C2T_PROVISION_URL: "private",
  C2T_MIGRATION_URL: "private",
  C2T_RESEND_API_KEY: "private",
  C2T_R2_ACCESS_KEY_ID: "private",
  C2T_R2_SECRET_ACCESS_KEY: "private",
  C2T_STORAGE: "r2",
  C2T_R2_BUCKET: "private",
  VITE_UNRELATED: "private",
  OPENROUTER_API_KEY: "review",
  open_router_api_key: "other",
  C2T_OLLAMA_MODEL: "review-model",
};
const sqlite = "file:./.local/office-review.db";

test("office review keeps PostgreSQL and deployment secrets out of all children", () => {
  const { tools, api } = officeEnvironment(ambient, sqlite);
  for (const env of [tools, api]) {
    assert.equal(env.PATH, ambient.PATH);
    assert.equal(env.NODE_ENV, "development");
    assert.equal(env.DATABASE_URL, sqlite);
    assert.equal(env.C2T_POSTGRES_URL, "");
    assert(!Object.values(env).includes("private"));
  }
  for (const key of [
    "OPENROUTER_API_KEY",
    "open_router_api_key",
    "C2T_OLLAMA_MODEL",
  ]) {
    assert.equal(tools[key], undefined);
    assert.equal(api[key], ambient[key]);
  }
});

test("the disposable sandbox never receives developer model settings", () => {
  const { tools, api } = officeEnvironment(ambient, sqlite, {
    disposable: true,
  });
  for (const env of [tools, api]) {
    assert.equal(env.C2T_OFFICE_TEST, "disposable");
    assert.equal(env.C2T_POSTGRES_URL, "");
    assert(
      !env.OPENROUTER_API_KEY &&
        !env.open_router_api_key &&
        !env.C2T_OLLAMA_MODEL,
    );
  }
});

test("the migration CLI and startup check agree without a compiled app or live database", async () => {
  const history = [];
  const stub = {
    async query(sql, parameters) {
      if (sql.includes("to_regnamespace"))
        return { rows: [{ present: false }] };
      if (sql.includes("SELECT name,digest FROM c2t.schema_history"))
        return { rows: [] };
      if (sql.includes("INSERT INTO schema_history(")) {
        const [name, digest] = parameters;
        history.push({ name, digest });
      }
      return { rows: [] };
    },
  };
  await install(stub, { newOnly: true });
  assert(history.some(({ name }) => name === "0004_assistant_history"));
  assert(currentHistory(history));
  assert(!currentHistory(history.slice(0, -1)));
  assert(!currentHistory([...history, { name: "9999_unknown", digest: "" }]));
  history[0].digest = "drift";
  assert(!currentHistory(history));
});

test("development R2 uses a private, explicit account and never forwards keys from the file", async () => {
  const { mkdtemp, writeFile, rm, chmod } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { devStorage } = await import("../scripts/dev-storage.mjs");
  const dir = await mkdtemp(join(tmpdir(), "c2t-config-"));
  try {
    const file = join(dir, "config");
    assert.deepEqual(devStorage(file), { C2T_STORAGE: "local" });
    const account = "e".repeat(32);
    const config = [
      "C2T_STORAGE=r2",
      "C2T_R2_ACCOUNT_ID=" + account,
      "C2T_R2_PREFIX=dev",
      "C2T_R2_BUCKET=example",
      "C2T_R2_AUTH=wrangler",
      "C2T_R2_SECRET_ACCESS_KEY=secret",
      "VITE_INJECT=secret",
    ].join("\n");
    await writeFile(file, config, { mode: 0o600 });
    assert.deepEqual(devStorage(file), {
      C2T_STORAGE: "r2",
      C2T_R2_ACCOUNT_ID: account,
      C2T_R2_PREFIX: "dev",
      C2T_R2_BUCKET: "example",
      C2T_R2_AUTH: "wrangler",
    });
    await chmod(file, 0o644);
    assert.throws(() => devStorage(file));
    await chmod(file, 0o600);
    await writeFile(file, config.replace("PREFIX=dev", "PREFIX=prod"));
    assert.throws(() => devStorage(file));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
