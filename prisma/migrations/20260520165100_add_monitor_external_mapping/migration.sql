-- AlterTable
ALTER TABLE "Monitor"
ADD COLUMN     "externalProvider" TEXT,
ADD COLUMN     "externalWatchId" TEXT;

-- CreateIndex
CREATE INDEX "Monitor_externalProvider_idx" ON "Monitor"("externalProvider");

-- CreateIndex
CREATE INDEX "Monitor_externalWatchId_idx" ON "Monitor"("externalWatchId");
