-- E2 expand: nullable columns so the application can start writing denormalized
-- ownership and the exact session end before exclusion constraints are added.
ALTER TABLE "Session"
  ADD COLUMN "endsAt" TIMESTAMP(3),
  ADD COLUMN "mentorProfileId" TEXT,
  ADD COLUMN "menteeProfileId" TEXT;
