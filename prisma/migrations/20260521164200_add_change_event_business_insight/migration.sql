-- AlterTable
ALTER TABLE "ChangeEvent"
ADD COLUMN     "businessImpact" TEXT,
ADD COLUMN     "recommendedAction" TEXT,
ADD COLUMN     "audience" TEXT;
