-- CreateEnum
CREATE TYPE "SocialStoryVisibility" AS ENUM ('PUBLIC', 'FOLLOWERS', 'ONLY_ME');

-- CreateEnum
CREATE TYPE "SocialStoryStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'REMOVED');

-- AlterEnum
ALTER TYPE "SocialReportTargetType" ADD VALUE 'STORY';

-- AlterEnum
ALTER TYPE "UploadedMediaPurpose" ADD VALUE 'SOCIAL_STORY';

-- CreateTable
CREATE TABLE "social_story" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "caption" VARCHAR(500),
    "visibility" "SocialStoryVisibility" NOT NULL DEFAULT 'FOLLOWERS',
    "status" "SocialStoryStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_story_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_story_view" (
    "id" TEXT NOT NULL,
    "storyId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_story_view_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "social_story_mediaId_key" ON "social_story"("mediaId");

-- CreateIndex
CREATE INDEX "social_story_authorId_status_expiresAt_idx" ON "social_story"("authorId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "social_story_status_expiresAt_idx" ON "social_story"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "social_story_visibility_status_expiresAt_idx" ON "social_story"("visibility", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "social_story_view_viewerId_viewedAt_idx" ON "social_story_view"("viewerId", "viewedAt");

-- CreateIndex
CREATE INDEX "social_story_view_storyId_viewedAt_idx" ON "social_story_view"("storyId", "viewedAt");

-- CreateIndex
CREATE UNIQUE INDEX "social_story_view_storyId_viewerId_key" ON "social_story_view"("storyId", "viewerId");

-- AddForeignKey
ALTER TABLE "social_story" ADD CONSTRAINT "social_story_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_story" ADD CONSTRAINT "social_story_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "uploaded_media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_story_view" ADD CONSTRAINT "social_story_view_storyId_fkey" FOREIGN KEY ("storyId") REFERENCES "social_story"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_story_view" ADD CONSTRAINT "social_story_view_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
