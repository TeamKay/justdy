-- CreateEnum
CREATE TYPE "TutoringEmailDeliveryStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "TutoringEmailRecipientType" AS ENUM ('LEARNER', 'EDUCATOR');

-- CreateTable
CREATE TABLE "TutoringEmailDelivery" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "deliveryKey" TEXT NOT NULL,
    "recipientType" "TutoringEmailRecipientType" NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "amountPaid" INTEGER NOT NULL,
    "status" "TutoringEmailDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sendingStartedAt" TIMESTAMP(3),
    "lastAttemptAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "resendEmailId" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TutoringEmailDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TutoringEmailDelivery_deliveryKey_key" ON "TutoringEmailDelivery"("deliveryKey");

-- CreateIndex
CREATE INDEX "TutoringEmailDelivery_status_nextAttemptAt_idx" ON "TutoringEmailDelivery"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "TutoringEmailDelivery_appointmentId_idx" ON "TutoringEmailDelivery"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "TutoringEmailDelivery_appointmentId_recipientType_key" ON "TutoringEmailDelivery"("appointmentId", "recipientType");

-- AddForeignKey
ALTER TABLE "TutoringEmailDelivery" ADD CONSTRAINT "TutoringEmailDelivery_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
