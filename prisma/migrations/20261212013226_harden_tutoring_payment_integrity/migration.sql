/*
  Warnings:

  - A unique constraint covering the columns `[stripeSessionId]` on the table `Transaction` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "paymentAmount" INTEGER,
ADD COLUMN     "paymentCurrency" TEXT;

-- AlterTable
ALTER TABLE "GuestTutoringCheckout" ALTER COLUMN "status" SET DEFAULT 'PendingPayment';

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_stripeSessionId_key" ON "Transaction"("stripeSessionId");
