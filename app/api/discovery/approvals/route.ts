import { NextResponse } from "next/server";

import { listOfficialSourceApprovalRecords } from "@/lib/discovery/approvedSources";
import { getOfficialRegistrySources, getRegistrableDomainForUrl } from "@/lib/discovery/sourceVerification";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });
  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const [records, monitors] = await Promise.all([
    listOfficialSourceApprovalRecords(user.id),
    prisma.monitor.findMany({
      where: { userId: user.id, isTest: false },
      select: { id: true, name: true, url: true, status: true, pauseReason: true, isPilot: true },
    }),
  ]);
  const registrySources = getOfficialRegistrySources();
  const registryDomains = new Set(registrySources.map((source) => source.registrableDomain));
  const recordsByDomain = new Map(records.map((source) => [source.registrableDomain, source]));
  const withMonitors = (source: {
    id: string | null;
    vendorName: string;
    registrableDomain: string;
    evidenceUrl: string;
    evidenceNote: string | null;
    status: "APPROVED" | "REVOKED";
    approvedAt: Date | null;
    revokedAt: Date | null;
    revokeReason: string | null;
    sourceKind: "PILOT_REGISTRY" | "OPERATOR_APPROVED";
    events: typeof records[number]["events"];
  }) => ({
    ...source,
    monitors: monitors.filter((monitor) => getRegistrableDomainForUrl(monitor.url) === source.registrableDomain),
  });

  const seeded = registrySources.map((registrySource) => {
    const decision = recordsByDomain.get(registrySource.registrableDomain);
    return withMonitors({
      id: decision?.id ?? null,
      vendorName: decision?.vendorName ?? registrySource.vendorName,
      registrableDomain: registrySource.registrableDomain,
      evidenceUrl: decision?.evidenceUrl ?? registrySource.evidenceUrl,
      evidenceNote: decision?.evidenceNote ?? null,
      status: decision?.status ?? "APPROVED",
      approvedAt: decision?.approvedAt ?? null,
      revokedAt: decision?.revokedAt ?? null,
      revokeReason: decision?.revokeReason ?? null,
      sourceKind: "PILOT_REGISTRY",
      events: decision?.events ?? [],
    });
  });
  const operatorApproved = records
    .filter((source) => !registryDomains.has(source.registrableDomain))
    .map((source) => withMonitors({ ...source, sourceKind: "OPERATOR_APPROVED" }));

  return NextResponse.json({ sources: [...operatorApproved, ...seeded] });
}
