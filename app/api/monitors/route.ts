import { NextResponse } from "next/server";

import { listApprovedOfficialSources } from "@/lib/discovery/approvedSources";
import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { createMonitorForUser } from "@/lib/monitorCreation";
import { DEMO_USER_EMAIL, monitorSelect, normalizeCreateMonitorInput } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

export async function GET(request?: Request) {
  const showQa = request ? new URL(request.url).searchParams.get("view") === "qa" : false;
  const user = await prisma.user.findUnique({
    where: {
      email: DEMO_USER_EMAIL,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const [monitors, approvedSources] = await Promise.all([prisma.monitor.findMany({
    where: showQa
      ? {
          userId: user.id,
          isTest: true,
        }
      : {
          userId: user.id,
          isTest: false,
          OR: [
            { isPilot: true },
            { discoverySuggestions: { some: { verificationStatus: "OFFICIAL_VERIFIED" } } },
          ],
        },
    orderBy: {
      createdAt: "desc",
    },
    select: monitorSelect,
  }), listApprovedOfficialSources(user.id)]);

  const visibleMonitors = showQa
    ? monitors
    : monitors.filter(
        (monitor) => verifyOfficialDiscoverySource(monitor.url, approvedSources).verificationStatus === "OFFICIAL_VERIFIED",
      );

  return NextResponse.json({ monitors: visibleMonitors, view: showQa ? "qa" : "campaign" });
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const normalized = normalizeCreateMonitorInput(payload);
  if ("error" in normalized) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  const input = payload as { isTest?: unknown };
  if (input.isTest !== true || !isControlledQaEnabled()) {
    return NextResponse.json(
      { error: "Create official monitors from a verified discovery or manual URL selection." },
      { status: 403 },
    );
  }

  const user = await prisma.user.findUnique({
    where: {
      email: DEMO_USER_EMAIL,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const result = await createMonitorForUser({
    userId: user.id,
    name: normalized.data.name,
    url: normalized.data.url,
    frequency: normalized.data.frequency,
    isTest: true,
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ monitor: result.monitor }, { status: 201 });
}

function isControlledQaEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_CONTROLLED_QA === "true";
}
