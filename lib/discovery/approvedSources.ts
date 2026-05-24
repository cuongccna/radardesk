import { prisma } from "@/lib/prisma";

export const approvedOfficialSourceSelect = {
  id: true,
  vendorName: true,
  registrableDomain: true,
  evidenceUrl: true,
  evidenceNote: true,
  status: true,
  approvedAt: true,
  revokedAt: true,
  revokeReason: true,
};

export function listApprovedOfficialSources(userId: string) {
  return prisma.approvedOfficialSource.findMany({
    where: { userId },
    select: {
      vendorName: true,
      registrableDomain: true,
      evidenceUrl: true,
      approvedAt: true,
      status: true,
    },
  });
}

export function listOfficialSourceApprovalRecords(userId: string) {
  return prisma.approvedOfficialSource.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      ...approvedOfficialSourceSelect,
      events: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          action: true,
          actorLabel: true,
          evidenceUrl: true,
          evidenceNote: true,
          reason: true,
          affectedMonitorCount: true,
          createdAt: true,
        },
      },
    },
  });
}
