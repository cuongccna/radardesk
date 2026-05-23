#!/usr/bin/env tsx
/**
 * scripts/run-due-monitors.ts
 *
 * CLI script to trigger the scheduled monitor scan.
 * Run with:
 *   npm run cron
 *   # or directly:
 *   tsx scripts/run-due-monitors.ts
 *
 * Requires DATABASE_URL in the environment (.env is loaded automatically).
 */
import "dotenv/config";

import { runDueMonitors } from "../lib/scheduler/runDueMonitors";

async function main() {
  console.log("[Cron Script] Starting due-monitor run...");

  const result = await runDueMonitors();

  console.log("[Cron Script] Results:");
  console.log(`  Total active monitors : ${result.total}`);
  console.log(`  Ran                   : ${result.ran}`);
  console.log(`  Succeeded             : ${result.succeeded}`);
  console.log(`  Failed                : ${result.failed}`);
  console.log(`  Skipped (not due)     : ${result.skipped}`);

  if (result.failed > 0) {
    const failures = result.outcomes.filter((o) => o.status === "FAILED");
    console.error("[Cron Script] Failed monitors:");
    for (const f of failures) {
      console.error(`  - ${f.monitorId}: ${f.errorMessage}`);
    }
    process.exit(1);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("[Cron Script] Unexpected error:", err);
  process.exit(1);
});
