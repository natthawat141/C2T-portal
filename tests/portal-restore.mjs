import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import pg from "pg";
export async function verify({ uri, db, admin, fileBody, newName }) {
  const copy = newName + "_restore";
  assert(
    /^c2t_test_[a-f0-9]{32}$/.test(newName) &&
      uri.hostname === "127.0.0.1" &&
      uri.pathname === "/" + newName,
  );
  const env = {
    PATH: process.env.PATH,
    PGHOST: uri.hostname,
    PGPORT: uri.port,
    PGUSER: decodeURIComponent(uri.username),
    PGPASSWORD: decodeURIComponent(uri.password),
  };
  const dump = execFileSync(
    "pg_dump",
    ["-n", "c2t", "--no-owner", "--no-acl", "-Fc", newName],
    { env, maxBuffer: 16 * 1024 * 1024 },
  );
  await admin.query("CREATE DATABASE " + copy);
  const target = new URL(uri.href);
  target.pathname = "/" + copy;
  const restored = new pg.Client({ connectionString: target.href });
  try {
    execFileSync(
      "pg_restore",
      ["--exit-on-error", "--no-owner", "--no-acl", "-d", copy],
      { input: dump, env },
    );
    await restored.connect();
    for (const table of [
      "Cohort",
      "StaffGrant",
      "Member",
      "Enrollment",
      "MemberNeed",
      "DealOutcome",
      "BusinessDeal",
      "DealReceipt",
      "ProgrammeSession",
      "OfficeFile",
      "OfficeFact",
      "ClassMark",
      "AssistantTurn",
      "schema_history",
    ]) {
      const sql =
        'SELECT * FROM c2t."' + table + '" t ORDER BY to_jsonb(t)::text';
      assert.deepEqual(
        (await restored.query(sql)).rows,
        (await db.query(sql)).rows,
        table,
      );
    }
    // A dump without triggers would retain the rows but lose the append-only guarantee.
    await assert.rejects(
      restored.query('DELETE FROM c2t."AssistantTurn" WHERE false'),
      /Assistant history is append-only/,
    );
    const sequence =
      'SELECT last_value, is_called FROM c2t."AssistantTurn_seq_seq"';
    assert.deepEqual(
      (await restored.query(sequence)).rows,
      (await db.query(sequence)).rows,
    );
    assert(
      fileBody.equals(
        (await restored.query('SELECT body FROM c2t."OfficeFile"')).rows[0]
          .body,
      ),
    );
    console.log(
      "Restored schema, member, workflow, file, scores and append-only assistant history match",
    );
  } finally {
    await restored.end();
    await admin.query("DROP DATABASE " + copy);
  }
}
