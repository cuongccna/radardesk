import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";
import { isDue } from "@/lib/scheduler/isDue";
import { runMonitor } from "@/lib/scheduler/runMonitor";

export type MonitorRunOutcome = {
  monitorId: string;
  monitorRunId: string;
  status: "SUCCESS" | "FAILED" | "SKIPPED";
  errorMessage?: string;
};

export type RunDueMonitorsResult = {
  total: number;
  ran: number;
  succeeded: number;
  failed: number;
  skipped: number;
  outcomes: MonitorRunOutcome[];
};

type RunDueMonitorsOptions = {
  cronInvocationId?: string;
  forcePilotVerification?: boolean;
};

/**
 * Finds all ACTIVE monitors for the demo user that are due for a run based on
 * their frequency, then runs them with a concurrency limit.
 *
 * Each run is logged as a MonitorRun record (status: SUCCESS | FAILED).
 * MANUAL monitors and monitors not yet due are SKIPPED.
 *
 * Concurrency is controlled by CRON_CONCURRENCY env (default: 3).
 */
export async function runDueMonitors(options: RunDueMonitorsOptions = {}): Promise<RunDueMonitorsResult> {
  const concurrency = Math.max(1, Number(process.env.CRON_CONCURRENCY ?? "3"));

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true, email: true, alertEmail: true, minImportance: true },
  });

  if (!user) {
    console.error("[Cron] Demo user not found — aborting.");
    return { total: 0, ran: 0, succeeded: 0, failed: 0, skipped: 0, outcomes: [] };
  }

  const monitors = await prisma.monitor.findMany({
    where: { userId: user.id, status: "ACTIVE" },
    select: {
      id: true,
      name: true,
      url: true,
      frequency: true,
      lastRunAt: true,
      isPilot: true,
      externalProvider: true,
      externalWatchId: true,
    },
  });

  const dueMonitors = options.forcePilotVerification
    ? monitors.filter((monitor) => monitor.isPilot)
    : monitors.filter(isDue);
  const dueMonitorIds = new Set(dueMonitors.map((monitor) => monitor.id));
  const skippedMonitors = monitors.filter((monitor) => !dueMonitorIds.has(monitor.id));

  console.log(
    `[Cron] ${monitors.length} active monitors — ${dueMonitors.length} due, ${skippedMonitors.length} skipped.`,
  );

  const skippedOutcomes: MonitorRunOutcome[] = skippedMonitors.map((m) => ({
    monitorId: m.id,
    monitorRunId: "",
    status: "SKIPPED",
  }));

  const outcomes: MonitorRunOutcome[] = [];

  // Process due monitors in batches of `concurrency`
  for (let i = 0; i < dueMonitors.length; i += concurrency) {
    const batch = dueMonitors.slice(i, i + concurrency);

    const batchResults = await Promise.allSettled(
      batch.map(async (monitor) => {
        const startedAt = new Date();

        // Create a PENDING run log entry
        const monitorRun = await prisma.monitorRun.create({
          data: {
            monitorId: monitor.id,
            cronInvocationId: options.cronInvocationId,
            status: "PENDING",
            startedAt,
          },
        });

        console.log(`[Cron] Running monitor "${monitor.name}" (${monitor.id})`);

        const result = await runMonitor(
          {
            id: monitor.id,
            name: monitor.name,
            url: monitor.url,
            externalProvider: monitor.externalProvider,
            externalWatchId: monitor.externalWatchId,
          },
          { id: user.id, email: user.email, alertEmail: user.alertEmail, minImportance: user.minImportance },
        );

        const finishedAt = new Date();

        if (result.errorMessage) {
          await prisma.monitorRun.update({
            where: { id: monitorRun.id },
            data: { status: "FAILED", finishedAt, errorMessage: result.errorMessage },
          });
          console.error(`[Cron] Monitor "${monitor.name}" FAILED: ${result.errorMessage}`);
          return { monitorId: monitor.id, monitorRunId: monitorRun.id, status: "FAILED" as const, errorMessage: result.errorMessage };
        }

        await prisma.monitorRun.update({
          where: { id: monitorRun.id },
          data: { status: "SUCCESS", finishedAt },
        });
        console.log(`[Cron] Monitor "${monitor.name}" SUCCESS`);
        return { monitorId: monitor.id, monitorRunId: monitorRun.id, status: "SUCCESS" as const };
      }),
    );

    for (const settled of batchResults) {
      if (settled.status === "fulfilled") {
        outcomes.push(settled.value);
      } else {
        // Unexpected rejection (should not happen since runMonitor catches internally)
        console.error("[Cron] Unexpected error in batch:", settled.reason);
        outcomes.push({
          monitorId: "unknown",
          monitorRunId: "",
          status: "FAILED",
          errorMessage: String(settled.reason),
        });
      }
    }
  }

  const allOutcomes = [...outcomes, ...skippedOutcomes];
  const succeeded = outcomes.filter((o) => o.status === "SUCCESS").length;
  const failed = outcomes.filter((o) => o.status === "FAILED").length;

  console.log(`[Cron] Done — ${succeeded} succeeded, ${failed} failed, ${skippedMonitors.length} skipped.`);

  return {
    total: monitors.length,
    ran: dueMonitors.length,
    succeeded,
    failed,
    skipped: skippedMonitors.length,
    outcomes: allOutcomes,
  };
}
