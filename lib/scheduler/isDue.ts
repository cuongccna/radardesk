const FREQUENCY_INTERVAL_MS: Record<string, number> = {
  EVERY_6_HOURS: 6 * 60 * 60 * 1000,
  DAILY: 24 * 60 * 60 * 1000,
  WEEKLY: 7 * 24 * 60 * 60 * 1000,
};

/**
 * Returns true if the monitor is due for an automatic run based on its
 * frequency and the time of its last run.
 *
 * Rules:
 * - MANUAL monitors are never auto-run.
 * - Unknown/unsupported frequency values are never auto-run.
 * - A monitor that has never run (lastRunAt === null) is always due.
 * - Otherwise, due when enough time has elapsed since lastRunAt.
 */
export function isDue(monitor: { frequency: string; lastRunAt: Date | null }): boolean {
  if (monitor.frequency === "MANUAL") return false;

  // Unknown frequency — don't auto-run
  const intervalMs = FREQUENCY_INTERVAL_MS[monitor.frequency];
  if (!intervalMs) return false;

  // Never run → always due
  if (!monitor.lastRunAt) return true;

  return Date.now() - monitor.lastRunAt.getTime() >= intervalMs;
}
