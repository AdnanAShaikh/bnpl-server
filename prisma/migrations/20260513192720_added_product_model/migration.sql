-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "TermType" AS ENUM ('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "Product" (
    "id" SERIAL NOT NULL,
    "productName" TEXT NOT NULL,
    "status" "Status" NOT NULL,
    "termType" "TermType" NOT NULL,
    "termValue" INTEGER NOT NULL,
    "minimumAmount" INTEGER NOT NULL,
    "maximumAmount" INTEGER NOT NULL,
    "termDescription" TEXT,
    "arabicDescription" TEXT,
    "additionalNotes" TEXT,
    "currency" TEXT NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);
