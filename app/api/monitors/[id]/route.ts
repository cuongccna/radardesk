import { NextResponse } from "next/server";

import { deleteExternalWatchForMonitor } from "@/lib/changedetection/sync";
import { listApprovedOfficialSources } from "@/lib/discovery/approvedSources";
import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import {
  DEMO_USER_EMAIL,
  isUniqueConstraintError,
  monitorSelect,
  normalizeUpdateMonitorInput,
  snapshotSelect,
} from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type MonitorRouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function GET(_request: Request, context: MonitorRouteContext) {
  const { id } = await context.params;
  const user = await getDemoUser();

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const monitor = await prisma.monitor.findFirst({
    where: {
      id,
      userId: user.id,
    },
    select: {
      ...monitorSelect,
      snapshots: {
        orderBy: {
          createdAt: "desc",
        },
        take: 1,
        select: snapshotSelect,
      },
    },
  });

  if (!monitor) {
    return NextResponse.json({ error: "Monitor not found." }, { status: 404 });
  }

  const [latestSnapshot] = monitor.snapshots;

  return NextResponse.json({
    monitor: {
      ...monitor,
      latestSnapshot: latestSnapshot ?? null,
      snapshots: undefined,
    },
  });
}

export async function PATCH(request: Request, context: MonitorRouteContext) {
  const { id } = await context.params;
  const payload = await request.json().catch(() => null);

  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const normalized = normalizeUpdateMonitorInput(payload);
  if ("error" in normalized) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  const user = await getDemoUser();
  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const existing = await prisma.monitor.findFirst({
    where: {
      id,
      userId: user.id,
    },
    select: {
      id: true,
      url: true,
      isTest: true,
      pauseReason: true,
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Monitor not found." }, { status: 404 });
  }

  if (normalized.data.url && normalized.data.url !== existing.url) {
    if (!existing.isTest) {
      return NextResponse.json(
        { error: "Monitor URLs cannot be edited directly. Verify the official URL and add it as a new source." },
        { status: 409 },
      );
    }

    if (process.env.NODE_ENV === "production" && process.env.ALLOW_CONTROLLED_QA !== "true") {
      return NextResponse.json({ error: "Controlled QA URL updates are disabled." }, { status: 403 });
    }
  }

  if (normalized.data.status === "ACTIVE" && existing.pauseReason === "SOURCE_REVOKED" && !existing.isTest) {
    const sourceDecisions = await listApprovedOfficialSources(user.id);
    const sourceVerification = verifyOfficialDiscoverySource(existing.url, sourceDecisions);
    if (sourceVerification.verificationStatus !== "OFFICIAL_VERIFIED") {
      return NextResponse.json(
        { error: "This monitor cannot resume because its official-source approval was revoked. Re-approve the source evidence first." },
        { status: 409 },
      );
    }
  }

  const data = {
    ...normalized.data,
    ...(normalized.data.status === "ACTIVE"
      ? { pauseReason: null }
      : normalized.data.status === "PAUSED"
        ? { pauseReason: existing.pauseReason === "SOURCE_REVOKED" ? "SOURCE_REVOKED" as const : "MANUAL" as const }
        : {}),
  };

  try {
    const monitor = await prisma.monitor.update({
      where: {
        id,
      },
      data,
      select: monitorSelect,
    });

    return NextResponse.json({ monitor });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ error: "Monitor URL already exists." }, { status: 409 });
    }

    throw error;
  }
}

export async function DELETE(_request: Request, context: MonitorRouteContext) {
  const { id } = await context.params;
  const user = await getDemoUser();

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const existing = await prisma.monitor.findFirst({
    where: {
      id,
      userId: user.id,
    },
    select: {
      id: true,
      name: true,
      externalProvider: true,
      externalWatchId: true,
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Monitor not found." }, { status: 404 });
  }

  await deleteExternalWatchForMonitor(existing);

  await prisma.monitor.delete({
    where: {
      id,
    },
  });

  return NextResponse.json({ ok: true });
}

function getDemoUser() {
  return prisma.user.findUnique({
    where: {
      email: DEMO_USER_EMAIL,
    },
  });
}
