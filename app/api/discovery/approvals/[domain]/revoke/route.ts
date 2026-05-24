import { NextResponse } from "next/server";

import { getOfficialRegistrySources, getRegistrableDomainForUrl } from "@/lib/discovery/sourceVerification";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type RevokeRouteContext = {
  params: Promise<{ domain: string }>;
};

export async function POST(request: Request, context: RevokeRouteContext) {
  const { domain } = await context.params;
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const input = payload as { reason?: unknown; confirmRevoke?: unknown };
  const reason = normalizeText(input.reason, 400);
  if (!reason) {
    return NextResponse.json({ error: "A revoke reason is required for the audit history." }, { status: 400 });
  }
  if (input.confirmRevoke !== true) {
    return NextResponse.json(
      { error: "Confirm that monitors for this source domain must be paused." },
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

  const registrableDomain = domain.toLowerCase();
  const [existingSource, monitors] = await Promise.all([
    prisma.approvedOfficialSource.findUnique({
      where: { userId_registrableDomain: { userId: user.id, registrableDomain } },
    }),
    prisma.monitor.findMany({
      where: { userId: user.id, isTest: false },
      select: { id: true, url: true, isPilot: true },
    }),
  ]);
  const registrySource = getOfficialRegistrySources().find((source) => source.registrableDomain === registrableDomain);
  const source = existingSource ?? registrySource;
  if (!source) {
    return NextResponse.json({ error: "Official source approval not found." }, { status: 404 });
  }
  if (existingSource?.status === "REVOKED") {
    return NextResponse.json({ error: "This official source approval is already revoked." }, { status: 409 });
  }

  const affectedMonitors = monitors.filter(
    (monitor) => getRegistrableDomainForUrl(monitor.url) === registrableDomain,
  );
  const affectedIds = affectedMonitors.map((monitor) => monitor.id);
  const revokedAt = new Date();
  const approval = await prisma.$transaction(async (transaction) => {
    const updatedSource = await transaction.approvedOfficialSource.upsert({
      where: { userId_registrableDomain: { userId: user.id, registrableDomain } },
      update: { status: "REVOKED", revokedAt, revokeReason: reason },
      create: {
        userId: user.id,
        vendorName: source.vendorName,
        registrableDomain,
        evidenceUrl: source.evidenceUrl,
        status: "REVOKED",
        revokedAt,
        revokeReason: reason,
      },
    });
    await transaction.officialSourceApprovalEvent.create({
      data: {
        sourceId: updatedSource.id,
        action: "REVOKED",
        evidenceUrl: updatedSource.evidenceUrl,
        evidenceNote: updatedSource.evidenceNote,
        reason,
        affectedMonitorCount: affectedIds.length,
      },
    });
    if (affectedIds.length > 0) {
      await transaction.monitor.updateMany({
        where: { id: { in: affectedIds } },
        data: { status: "PAUSED", pauseReason: "SOURCE_REVOKED" },
      });
    }
    return updatedSource;
  });

  return NextResponse.json({
    approval,
    pausedMonitorCount: affectedIds.length,
    affectedPilotMonitorCount: affectedMonitors.filter((monitor) => monitor.isPilot).length,
  });
}

function normalizeText(value: unknown, maximumLength: number) {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  return text ? text.slice(0, maximumLength) : null;
}
