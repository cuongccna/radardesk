import { NextResponse } from "next/server";

import { listApprovedOfficialSources } from "@/lib/discovery/approvedSources";
import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { normalizePublicHttpUrl } from "@/lib/discovery/validation";
import { createMonitorForUser } from "@/lib/monitorCreation";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type DiscoveryCreateMonitorsRouteContext = {
  params: Promise<{ id: string }>;
};

type CreatedMonitorResult = {
  suggestionId: string;
  monitorId: string;
  url: string;
};

type SkippedMonitorResult = {
  suggestionId: string;
  url: string;
  reason: string;
  existingMonitorId?: string;
};

export async function POST(request: Request, context: DiscoveryCreateMonitorsRouteContext) {
  const { id } = await context.params;
  const payload = await request.json().catch(() => null);
  const resultIds = normalizeResultIds(payload);

  if (resultIds.length === 0) {
    return NextResponse.json({ error: "Select at least one discovery result." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const [approvedSources, runningPilotSource] = await Promise.all([
    listApprovedOfficialSources(user.id),
    prisma.monitor.findFirst({
      where: { userId: user.id, isPilot: true },
      select: { id: true },
    }),
  ]);
  const session = await prisma.discoverySession.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!session) {
    return NextResponse.json({ error: "Discovery session not found." }, { status: 404 });
  }

  const suggestions = await prisma.discoverySuggestion.findMany({
    where: {
      sessionId: session.id,
      id: { in: resultIds },
    },
    orderBy: { sourceRank: "asc" },
  });

  if (suggestions.length !== resultIds.length) {
    return NextResponse.json(
      { error: "One or more selected discovery results were not found." },
      { status: 400 },
    );
  }

  const created: CreatedMonitorResult[] = [];
  const createdMonitors = [];
  const skipped: SkippedMonitorResult[] = [];

  for (const suggestion of suggestions) {
    const publicUrl = normalizePublicHttpUrl(suggestion.url);
    if (!publicUrl) {
      await prisma.discoverySuggestion.update({
        where: { id: suggestion.id },
        data: { selected: true, rejected: true, monitorId: null },
      });
      skipped.push({
        suggestionId: suggestion.id,
        url: suggestion.url,
        reason: "Discovery result URL must be a public http or https URL.",
      });
      continue;
    }

    const verification = verifyOfficialDiscoverySource(publicUrl, approvedSources);
    if (verification.verificationStatus !== "OFFICIAL_VERIFIED") {
      await prisma.discoverySuggestion.update({
        where: { id: suggestion.id },
        data: { selected: true, rejected: true, monitorId: null, ...verification },
      });
      skipped.push({
        suggestionId: suggestion.id,
        url: suggestion.url,
        reason: "Only verified official vendor sources can be monitored during the pilot.",
      });
      continue;
    }

    const result = await createMonitorForUser({
      userId: user.id,
      name: suggestion.title,
      url: publicUrl,
      frequency: "DAILY",
      validateReachable: true,
      status: runningPilotSource ? "PAUSED" : "ACTIVE",
      pauseReason: runningPilotSource ? "PILOT_ISOLATION" : null,
    });

    if (!("error" in result) && result.monitor) {
      await prisma.discoverySuggestion.update({
        where: { id: suggestion.id },
        data: { selected: true, rejected: false, monitorId: result.monitor.id, ...verification },
      });
      created.push({
        suggestionId: suggestion.id,
        monitorId: result.monitor.id,
        url: publicUrl,
      });
      createdMonitors.push(result.monitor);
    } else {
      const errorReason = "error" in result
        ? result.error ?? "Could not create monitor."
        : "Could not create monitor.";
      const existingMonitorId = "existingMonitorId" in result ? result.existingMonitorId : undefined;
      const status = "status" in result ? result.status : 500;

      await prisma.discoverySuggestion.update({
        where: { id: suggestion.id },
        data: {
          selected: true,
          rejected: status !== 409,
          monitorId: existingMonitorId ?? null,
          ...verification,
        },
      });
      skipped.push({
        suggestionId: suggestion.id,
        url: suggestion.url,
        reason: errorReason,
        existingMonitorId,
      });
    }
  }

  return NextResponse.json({ created, createdMonitors, skipped, pausedForRunningPilot: Boolean(runningPilotSource) });
}

function normalizeResultIds(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const resultIds = (payload as { resultIds?: unknown }).resultIds;
  if (!Array.isArray(resultIds)) {
    return [];
  }

  return Array.from(new Set(resultIds.filter((value): value is string => typeof value === "string")));
}
