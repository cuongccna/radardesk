-- CreateEnum
CREATE TYPE "DiscoveryStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "DiscoverySession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "status" "DiscoveryStatus" NOT NULL DEFAULT 'COMPLETED',
    "provider" TEXT,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoverySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscoverySuggestion" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "monitorId" TEXT,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "confidence" INTEGER NOT NULL DEFAULT 60,
    "sourceProvider" TEXT NOT NULL,
    "sourceRank" INTEGER NOT NULL,
    "selected" BOOLEAN NOT NULL DEFAULT false,
    "rejected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscoverySuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiscoverySession_userId_idx" ON "DiscoverySession"("userId");

-- CreateIndex
CREATE INDEX "DiscoverySession_createdAt_idx" ON "DiscoverySession"("createdAt");

-- CreateIndex
CREATE INDEX "DiscoverySession_status_idx" ON "DiscoverySession"("status");

-- CreateIndex
CREATE INDEX "DiscoverySuggestion_sessionId_idx" ON "DiscoverySuggestion"("sessionId");

-- CreateIndex
CREATE INDEX "DiscoverySuggestion_monitorId_idx" ON "DiscoverySuggestion"("monitorId");

-- CreateIndex
CREATE INDEX "DiscoverySuggestion_url_idx" ON "DiscoverySuggestion"("url");

-- CreateIndex
CREATE UNIQUE INDEX "DiscoverySuggestion_sessionId_url_key" ON "DiscoverySuggestion"("sessionId", "url");

-- AddForeignKey
ALTER TABLE "DiscoverySession" ADD CONSTRAINT "DiscoverySession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoverySuggestion" ADD CONSTRAINT "DiscoverySuggestion_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "DiscoverySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscoverySuggestion" ADD CONSTRAINT "DiscoverySuggestion_monitorId_fkey" FOREIGN KEY ("monitorId") REFERENCES "Monitor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
