-- CreateTable
CREATE TABLE "CronInvocation" (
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

-- AlterTable
ALTER TABLE "MonitorRun" ADD COLUMN "cronInvocationId" TEXT;

-- CreateIndex
CREATE INDEX "CronInvocation_status_idx" ON "CronInvocation"("status");

-- CreateIndex
CREATE INDEX "CronInvocation_startedAt_idx" ON "CronInvocation"("startedAt");

-- CreateIndex
CREATE INDEX "MonitorRun_cronInvocationId_idx" ON "MonitorRun"("cronInvocationId");

-- AddForeignKey
ALTER TABLE "MonitorRun" ADD CONSTRAINT "MonitorRun_cronInvocationId_fkey"
FOREIGN KEY ("cronInvocationId") REFERENCES "CronInvocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
