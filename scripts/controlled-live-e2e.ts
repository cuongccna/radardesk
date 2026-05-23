#!/usr/bin/env tsx
import "dotenv/config";

import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";

import { prisma } from "../lib/prisma";

type Settings = {
  alertEmail: string | null;
  minImportance: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  defaultFrequency: string;
};

type MonitorResponse = {
  monitor: {
    id: string;
    name: string;
    url: string;
  };
};

type RunResponse = {
  snapshot: { id: string } | null;
  changeEvent: {
    id: string;
    changeType: string;
    importance: string;
    summary: string | null;
    aiReason: string | null;
    businessImpact: string | null;
    recommendedAction: string | null;
    audience: string | null;
  } | null;
  unchanged?: boolean;
};

const appUrl = process.env.RADARDESK_APP_URL ?? "http://localhost:3000";
const fixturePath = "/competitor/pricing";
let fixturePhase: "baseline" | "changed" = "baseline";

async function main() {
  console.log("[Controlled Live E2E] Starting public mutable pricing fixture...");

  const fixtureServer = await startFixtureServer();
  let tunnel: ChildProcess | null = null;
  let monitorId: string | null = null;
  let originalSettings: Settings | null = null;

  try {
    const tunnelResult = await startPublicTunnel(fixtureServer.port);
    tunnel = tunnelResult.process;
    const monitoredUrl = `${tunnelResult.publicUrl}${fixturePath}?run=${Date.now()}`;

    await waitForPublicFixture(monitoredUrl);
    console.log(`[Controlled Live E2E] Public fixture reachable at ${redactPublicUrl(monitoredUrl)}.`);

    originalSettings = await requestJson<SettingsResponse>("/api/settings").then((body) => body.settings);
    await patchSettings({ minImportance: "HIGH" });
    console.log("[Controlled Live E2E] Immediate alert threshold set to HIGH for policy verification.");

    const monitorName = `Controlled CRM price change ${new Date().toISOString()}`;
    const created = await requestJson<MonitorResponse>("/api/monitors", {
      method: "POST",
      body: JSON.stringify({
        name: monitorName,
        url: monitoredUrl,
        frequency: "MANUAL",
        isTest: true,
      }),
    });
    monitorId = created.monitor.id;

    const baseline = await requestJson<RunResponse>(`/api/monitors/${monitorId}/run`, { method: "POST" });
    assert(baseline.snapshot && !baseline.changeEvent, "Baseline run did not create only an initial snapshot.");
    console.log("[Controlled Live E2E] Baseline snapshot stored.");

    fixturePhase = "changed";
    const changed = await requestJson<RunResponse>(`/api/monitors/${monitorId}/run`, { method: "POST" });
    const event = changed.changeEvent;
    assert(event, "Changed run did not create a change event.");
    assert(event.summary, "AI summary is missing.");
    assert(event.aiReason && event.aiReason !== "AI failed, fallback used", "Real AI summary was not generated.");
    assert(event.businessImpact, "Business impact is missing.");
    assert(event.recommendedAction, "Recommended action is missing.");
    assert(event.audience, "Suggested owner is missing.");
    assert(
      event.importance === "HIGH" || event.importance === "CRITICAL",
      `Policy verification requires HIGH or CRITICAL importance; received ${event.importance}.`,
    );
    console.log(`[Controlled Live E2E] Change event stored: ${event.changeType}, importance ${event.importance}.`);

    const notifications = await prisma.notification.findMany({
      where: { changeEventId: event.id },
      orderBy: { createdAt: "asc" },
      select: { channel: true, status: true, sentAt: true, errorMessage: true },
    });
    const emailNotification = notifications.find((item) => item.channel === "EMAIL");
    const telegramNotification = notifications.find((item) => item.channel === "TELEGRAM");
    assert(emailNotification?.status === "SENT", notificationFailure("Email", emailNotification));
    assert(telegramNotification?.status === "SENT", notificationFailure("Telegram", telegramNotification));

    await requestJson<FeedbackResponse>(`/api/reports/${event.id}/feedback`, {
      method: "PATCH",
      body: JSON.stringify({
        verdict: "USEFUL",
        actionTaken: true,
        note: "Controlled live verification: evidence and immediate delivery confirmed.",
      }),
    });

    const reports = await requestJson<ReportsResponse>("/api/reports?view=qa");
    const reviewedReport = reports.changeEvents.find((report) => report.id === event.id);
    assert(
      reviewedReport,
      "Change event was not returned by the reports API.",
    );
    assert(reviewedReport.feedbackVerdict === "USEFUL", "Feedback verdict was not stored.");
    assert(reviewedReport.feedbackActionTaken, "Feedback action confirmation was not stored.");

    await requestJson<FeedbackResponse>(`/api/reports/${event.id}/feedback`, {
      method: "PATCH",
      body: JSON.stringify({ verdict: null, actionTaken: false, note: "" }),
    });
    const clearedReports = await requestJson<ReportsResponse>("/api/reports?view=qa");
    const clearedReport = clearedReports.changeEvents.find((report) => report.id === event.id);
    assert(clearedReport?.feedbackVerdict === null, "Controlled feedback was not removed from pilot metrics.");

    console.log("[Controlled Live E2E] Real email notification: SENT.");
    console.log("[Controlled Live E2E] Real Telegram notification: SENT.");
    console.log("[Controlled Live E2E] Feedback write/clear verified without polluting pilot metrics.");
    console.log(`[Controlled Live E2E] Report available at ${appUrl}/reports.`);
    console.log("[Controlled Live E2E] PASS");
    console.log(JSON.stringify({
      monitorId,
      changeEventId: event.id,
      changeType: event.changeType,
      importance: event.importance,
      summary: event.summary,
      businessImpact: event.businessImpact,
      recommendedAction: event.recommendedAction,
      audience: event.audience,
      notifications: notifications.map((notification) => ({
        channel: notification.channel,
        status: notification.status,
      })),
      feedbackVerification: {
        savedVerdict: reviewedReport.feedbackVerdict,
        savedActionTaken: reviewedReport.feedbackActionTaken,
        clearedAfterVerification: true,
      },
    }, null, 2));
  } finally {
    if (monitorId) {
      await requestJson(`/api/monitors/${monitorId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "PAUSED" }),
      }).catch((error) => console.error("[Controlled Live E2E] Could not pause test monitor:", messageFrom(error)));
    }
    if (originalSettings) {
      await patchSettings({ minImportance: originalSettings.minImportance }).catch((error) =>
        console.error("[Controlled Live E2E] Could not restore alert threshold:", messageFrom(error)),
      );
    }
    tunnel?.kill("SIGTERM");
    await closeFixtureServer(fixtureServer.server);
  }
}

type SettingsResponse = { settings: Settings };
type FeedbackResponse = {
  feedback: {
    feedbackVerdict: string | null;
    feedbackActionTaken: boolean;
  };
};
type ReportsResponse = {
  changeEvents: Array<{
    id: string;
    feedbackVerdict: string | null;
    feedbackActionTaken: boolean;
  }>;
};

async function startFixtureServer() {
  const server = createServer((request, response) => {
    if (request.url?.startsWith(fixturePath)) {
      response.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
      });
      response.end(renderFixturePage(fixturePhase));
      return;
    }

    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found.");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not resolve fixture server port.");
  }

  return { server, port: address.port };
}

async function startPublicTunnel(port: number) {
  const executable = process.env.CLOUDFLARED_BIN ?? "cloudflared";
  const tunnelProcess = spawn(
    executable,
    ["tunnel", "--url", `http://127.0.0.1:${port}`, "--no-autoupdate"],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  try {
    const publicUrl = await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Timed out waiting for Cloudflare Quick Tunnel URL.")),
        30_000,
      );
      let tunnelOutput = "";

      const readOutput = (chunk: Buffer) => {
        tunnelOutput += chunk.toString();
        const match = tunnelOutput.match(/https:\/\/[-a-z0-9]+\.trycloudflare\.com/i);
        if (match) {
          clearTimeout(timeout);
          resolve(match[0]);
        }
      };

      tunnelProcess.stdout.on("data", readOutput);
      tunnelProcess.stderr.on("data", readOutput);
      tunnelProcess.once("error", (error) => {
        clearTimeout(timeout);
        reject(new Error(`Could not start cloudflared. Install it or set CLOUDFLARED_BIN. ${error.message}`));
      });
      tunnelProcess.once("exit", (code) => {
        clearTimeout(timeout);
        reject(new Error(`cloudflared exited before opening a tunnel (code ${code ?? "unknown"}).`));
      });
    });

    return { process: tunnelProcess, publicUrl };
  } catch (error) {
    tunnelProcess.kill("SIGTERM");
    throw error;
  }
}

