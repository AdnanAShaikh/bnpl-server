-- AlterTable
ALTER TABLE "Buyer" ADD COLUMN     "creditLimit" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "declineReason" TEXT,
ADD COLUMN     "merchantConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "merchantDeclined" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "merchantRespondedAt" TIMESTAMP(3);
