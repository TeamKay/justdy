-- CreateEnum
CREATE TYPE "TutoringRefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REQUIRES_RECONCILIATION');

-- CreateTable
CREATE TABLE "TutoringRefund" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "stripeRefundId" TEXT,
    "paymentIntentId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "TutoringRefundStatus" NOT NULL DEFAULT 'PENDING',
    "idempotencyKey" TEXT NOT NULL,
    "processedBy" TEXT NOT NULL,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "TutoringRefund_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TutoringRefund_stripeRefundId_key" ON "TutoringRefund"("stripeRefundId");

-- CreateIndex
CREATE UNIQUE INDEX "TutoringRefund_idempotencyKey_key" ON "TutoringRefund"("idempotencyKey");

-- CreateIndex
CREATE INDEX "TutoringRefund_bookingId_status_idx" ON "TutoringRefund"("bookingId", "status");

-- CreateIndex
CREATE INDEX "TutoringRefund_paymentIntentId_status_idx" ON "TutoringRefund"("paymentIntentId", "status");

-- AddForeignKey
ALTER TABLE "TutoringRefund" ADD CONSTRAINT "TutoringRefund_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
