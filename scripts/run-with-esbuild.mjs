#!/usr/bin/env node

import { chmodSync, copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const esbuildPackages = resolve("node_modules/@esbuild");
const platformPackage = readdirSync(esbuildPackages).find((entry) => entry.includes("linux"));
if (!platformPackage) {
  console.error("No Linux esbuild platform binary was found in node_modules/@esbuild.");
  process.exit(1);
}

const sourceBinary = join(esbuildPackages, platformPackage, "bin", "esbuild");
const executableBinary = join(tmpdir(), "radardesk-esbuild", "esbuild");
mkdirSync(dirname(executableBinary), { recursive: true });
copyFileSync(sourceBinary, executableBinary);
chmodSync(executableBinary, 0o755);

const [modulePath, ...args] = process.argv.slice(2);
if (!modulePath) {
  console.error("Usage: node scripts/run-with-esbuild.mjs <node-module-script> [...args]");
  process.exit(1);
}

const result = spawnSync(process.execPath, [resolve(modulePath), ...args], {
  env: {
    ...process.env,
    ESBUILD_BINARY_PATH: executableBinary,
  },
  stdio: "inherit",
});

process.exit(result.status ?? 1);
