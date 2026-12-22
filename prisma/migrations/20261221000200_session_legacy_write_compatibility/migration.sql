-- Install this trigger before the interval-column migration. Until those
-- columns exist, jsonb_populate_record ignores the additional JSON keys.
-- Once they are added, old application instances that still insert only the
-- pre-migration columns receive the denormalized values before NOT NULL and
-- overlap constraints are checked.
CREATE OR REPLACE FUNCTION "Session_fill_denormalized_interval"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  mentor_id text;
  mentee_id text;
BEGIN
  SELECT "mentorProfileId", "menteeProfileId"
    INTO mentor_id, mentee_id
  FROM "Mentorship"
  WHERE id = NEW."mentorshipId";

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session mentorship % does not exist', NEW."mentorshipId"
      USING ERRCODE = '23503';
  END IF;

  NEW := jsonb_populate_record(
    NEW,
    jsonb_build_object(
      'endsAt', NEW."scheduledAt" + (NEW."durationMinutes" * INTERVAL '1 minute'),
      'mentorProfileId', mentor_id,
      'menteeProfileId', mentee_id
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "Session_fill_denormalized_interval" ON "Session";
CREATE TRIGGER "Session_fill_denormalized_interval"
BEFORE INSERT OR UPDATE OF "mentorshipId", "scheduledAt", "durationMinutes"
ON "Session"
FOR EACH ROW
EXECUTE FUNCTION "Session_fill_denormalized_interval"();
