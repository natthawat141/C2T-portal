import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

// Replay the source migrations separately. Hand-authored SQLite indexes,
// triggers and FK actions are not all represented in the ORM model.
function compareSource(sql) {
  const sqlite = new DatabaseSync(":memory:");
  const migrations = new URL("../migrations/", import.meta.url);
  try {
    for (const directory of readdirSync(migrations, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()) {
      sqlite.exec(
        readFileSync(new URL(directory + "/migration.sql", migrations), "utf8"),
      );
    }
    const objects = sqlite
      .prepare(
        "SELECT name,type FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'",
      )
      .all();
    const source = objects.filter((t) => t.type === "table");
    const target = new Map(
      Array.from(
        sql.matchAll(/CREATE TABLE "([^"]+)" \(([\s\S]+?)\n\);/g),
        (m) => [m[1], m[2]],
      ),
    );
    for (const { name } of source) {
      const columns = sqlite
        .prepare("SELECT name FROM pragma_table_info(?)")
        .all(name)
        .map((c) => c.name)
        .sort();
      assert(target.has(name), name + " missing in PostgreSQL");
      assert.deepEqual(
        [...target.get(name).matchAll(/^ +(?:"([^"]+)"|([a-z_]+)) /gm)]
          .map((m) => m[1] ?? m[2])
          .sort(),
        columns,
        name + " column mismatch",
      );
      for (const fk of sqlite
        .prepare("SELECT * FROM pragma_foreign_key_list(?)")
        .all(name)) {
        const clause = `FOREIGN KEY ("${fk.from}") REFERENCES "${fk.table}"("${fk.to}") ON DELETE ${fk.on_delete} ON UPDATE ${fk.on_update}`;
        assert(
          sql
            .split("\n")
            .some(
              (line) =>
                line.startsWith(`ALTER TABLE "${name}"`) &&
                line.includes(clause),
            ),
          name + " missing " + clause,
        );
      }
    }
    for (const { name, type } of objects) {
      if (type === "index")
        assert(
          sql.includes('INDEX "' + name + '"') ||
            sql.includes("INDEX " + name + " "),
          "Missing index " + name,
        );
      if (type === "trigger")
        assert(
          name.startsWith("assistant_history_no_")
            ? sql.includes(
                'BEFORE UPDATE OR DELETE OR TRUNCATE ON "AssistantTurn"',
              )
            : sql.includes("CREATE TRIGGER " + name + " "),
          "Missing trigger " + name,
        );
    }
    console.log(
      `SQLite parity: ${source.length} tables, column names, named indexes, FK actions and triggers checked.`,
    );
  } finally {
    sqlite.close();
  }
}

// Resolve only the disposable verification toolchain, never the app's runtime.
const load = createRequire(
  new URL("../../../../.local/pg-verify/check.cjs", import.meta.url),
);

export async function verify(snapshot) {
  // AssistantTurn is hand-written in both engines, outside Prisma's projection.
  const history = readFileSync(
    new URL(
      "./migrations/0004_assistant_history/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const sql = snapshot.replace(/COMMIT;\s*$/, () => history + "\nCOMMIT;\n");
  compareSource(sql);
  const { PGlite } = load("@electric-sql/pglite");
  const db = await PGlite.create("memory://");
  try {
    const rows = async (text) => (await db.query(text)).rows;
    const countTables = async () =>
      (
        await rows(
          "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'",
        )
      )[0].n;
    const expected = sql.match(/CREATE TABLE "/g).length;
    assert(sql.endsWith("COMMIT;\n"));
    assert.equal(await countTables(), 0);
    await db.exec(sql.replace(/COMMIT;\s*$/, "ROLLBACK;"));
    assert.equal(
      await countTables(),
      0,
      "rollback must restore an empty schema",
    );
    await db.exec(sql);
    assert.equal(await countTables(), expected);
    await assert.rejects(
      db.query('DELETE FROM "AssistantTurn"'),
      /append-only/,
    );
    await db.exec(`
   INSERT INTO "Cohort" ("id","label") VALUES ('a','A'),('b','B');
   INSERT INTO "Member" ("id","displayName") VALUES ('m','M'),('n','N');
   INSERT INTO "Enrollment" ("id","memberId","cohortId","status") VALUES ('1','m','a','approved');
   INSERT INTO "ProgrammeSession" ("id","cohortId","title","description","venue","startsAt","endsAt","publishedAt") VALUES
    ('old','a','','','','2020-01-01','2020-01-02','2019-12-01'),
    ('draft','a','','','','2020-01-01','2020-01-02',NULL),
    ('future','a','','','','2099-01-01','2099-01-02','2019-12-01'),
    ('other','b','','','','2020-01-01','2020-01-02','2019-12-01');
   INSERT INTO "Enrollment" ("id","memberId","cohortId","status") VALUES ('2','n','a','approved');
   INSERT INTO "ProgrammeSession" ("id","cohortId","title","description","venue","startsAt","endsAt","publishedAt") VALUES
    ('suspend','a','','','','2020-01-01','2020-01-02','2019-12-01');
   UPDATE "Enrollment" SET "status"='suspended' WHERE "id"='2';
   INSERT INTO "ProgrammeSession" ("id","cohortId","title","description","venue","startsAt","endsAt","publishedAt") VALUES
    ('withdraw','a','','','','2020-01-01','2020-01-02','2019-12-01');
   DELETE FROM "Enrollment" WHERE "id"='1';
 `);
    const rosters = await rows(
      'SELECT "sessionId", "enrollmentIds"::jsonb AS ids FROM "SessionRoster" ORDER BY "sessionId"',
    );
    assert.deepEqual(rosters, [
      { sessionId: "old", ids: ["1"] },
      { sessionId: "suspend", ids: ["1", "2"] },
      { sessionId: "withdraw", ids: ["1"] },
    ]);
    await db.exec(`
   INSERT INTO "ScoreAppeal" ("id","cohortId","enrollmentId","sessionId","reason") VALUES ('p','a','2','old','review');
   INSERT INTO "BusinessDeal" ("id","enrollmentId","topic","updatedAt") VALUES ('d','2','brief',now());
   INSERT INTO "CareMessage" ("id","enrollmentId","author","authorName","text") VALUES ('msg','2','member','M','Hello');
   INSERT INTO "CareCommitment" ("messageId","promisedBy","subject","dueAt") VALUES ('msg','agent','reply',now());
 `);
    const rejects = async (statement, code) =>
      assert.rejects(db.query(statement), (e) => e.code === code);
    await rejects(
      `INSERT INTO "ScoreAppeal" ("id","cohortId","enrollmentId","sessionId","reason") VALUES ('q','a','2','old','again')`,
      "23505",
    );
    await rejects(
      `INSERT INTO "DealBrief" ("dealId","budget") VALUES ('d',42)`,
      "23514",
    );
    await rejects(
      `UPDATE "CareCommitment" SET "completedBy"='agent' WHERE "messageId"='msg'`,
      "23514",
    );
    await rejects(
      `INSERT INTO "TeamResult" ("sessionId","results","submittedBy","reason") VALUES ('missing','[]','abc','test')`,
      "23503",
    );
    await rejects(
      `INSERT INTO "OfficeFact" VALUES ('a','case','1','not-json')`,
      "22P02",
    );
    await db.exec(`
   INSERT INTO "DealBrief" ("dealId","budget","currency") VALUES ('d',5500000000,'CNY');
   INSERT INTO "OfficeFact" VALUES ('a','case','1','{"status":"open"}');
   INSERT INTO "OfficeFile" VALUES ('test','a','1',false,'test.pdf','application/pdf',decode('25504446','hex'));
   DELETE FROM "ProgrammeSession" WHERE id='old';
 `);
    assert.equal(
      (await rows(`SELECT * FROM "SessionRoster" WHERE "sessionId"='old'`))
        .length,
      0,
    );
    const version = (await rows("SHOW server_version"))[0].server_version;
    console.log(
      `PGlite PostgreSQL ${version}: rollback to 0, fresh apply ${expected} tables, roster freeze x3, FK cascade, appeals, budget, commitment, JSONB and bytea passed.`,
    );
  } finally {
    await db.close();
  }
}
