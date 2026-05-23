-- CreateEnum
CREATE TYPE "AlertFeedbackVerdict" AS ENUM ('USEFUL', 'NOT_USEFUL', 'TOO_NOISY', 'WRONG_SOURCE');

-- AlterTable
ALTER TABLE "ChangeEvent"
ADD COLUMN "feedbackVerdict" "AlertFeedbackVerdict",
ADD COLUMN "feedbackActionTaken" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "feedbackNote" TEXT,
ADD COLUMN "feedbackAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "ChangeEvent_feedbackVerdict_idx" ON "ChangeEvent"("feedbackVerdict");
