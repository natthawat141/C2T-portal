import { portalDb, PostgresDatabase } from "./postgres.js";
import {
  Injectable,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client.js";
import { databaseUrl } from "./config.js";

@Injectable()
export class Database
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({ adapter: new PrismaBetterSqlite3({ url: databaseUrl() }) });
  }
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Module({
  providers: [
    {
      provide: Database,
      useFactory: () => (portalDb() ? new PostgresDatabase() : new Database()),
    },
  ],
  exports: [Database],
})
export class DatabaseModule {}
