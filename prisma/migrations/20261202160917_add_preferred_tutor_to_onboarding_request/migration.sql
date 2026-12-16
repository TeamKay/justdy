-- AlterTable
ALTER TABLE "TutoringOnboardingRequest" ADD COLUMN     "preferredTutorId" TEXT;

-- CreateIndex
CREATE INDEX "TutoringOnboardingRequest_preferredTutorId_createdAt_idx" ON "TutoringOnboardingRequest"("preferredTutorId", "createdAt");

-- AddForeignKey
ALTER TABLE "TutoringOnboardingRequest" ADD CONSTRAINT "TutoringOnboardingRequest_preferredTutorId_fkey" FOREIGN KEY ("preferredTutorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
