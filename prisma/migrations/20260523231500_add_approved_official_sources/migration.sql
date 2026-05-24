CREATE TABLE "ApprovedOfficialSource" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vendorName" TEXT NOT NULL,
    "registrableDomain" TEXT NOT NULL,
    "evidenceUrl" TEXT NOT NULL,
    "evidenceNote" TEXT,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApprovedOfficialSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ApprovedOfficialSource_userId_registrableDomain_key"
ON "ApprovedOfficialSource"("userId", "registrableDomain");

CREATE INDEX "ApprovedOfficialSource_userId_idx"
ON "ApprovedOfficialSource"("userId");

CREATE INDEX "ApprovedOfficialSource_registrableDomain_idx"
ON "ApprovedOfficialSource"("registrableDomain");

ALTER TABLE "ApprovedOfficialSource"
ADD CONSTRAINT "ApprovedOfficialSource_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
