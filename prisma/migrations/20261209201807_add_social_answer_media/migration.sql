-- AlterEnum
ALTER TYPE "UploadedMediaPurpose" ADD VALUE 'SOCIAL_ANSWER';

-- CreateTable
CREATE TABLE "social_answer_media" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_answer_media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "social_answer_media_mediaId_idx" ON "social_answer_media"("mediaId");

-- CreateIndex
CREATE UNIQUE INDEX "social_answer_media_answerId_mediaId_key" ON "social_answer_media"("answerId", "mediaId");

-- CreateIndex
CREATE UNIQUE INDEX "social_answer_media_answerId_position_key" ON "social_answer_media"("answerId", "position");

-- AddForeignKey
ALTER TABLE "social_answer_media" ADD CONSTRAINT "social_answer_media_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "social_answer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_answer_media" ADD CONSTRAINT "social_answer_media_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "uploaded_media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
