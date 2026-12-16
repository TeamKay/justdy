-- CreateTable
CREATE TABLE "social_answer_reaction" (
    "id" TEXT NOT NULL,
    "answerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_answer_reaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "social_answer_reaction_userId_createdAt_idx" ON "social_answer_reaction"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "social_answer_reaction_answerId_userId_key" ON "social_answer_reaction"("answerId", "userId");

-- AddForeignKey
ALTER TABLE "social_answer_reaction" ADD CONSTRAINT "social_answer_reaction_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "social_answer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_answer_reaction" ADD CONSTRAINT "social_answer_reaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
