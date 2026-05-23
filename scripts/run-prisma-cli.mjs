#!/usr/bin/env node

import { chmodSync, copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const enginesDirectory = resolve("node_modules/@prisma/engines");
const schemaEngineName = readdirSync(enginesDirectory).find(
  (entry) => entry.startsWith("schema-engine-") && !entry.endsWith(".sha256"),
);

if (!schemaEngineName) {
  console.error("Prisma schema engine was not found in node_modules/@prisma/engines.");
  process.exit(1);
}

const sourceEngine = join(enginesDirectory, schemaEngineName);
const executableEngine = join(tmpdir(), "radardesk-prisma", schemaEngineName);
mkdirSync(dirname(executableEngine), { recursive: true });
copyFileSync(sourceEngine, executableEngine);
chmodSync(executableEngine, 0o755);

const prismaCli = resolve("node_modules/prisma/build/index.js");
const result = spawnSync(process.execPath, [prismaCli, ...process.argv.slice(2)], {
  env: {
    ...process.env,
    PRISMA_SCHEMA_ENGINE_BINARY: executableEngine,
  },
  stdio: "inherit",
});

process.exit(result.status ?? 1);
