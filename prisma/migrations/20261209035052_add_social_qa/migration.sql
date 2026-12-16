-- CreateEnum
CREATE TYPE "SocialQuestionStatus" AS ENUM ('OPEN', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "SocialAnswerStatus" AS ENUM ('VISIBLE', 'HIDDEN', 'REMOVED');

-- AlterEnum
ALTER TYPE "SocialPostType" ADD VALUE 'QUESTION';

-- AlterEnum
ALTER TYPE "SocialReportTargetType" ADD VALUE 'ANSWER';

-- CreateTable
CREATE TABLE "social_question" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "status" "SocialQuestionStatus" NOT NULL DEFAULT 'OPEN',
    "acceptedAnswerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_answer" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "status" "SocialAnswerStatus" NOT NULL DEFAULT 'VISIBLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "social_answer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "social_question_postId_key" ON "social_question"("postId");

-- CreateIndex
CREATE UNIQUE INDEX "social_question_acceptedAnswerId_key" ON "social_question"("acceptedAnswerId");

-- CreateIndex
CREATE INDEX "social_question_category_status_createdAt_idx" ON "social_question"("category", "status", "createdAt");

-- CreateIndex
CREATE INDEX "social_question_status_createdAt_idx" ON "social_question"("status", "createdAt");

-- CreateIndex
CREATE INDEX "social_answer_questionId_status_createdAt_idx" ON "social_answer"("questionId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "social_answer_authorId_createdAt_idx" ON "social_answer"("authorId", "createdAt");

-- AddForeignKey
ALTER TABLE "social_question" ADD CONSTRAINT "social_question_postId_fkey" FOREIGN KEY ("postId") REFERENCES "social_post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_question" ADD CONSTRAINT "social_question_acceptedAnswerId_fkey" FOREIGN KEY ("acceptedAnswerId") REFERENCES "social_answer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_answer" ADD CONSTRAINT "social_answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "social_question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_answer" ADD CONSTRAINT "social_answer_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
