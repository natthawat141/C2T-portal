import { readFileSync } from "node:fs";
import { migrationCatalog } from "./portal-history.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/postgres/client.js";

export function portalDb() {
  return !!process.env.C2T_POSTGRES_URL;
}

export class PostgresDatabase extends PrismaClient {
  constructor() {
    const uri = URL.parse(process.env.C2T_POSTGRES_URL ?? "");
    if (!uri) throw Error("Invalid C2T PostgreSQL configuration");
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(uri.hostname);
    if (!local && process.env.C2T_OTP_DELIVERY === "local")
      throw Error("Development OTP requires a loopback database");
    if (
      !["postgresql:", "postgres:"].includes(uri.protocol) ||
      uri.search ||
      uri.hash ||
      !uri.username ||
      (!local && !uri.password)
    )
      throw Error("Invalid C2T PostgreSQL configuration");
    super({
      adapter: new PrismaPg(
        {
          connectionString: uri.href,
          connectionTimeoutMillis: 8000,
          max: 6,
          options: "-c search_path=c2t,pg_catalog -c timezone=UTC",
          ssl: local
            ? false
            : {
                rejectUnauthorized: true,
                ...(process.env.C2T_PG_CA
                  ? { ca: readFileSync(process.env.C2T_PG_CA, "utf8") }
                  : {}),
              },
        },
        { schema: "c2t" },
      ),
      transactionOptions: { timeout: 30000, maxWait: 8000 },
    });
  }
  async onModuleInit() {
    await this.$connect();
    const { currentHistory } = migrationCatalog(
      new URL("../../../prisma/postgres/migrations/", import.meta.url),
    );
    await this.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const history = await tx.$queryRaw<{ name: string; digest: string }[]>`
        SELECT name,digest FROM c2t.schema_history ORDER BY name`;
      if (!currentHistory(history))
        throw Error("C2T migration history mismatch");
      if (process.env.C2T_AUTH_INVITE_SIGNUP === "1") {
        const [grant] = await tx.$queryRaw<{ ready: boolean }[]>`
          SELECT bool_and(has_column_privilege('c2t."MemberIdentity"', col,'INSERT')) AS ready
          FROM (VALUES ('issuer'),('subject'),('memberId'),('login')) fields(col)`;
        if (!grant?.ready) throw Error("Missing member invitation grants");
      }
      const [meta] = await tx.$queryRaw<{ ready: boolean }[]>`
        SELECT current_schema()='c2t'
          AND to_regclass('c2t."DealOutcome"') IS NOT NULL
          AND to_regclass('c2t."IdentityTrust"') IS NOT NULL
          AND has_table_privilege('c2t."MemberIdentity"','SELECT')
          AND has_table_privilege('c2t."StaffIdentity"','SELECT')
          AND has_table_privilege('c2t."StaffIdentity"','INSERT')
          AND has_column_privilege('c2t."StaffIdentity"', 'enrollUntil','UPDATE')
          AND NOT EXISTS (
            SELECT FROM (VALUES ('c2t."AdminSession"'),('c2t."LoginSession"')) AS sessions(rel)
            CROSS JOIN (VALUES ('authIssuer'),('authSubject'),('assurance')) AS cols(field)
            CROSS JOIN (VALUES ('SELECT'),('INSERT')) AS operations(needed)
            WHERE has_column_privilege(rel,field,needed) IS NOT TRUE
          )
          AND has_table_privilege('c2t."AssistantTurn"','SELECT')
          AND has_table_privilege('c2t."AssistantTurn"','INSERT')
          AND has_sequence_privilege(pg_get_serial_sequence('c2t."AssistantTurn"', 'seq'), 'USAGE') AS ready`;
      if (!meta?.ready)
        throw Error(
          "C2T schema, identity or assistant history permissions not ready",
        );
    });
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
