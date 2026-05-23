-- AlterTable
ALTER TABLE "User" ADD COLUMN     "alertEmail" TEXT,
ADD COLUMN     "defaultFrequency" "Frequency" NOT NULL DEFAULT 'DAILY',
ADD COLUMN     "minImportance" "Importance" NOT NULL DEFAULT 'HIGH';
