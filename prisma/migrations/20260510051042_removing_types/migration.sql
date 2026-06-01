/*
  Warnings:

  - The `companyPresence` column on the `CompanyDetails` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `companyType` on the `CompanyDetails` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `documentType` on the `Document` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `payoutPlan` on the `GNPLConfig` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Changed the type of `title` on the `PowerOfAttorney` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "CompanyDetails" DROP COLUMN "companyType",
ADD COLUMN     "companyType" TEXT NOT NULL,
DROP COLUMN "companyPresence",
ADD COLUMN     "companyPresence" TEXT;

-- AlterTable
ALTER TABLE "Document" DROP COLUMN "documentType",
ADD COLUMN     "documentType" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "GNPLConfig" DROP COLUMN "payoutPlan",
ADD COLUMN     "payoutPlan" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PowerOfAttorney" DROP COLUMN "title",
ADD COLUMN     "title" TEXT NOT NULL;

-- DropEnum
DROP TYPE "CompanyPresence";

-- DropEnum
DROP TYPE "CompanyType";

-- DropEnum
DROP TYPE "DocumentType";

-- DropEnum
DROP TYPE "PayoutPlan";

-- DropEnum
DROP TYPE "Title";
