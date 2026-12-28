import {
  readFileSync,
  openSync,
  closeSync,
  fstatSync,
  constants,
} from "node:fs";
import { parseArgs } from "node:util";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { provision } from "./identity-manifest.mjs";

function admin(url, key) {
  if (!key || !key.trim()) throw Error("Provisioning key missing");
  const service = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (resource, init) =>
        fetch(resource, {
          ...init,
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        }),
    },
  }).auth.admin;
  return {
    async get(id) {
      const { data, error } = await service.getUserById(id);
      if (error?.status === 404 && error.code === "user_not_found") return null;
      if (error) throw error;
      return data.user;
    },
    async create(attributes) {
      const { data, error } = await service.createUser(attributes);
      if (error) throw error;
      return data.user;
    },
  };
}

function privateManifest(path) {
  const fd = openSync(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const stats = fstatSync(fd);
    if (
      !stats.isFile() ||
      stats.mode & 0o077 ||
      stats.size > 1024 * 1024 ||
      (process.getuid && process.getuid() !== stats.uid)
    )
      throw Error("Use a private manifest");
    return JSON.parse(readFileSync(fd, "utf8"));
  } finally {
    closeSync(fd);
  }
}

async function run() {
  const { values } = parseArgs({
    options: {
      manifest: { type: "string" },
      apply: { type: "boolean" },
      "check-provider": { type: "boolean" },
    },
  });
  const env = process.env,
    apply = values.apply === true;
  if (apply && values["check-provider"])
    throw Error("Choose --apply or --check-provider");
  const source = privateManifest(values.manifest);
  const serviceURL = env.C2T_SUPABASE_URL;
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(serviceURL))
    throw Error("Invalid issuer");
  const target = new URL(env.C2T_PROVISION_URL);
  const local = ["127.0.0.1", "[::1]"].includes(target.hostname);
  if (
    !["postgresql:", "postgres:"].includes(target.protocol) ||
    target.search ||
    target.hash ||
    !target.username ||
    (!local && !target.password)
  )
    throw Error("Invalid PostgreSQL connection");
  const db = new pg.Client({
    connectionString: target.href,
    application_name: "c2t-provision",
    ssl: local
      ? false
      : {
          rejectUnauthorized: true,
          ...(env.C2T_PG_CA ? { ca: readFileSync(env.C2T_PG_CA, "utf8") } : {}),
        },
    connectionTimeoutMillis: 8000,
    statement_timeout: 10000,
    options:
      "-c search_path=pg_catalog,c2t -c timezone=UTC" +
      (apply ? "" : " -c default_transaction_read_only=on"),
  });
  try {
    await db.connect();
    const rows = await provision(db, source, {
      issuer: serviceURL + "/auth/v1",
      apply,
      provider:
        values["check-provider"] ||
        (apply && source.entries.some((x) => x?.action !== "revoke"))
          ? admin(serviceURL, env.C2T_SUPABASE_SECRET_KEY)
          : undefined,
    });
    console.log(
      JSON.stringify({
        mode: apply
          ? "apply"
          : values["check-provider"]
            ? "read-only-check"
            : "dry-run",
        rows,
      }),
    );
    if (
      rows.some(
        (r) =>
          ![
            "applied",
            "already-applied",
            "ready",
            "backfill",
            "linked",
          ].includes(r.status),
      )
    )
      process.exitCode = 2;
  } finally {
    await db.end();
  }
}

run().catch(() => {
  console.error(
    "Provisioning stopped. Check --manifest (0600 JSON with matching projectRef), C2T_PROVISION_URL, C2T_SUPABASE_URL, schema history, permissions and offline key.",
  );
  process.exitCode = 1;
});
