import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/postgres/client.js";

export function portalDb() {
  return !!process.env.C2T_POSTGRES_URL;
}

export class PostgresDatabase extends PrismaClient {
  constructor() {
    const uri = new URL(process.env.C2T_POSTGRES_URL!);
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
    const [meta] = await this.$queryRaw<
      { ready: boolean }[]
    >`SELECT current_schema()='c2t' AND to_regclass('c2t."DealOutcome"') IS NOT NULL AS ready`;
    if (!meta?.ready) throw Error("C2T schema not initialized");
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
