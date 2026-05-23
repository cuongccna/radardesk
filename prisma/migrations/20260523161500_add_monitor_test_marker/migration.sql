-- AlterTable
ALTER TABLE "Monitor"
ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Monitor_isTest_idx" ON "Monitor"("isTest");
