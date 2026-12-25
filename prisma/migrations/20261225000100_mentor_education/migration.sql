CREATE TABLE "MentorEducation" (
    "id" TEXT NOT NULL,
    "mentorProfileId" TEXT NOT NULL,
    "institution" TEXT NOT NULL,
    "degree" TEXT NOT NULL,
    "fieldOfStudy" TEXT NOT NULL,
    "startYear" INTEGER NOT NULL,
    "endYear" INTEGER,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MentorEducation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MentorEducation_mentorProfileId_startYear_idx" ON "MentorEducation"("mentorProfileId", "startYear");
ALTER TABLE "MentorEducation" ADD CONSTRAINT "MentorEducation_mentorProfileId_fkey" FOREIGN KEY ("mentorProfileId") REFERENCES "MentorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
