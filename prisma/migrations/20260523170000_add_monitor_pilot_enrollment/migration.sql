-- AlterTable
ALTER TABLE "Monitor"
ADD COLUMN "isPilot" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "pilotVendorName" TEXT,
ADD COLUMN "pilotEvidenceUrl" TEXT,
ADD COLUMN "pilotApprovedAt" TIMESTAMP(3),
ADD COLUMN "pilotStartedAt" TIMESTAMP(3),
ADD COLUMN "pilotTargetEndAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Monitor_isPilot_idx" ON "Monitor"("isPilot");
