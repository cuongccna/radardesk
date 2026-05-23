-- CreateEnum
CREATE TYPE "DiscoveryVerificationStatus" AS ENUM ('UNVERIFIED', 'OFFICIAL_VERIFIED');

-- AlterTable
ALTER TABLE "DiscoverySuggestion"
ADD COLUMN "vendorName" TEXT,
ADD COLUMN "registrableDomain" TEXT,
ADD COLUMN "verificationStatus" "DiscoveryVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN "verificationEvidence" TEXT,
ADD COLUMN "verificationEvidenceUrl" TEXT,
ADD COLUMN "verifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "DiscoverySuggestion_verificationStatus_idx" ON "DiscoverySuggestion"("verificationStatus");
