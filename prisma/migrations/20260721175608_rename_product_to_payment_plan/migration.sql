-- Rename table
ALTER TABLE "Product" RENAME TO "PaymentPlan";

-- Rename column
ALTER TABLE "PaymentPlan" RENAME COLUMN "productName" TO "planName";

-- Rename primary key constraint
ALTER INDEX "Product_pkey" RENAME TO "PaymentPlan_pkey";

-- Add profitRate column
ALTER TABLE "PaymentPlan" ADD COLUMN "profitRate" DECIMAL(5,4) NOT NULL DEFAULT 0;

-- Set default status
ALTER TABLE "PaymentPlan" ALTER COLUMN "status" SET DEFAULT 'Active';