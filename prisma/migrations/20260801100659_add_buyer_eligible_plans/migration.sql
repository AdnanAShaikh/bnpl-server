-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "requestedPlanId" INTEGER;

-- CreateTable
CREATE TABLE "_BuyerEligiblePlans" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_BuyerEligiblePlans_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_BuyerEligiblePlans_B_index" ON "_BuyerEligiblePlans"("B");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_requestedPlanId_fkey" FOREIGN KEY ("requestedPlanId") REFERENCES "PaymentPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BuyerEligiblePlans" ADD CONSTRAINT "_BuyerEligiblePlans_A_fkey" FOREIGN KEY ("A") REFERENCES "Buyer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_BuyerEligiblePlans" ADD CONSTRAINT "_BuyerEligiblePlans_B_fkey" FOREIGN KEY ("B") REFERENCES "PaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
