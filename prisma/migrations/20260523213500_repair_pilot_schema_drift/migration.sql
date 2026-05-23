-- Repair previously recorded pilot migrations when a local database was recreated
-- from an older schema while keeping its migration history.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AlertFeedbackVerdict') THEN
    CREATE TYPE "AlertFeedbackVerdict" AS ENUM ('USEFUL', 'NOT_USEFUL', 'TOO_NOISY', 'WRONG_SOURCE');
  END IF;
END $$;

ALTER TABLE "ChangeEvent"
ADD COLUMN IF NOT EXISTS "feedbackVerdict" "AlertFeedbackVerdict",
ADD COLUMN IF NOT EXISTS "feedbackActionTaken" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "feedbackNote" TEXT,
ADD COLUMN IF NOT EXISTS "feedbackAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ChangeEvent_feedbackVerdict_idx" ON "ChangeEvent"("feedbackVerdict");

ALTER TABLE "Monitor"
ADD COLUMN IF NOT EXISTS "isTest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "isPilot" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "pilotVendorName" TEXT,
ADD COLUMN IF NOT EXISTS "pilotEvidenceUrl" TEXT,
ADD COLUMN IF NOT EXISTS "pilotApprovedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "pilotStartedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "pilotTargetEndAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Monitor_isTest_idx" ON "Monitor"("isTest");
CREATE INDEX IF NOT EXISTS "Monitor_isPilot_idx" ON "Monitor"("isPilot");

CREATE TABLE IF NOT EXISTS "CronInvocation" (
    "id" TEXT NOT NULL,
    "triggerSource" TEXT NOT NULL DEFAULT 'API',
    "isVerification" BOOLEAN NOT NULL DEFAULT false,
    "status" "RunStatus" NOT NULL DEFAULT 'PENDING',
    "total" INTEGER NOT NULL DEFAULT 0,
    "ran" INTEGER NOT NULL DEFAULT 0,
    "succeeded" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CronInvocation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "MonitorRun" ADD COLUMN IF NOT EXISTS "cronInvocationId" TEXT;

CREATE INDEX IF NOT EXISTS "CronInvocation_status_idx" ON "CronInvocation"("status");
CREATE INDEX IF NOT EXISTS "CronInvocation_startedAt_idx" ON "CronInvocation"("startedAt");
CREATE INDEX IF NOT EXISTS "MonitorRun_cronInvocationId_idx" ON "MonitorRun"("cronInvocationId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'MonitorRun_cronInvocationId_fkey'
  ) THEN
    ALTER TABLE "MonitorRun" ADD CONSTRAINT "MonitorRun_cronInvocationId_fkey"
    FOREIGN KEY ("cronInvocationId") REFERENCES "CronInvocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
