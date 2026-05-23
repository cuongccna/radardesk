import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";

import dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env"), quiet: true });

const verification = process.argv.includes("--verification");
const binary = process.env.SUPERCRONIC_BIN ?? "/tmp/radardesk-supercronic-v0.2.45";
const crontab = path.join(
  process.cwd(),
  verification ? "ops/pilot.verify.supercronic.crontab" : "ops/pilot.supercronic.crontab",
);
const cronSecret = process.env.CRON_SECRET;
const appUrl = (
  process.env.RADARDESK_CRON_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");

if (!cronSecret) {
  throw new Error("CRON_SECRET is required before starting the pilot scheduler.");
}

await access(binary).catch(() => {
  throw new Error(`Supercronic binary not found at ${binary}. Run npm run pilot:scheduler:install first.`);
});

console.log(`[Pilot Scheduler] Starting ${verification ? "verification" : "regular"} schedule for ${appUrl}.`);

const scheduler = spawn(binary, [crontab], {
  stdio: "inherit",
  env: {
    HOME: process.env.HOME ?? "",
    PATH: process.env.PATH ?? "",
    CRON_SECRET: cronSecret,
    RADARDESK_CRON_URL: appUrl,
  },
});

scheduler.on("exit", (code, signal) => {
  if (signal) {
    console.log(`[Pilot Scheduler] Stopped by ${signal}.`);
    process.exit(0);
  }
  process.exit(code ?? 1);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => scheduler.kill(signal));
}
