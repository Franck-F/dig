-- E3: backfill the exact interval and both participants before requiring the
-- values. The preflight in scripts/preflight-session-overlaps.mjs must report
-- zero conflicts against the target database before this migration is applied.
UPDATE "Session" s
SET
  "endsAt" = s."scheduledAt" + (s."durationMinutes" * INTERVAL '1 minute'),
  "mentorProfileId" = m."mentorProfileId",
  "menteeProfileId" = m."menteeProfileId"
FROM "Mentorship" m
WHERE m."id" = s."mentorshipId"
  AND (
    s."endsAt" IS NULL OR
    s."mentorProfileId" IS NULL OR
    s."menteeProfileId" IS NULL
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Session"
    WHERE "endsAt" IS NULL OR "mentorProfileId" IS NULL OR "menteeProfileId" IS NULL
  ) THEN
    RAISE EXCEPTION 'Session E3 backfill left NULL values; migration aborted';
  END IF;
END $$;

ALTER TABLE "Session"
  ALTER COLUMN "endsAt" SET NOT NULL,
  ALTER COLUMN "mentorProfileId" SET NOT NULL,
  ALTER COLUMN "menteeProfileId" SET NOT NULL;

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_mentor_no_scheduled_overlap"
  EXCLUDE USING gist (
    "mentorProfileId" WITH =,
    tsrange("scheduledAt", "endsAt", '[)') WITH &&
  ) WHERE ("status" = 'SCHEDULED');

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_mentee_no_scheduled_overlap"
  EXCLUDE USING gist (
    "menteeProfileId" WITH =,
    tsrange("scheduledAt", "endsAt", '[)') WITH &&
  ) WHERE ("status" = 'SCHEDULED');
