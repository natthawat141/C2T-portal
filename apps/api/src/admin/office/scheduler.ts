import {
  Injectable,
  Optional,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { PortalLogin } from "./portal-login.js";
import { Database } from "../../database/database.module.js";
import type { Tx } from "../policy.js";
import { Facts, lockOfficeWrites } from "./facts.js";
import { clearExpiredAssignments } from "./governance.js";
import { launchPolls } from "./polls.js";
import { reconcileRequests } from "./follow-ups.js";
import { deliverDue } from "./notifications.js";

async function scheduled(tx: Tx, cohort: string) {
  const f = await Facts.load(tx, cohort);
  const expired = await clearExpiredAssignments(tx, f, cohort);
  const launches = await launchPolls(tx, f);
  const changes = await reconcileRequests({ tx, f, cohort });
  if ((await deliverDue(tx, f)) || expired || launches || changes)
    await f.save(tx);
}

// Each cohort commits separately. A failed transaction must not stop later cohorts.
export async function runCohortJobs(
  cohorts: { id: string }[],
  run: (cohort: string) => Promise<void>,
  failed: (cohort: string) => void,
) {
  for (const { id } of cohorts) {
    try {
      await run(id);
    } catch {
      failed(id);
    }
  }
}

@Injectable()
export class OfficeScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OfficeScheduler.name);
  private timer?: ReturnType<typeof setInterval>;
  private current?: Promise<void>;

  constructor(
    private readonly db: Database,
    @Optional() private readonly login?: PortalLogin,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 30000);
    this.timer.unref();
  }

  tick() {
    return (this.current ??= this.runCycle().finally(() => {
      this.current = undefined;
    }));
  }

  private async runCycle() {
    try {
      const cohorts = await this.db.cohort.findMany({
        select: { id: true },
        orderBy: { id: "asc" },
      });
      await runCohortJobs(
        cohorts,
        (cohort) =>
          this.db.$transaction(async (tx) => {
            await lockOfficeWrites(tx);
            await scheduled(tx, cohort);
          }),
        (cohort) => this.logger.warn({ event: "cohort.job_deferred", cohort }),
      );
    } catch {
      this.logger.warn({ event: "cohort.list_unavailable" });
    }
    await this.login
      ?.sweep()
      .catch(() => this.logger.warn({ event: "login.cleanup_deferred" }));
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.current;
  }
}
