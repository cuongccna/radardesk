import { NextResponse } from "next/server";

import { listApprovedOfficialSources } from "@/lib/discovery/approvedSources";
import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { DEMO_USER_EMAIL, monitorSelect } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

const pilotDays = 14;
const minimumSources = 3;
const maximumSources = 5;
const millisecondsPerDay = 24 * 60 * 60 * 1000;

export async function GET() {
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: {
      alertEmail: true,
      minImportance: true,
      defaultFrequency: true,
      monitors: {
        where: { isPilot: true, isTest: false },
        orderBy: { pilotStartedAt: "asc" },
        select: monitorSelect,
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const monitorIds = user.monitors.map((monitor) => monitor.id);
  const events = monitorIds.length === 0
    ? []
    : await prisma.changeEvent.findMany({
        where: { monitorId: { in: monitorIds } },
        select: { feedbackVerdict: true, feedbackActionTaken: true },
      });
  const cronInvocations = monitorIds.length === 0
    ? []
    : await prisma.cronInvocation.findMany({
        orderBy: { startedAt: "desc" },
        take: 12,
        select: {
          id: true,
          triggerSource: true,
          isVerification: true,
          status: true,
          total: true,
          ran: true,
          succeeded: true,
          failed: true,
          skipped: true,
          errorMessage: true,
          startedAt: true,
          finishedAt: true,
          monitorRuns: {
            where: { monitorId: { in: monitorIds } },
            orderBy: { startedAt: "asc" },
            select: {
              id: true,
              status: true,
              startedAt: true,
              finishedAt: true,
              errorMessage: true,
              monitor: {
                select: {
                  pilotVendorName: true,
                },
              },
            },
          },
        },
      });
  const deliveryAttempts = monitorIds.length === 0
    ? []
    : await prisma.notification.findMany({
        where: { changeEvent: { monitorId: { in: monitorIds } } },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          errorMessage: true,
          createdAt: true,
          changeEvent: {
            select: {
              importance: true,
              monitor: {
                select: { pilotVendorName: true },
              },
            },
          },
        },
      });
  const reviewed = events.filter((event) => event.feedbackVerdict !== null);
  const useful = reviewed.filter((event) => event.feedbackVerdict === "USEFUL").length;

  return NextResponse.json({
    pilot: {
      status: user.monitors.length >= minimumSources ? "RUNNING" : "NOT_STARTED",
      durationDays: pilotDays,
      startedAt: user.monitors[0]?.pilotStartedAt ?? null,
      targetEndAt: user.monitors[0]?.pilotTargetEndAt ?? null,
      currentDay: getCurrentPilotDay(user.monitors[0]?.pilotStartedAt ?? null),
      alertPolicy: user.minImportance,
      defaultFrequency: user.defaultFrequency,
      alertEmail: user.alertEmail,
      sources: user.monitors,
      sourceApprovalIncident: user.monitors.some((monitor) => monitor.pauseReason === "SOURCE_REVOKED"),
      operation: {
        triggerSchedule: "Every 15 minutes; DAILY sources are scanned only when due.",
        nextScanDueAt: getNextScanDueAt(user.monitors),
        cronInvocations,
        deliveryAttempts,
      },
      metrics: {
        detectedChanges: events.length,
        reviewed: reviewed.length,
        useful,
        usefulRate: reviewed.length === 0 ? null : Math.round((useful / reviewed.length) * 100),
        actionsConfirmed: reviewed.filter((event) => event.feedbackActionTaken).length,
      },
    },
  });
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const input = payload as { monitorIds?: unknown; confirmOfficialSources?: unknown };
  const monitorIds = Array.isArray(input.monitorIds)
    ? Array.from(new Set(input.monitorIds.filter((id): id is string => typeof id === "string")))
    : [];

  if (input.confirmOfficialSources !== true) {
    return NextResponse.json(
      { error: "Confirm the official source list before starting the pilot." },
      { status: 400 },
    );
  }

  if (monitorIds.length < minimumSources || monitorIds.length > maximumSources) {
    return NextResponse.json(
      { error: `Select ${minimumSources} to ${maximumSources} official competitor sources for the pilot.` },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const [monitors, approvedSources] = await Promise.all([
    prisma.monitor.findMany({
      where: { id: { in: monitorIds }, userId: user.id, isTest: false },
      select: { id: true, url: true },
    }),
    listApprovedOfficialSources(user.id),
  ]);

  if (monitors.length !== monitorIds.length) {
    return NextResponse.json(
      { error: "Each pilot source must be an existing non-test monitor owned by this pilot." },
      { status: 400 },
    );
  }

  const verified = monitors.map((monitor) => ({
    monitor,
    verification: verifyOfficialDiscoverySource(monitor.url, approvedSources),
  }));
  const unverified = verified.find(({ verification }) => verification.verificationStatus !== "OFFICIAL_VERIFIED");
  if (unverified) {
    return NextResponse.json(
      { error: `Pilot source is not verified official: ${unverified.monitor.url}` },
      { status: 400 },
    );
  }

  const vendorNames = new Set(verified.map(({ verification }) => verification.vendorName));
  if (vendorNames.size !== monitorIds.length) {
    return NextResponse.json(
      { error: "Select one official source per competitor for the initial pilot." },
      { status: 400 },
    );
  }

  const startedAt = new Date();
  const targetEndAt = new Date(startedAt.getTime() + pilotDays * millisecondsPerDay);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { minImportance: "HIGH", defaultFrequency: "DAILY" },
    }),
    prisma.monitor.updateMany({
      where: { userId: user.id, isPilot: true, id: { notIn: monitorIds } },
      data: {
        isPilot: false,
        pilotVendorName: null,
        pilotEvidenceUrl: null,
        pilotApprovedAt: null,
        pilotStartedAt: null,
        pilotTargetEndAt: null,
      },
    }),
    prisma.monitor.updateMany({
      where: { userId: user.id, id: { notIn: monitorIds }, status: "ACTIVE" },
      data: { status: "PAUSED", pauseReason: "PILOT_ISOLATION" },
    }),
    ...verified.map(({ monitor, verification }) =>
      prisma.monitor.update({
        where: { id: monitor.id },
        data: {
          isPilot: true,
          pilotVendorName: verification.vendorName,
          pilotEvidenceUrl: verification.verificationEvidenceUrl,
          pilotApprovedAt: startedAt,
          pilotStartedAt: startedAt,
          pilotTargetEndAt: targetEndAt,
          frequency: "DAILY",
          status: "ACTIVE",
          pauseReason: null,
        },
      }),
    ),
  ]);

  return GET();
}

function getCurrentPilotDay(startedAt: Date | null) {
  if (!startedAt) return 0;
  const elapsedDays = Math.floor((Date.now() - startedAt.getTime()) / millisecondsPerDay) + 1;
  return Math.min(Math.max(elapsedDays, 1), pilotDays);
}

function getNextScanDueAt(monitors: Array<{ lastRunAt: Date | null; frequency: string }>) {
  const nextDueTimes = monitors
    .filter((monitor) => monitor.frequency === "DAILY")
    .map((monitor) => monitor.lastRunAt ? monitor.lastRunAt.getTime() + millisecondsPerDay : Date.now());

  return nextDueTimes.length === 0 ? null : new Date(Math.min(...nextDueTimes));
}
