import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { runDueMonitors } from "@/lib/scheduler/runDueMonitors";

/**
 * POST /api/cron/run-due-monitors
 *
 * Triggers the scheduled monitor scan.  Protected by CRON_SECRET to prevent
 * unauthorised invocations.
 *
 * Required header:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Designed to be called by:
 * - Vercel Cron Jobs
 * - GitHub Actions schedule
 * - Any external cron service
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 403 });
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  if (token !== cronSecret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 403 });
  }

  const verificationRequested = new URL(request.url).searchParams.get("verification") === "pilot";
  if (verificationRequested && process.env.CRON_ALLOW_PILOT_VERIFICATION !== "true") {
    return NextResponse.json({ error: "Pilot verification scan is not enabled." }, { status: 403 });
  }

  const triggerSource =
    request.headers.get("x-radardesk-trigger") === "supercronic" ? "SUPERCRONIC" : "API";
  const invocation = await prisma.cronInvocation.create({
    data: {
      triggerSource,
      isVerification: verificationRequested,
    },
    select: { id: true },
  });

  console.log("[Cron] /api/cron/run-due-monitors triggered");

  try {
    const result = await runDueMonitors({
      cronInvocationId: invocation.id,
      forcePilotVerification: verificationRequested,
    });
    const status = result.failed > 0 ? "FAILED" : "SUCCESS";
    const audit = await prisma.cronInvocation.update({
      where: { id: invocation.id },
      data: {
        status,
        total: result.total,
        ran: result.ran,
        succeeded: result.succeeded,
        failed: result.failed,
        skipped: result.skipped,
        finishedAt: new Date(),
      },
    });

    return NextResponse.json({ ...result, audit });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unexpected cron error.";
    await prisma.cronInvocation.update({
      where: { id: invocation.id },
      data: { status: "FAILED", errorMessage, finishedAt: new Date() },
    });
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