async function waitForPublicFixture(url: string) {
  let lastError = "Fixture not reachable.";
  for (let attempt = 0; attempt < 24; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (response.ok && (await response.text()).includes("Acme CRM Vietnam")) {
        return;
      }
      lastError = `Fixture returned status ${response.status}.`;
    } catch (error) {
      lastError = messageFrom(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  }

  throw new Error(`Public fixture did not become reachable. ${lastError}`);
}

async function requestJson<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${appUrl}${path}`, {
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;

  if (!response.ok) {
    throw new Error(body?.error ?? `Request failed with status ${response.status}.`);
  }

  return body as T;
}

function patchSettings(input: { minImportance: Settings["minImportance"] }) {
  return requestJson<SettingsResponse>("/api/settings", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

function renderFixturePage(phase: "baseline" | "changed") {
  const isChanged = phase === "changed";
  const price = isChanged ? "299,000 VND/user/month" : "499,000 VND/user/month";
  const planDetails = isChanged
    ? `
      <li>AI sales assistant included in every Growth plan</li>
      <li>Unlimited customer pipelines</li>
      <li>Annual promotion: 30% discount through June 30, 2026</li>
      <li>Migration onboarding included at no charge</li>
    `
    : `
      <li>Standard pipeline management</li>
      <li>Up to 10 sales users</li>
      <li>Email support only</li>
    `;
  const announcement = isChanged
    ? "New market offer: price reduction and AI capability launch for Vietnam SMB customers."
    : "Standard public pricing for Vietnam SMB customers.";

  return `<!doctype html>
<html lang="en">
  <head><title>Acme CRM Vietnam Pricing</title></head>
  <body>
    <main>
      <h1>Acme CRM Vietnam</h1>
      <h2>Growth Plan Pricing</h2>
      <p data-testid="price">${price}</p>
      <p>${announcement}</p>
      <ul>${planDetails}</ul>
      <p>Contact sales: sales@acme-crm.example</p>
    </main>
  </body>
</html>`;
}

function notificationFailure(channel: string, notification?: { status: string; errorMessage: string | null }) {
  if (!notification) {
    return `${channel} notification record was not created.`;
  }

  return `${channel} notification was ${notification.status}: ${notification.errorMessage ?? "no error detail"}`;
}

function redactPublicUrl(url: string) {
  const parsed = new URL(url);
  return `${parsed.origin}${parsed.pathname}`;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function closeFixtureServer(server: Server) {
  return new Promise<void>((resolve) => server.close(() => resolve()));
}

main().catch((error) => {
  console.error("[Controlled Live E2E] FAIL:", messageFrom(error));
  process.exitCode = 1;
});
