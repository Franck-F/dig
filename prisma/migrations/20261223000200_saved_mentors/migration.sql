CREATE TABLE "SavedMentor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mentorProfileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedMentor_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedMentor_userId_mentorProfileId_key"
    ON "SavedMentor"("userId", "mentorProfileId");

CREATE INDEX "SavedMentor_userId_createdAt_idx"
    ON "SavedMentor"("userId", "createdAt");

CREATE INDEX "SavedMentor_mentorProfileId_idx"
    ON "SavedMentor"("mentorProfileId");

ALTER TABLE "SavedMentor"
    ADD CONSTRAINT "SavedMentor_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SavedMentor"
    ADD CONSTRAINT "SavedMentor_mentorProfileId_fkey"
    FOREIGN KEY ("mentorProfileId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
