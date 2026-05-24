CREATE TYPE "OfficialSourceApprovalStatus" AS ENUM ('APPROVED', 'REVOKED');
CREATE TYPE "OfficialSourceApprovalAction" AS ENUM ('APPROVED', 'REAPPROVED', 'REVOKED');
CREATE TYPE "MonitorPauseReason" AS ENUM ('MANUAL', 'PILOT_ISOLATION', 'SOURCE_REVOKED');

ALTER TABLE "Monitor"
ADD COLUMN "pauseReason" "MonitorPauseReason";

ALTER TABLE "ApprovedOfficialSource"
ADD COLUMN "status" "OfficialSourceApprovalStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN "revokedAt" TIMESTAMP(3),
ADD COLUMN "revokeReason" TEXT;

CREATE TABLE "OfficialSourceApprovalEvent" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "action" "OfficialSourceApprovalAction" NOT NULL,
    "actorLabel" TEXT NOT NULL DEFAULT 'pilot_operator',
    "evidenceUrl" TEXT,
    "evidenceNote" TEXT,
    "reason" TEXT,
    "affectedMonitorCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfficialSourceApprovalEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OfficialSourceApprovalEvent_sourceId_idx"
ON "OfficialSourceApprovalEvent"("sourceId");

CREATE INDEX "OfficialSourceApprovalEvent_createdAt_idx"
ON "OfficialSourceApprovalEvent"("createdAt");

ALTER TABLE "OfficialSourceApprovalEvent"
ADD CONSTRAINT "OfficialSourceApprovalEvent_sourceId_fkey"
FOREIGN KEY ("sourceId") REFERENCES "ApprovedOfficialSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
