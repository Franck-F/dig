import { PrismaClient } from '@prisma/client';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required for the staging preflight.');
}

const prisma = new PrismaClient();
try {
  const rows = await prisma.$queryRaw`
    WITH scheduled AS (
      SELECT
        s."id",
        m."mentorProfileId" AS mentor_id,
        m."menteeProfileId" AS mentee_id,
        s."scheduledAt" AS starts_at,
        s."scheduledAt" + (s."durationMinutes" * INTERVAL '1 minute') AS ends_at
      FROM "Session" s
      JOIN "Mentorship" m ON m."id" = s."mentorshipId"
      WHERE s."status" = 'SCHEDULED'
    ), conflict_pairs AS (
      SELECT 'mentor'::text AS participant
      FROM scheduled a
      JOIN scheduled b
        ON a.mentor_id = b.mentor_id
       AND a.id < b.id
       AND a.starts_at < b.ends_at
       AND b.starts_at < a.ends_at
      UNION ALL
      SELECT 'mentee'::text AS participant
      FROM scheduled a
      JOIN scheduled b
        ON a.mentee_id = b.mentee_id
       AND a.id < b.id
       AND a.starts_at < b.ends_at
       AND b.starts_at < a.ends_at
    )
    SELECT participant, COUNT(*)::int AS conflicts
    FROM conflict_pairs
    GROUP BY participant
    ORDER BY participant
  `;
  const [constraints] = await prisma.$queryRaw`
    SELECT
      COUNT(*) FILTER (WHERE conname = 'Session_mentor_no_scheduled_overlap')::int AS mentor_overlap_guard,
      COUNT(*) FILTER (WHERE conname = 'Session_mentee_no_scheduled_overlap')::int AS mentee_overlap_guard
    FROM pg_constraint
    WHERE conrelid = '"Session"'::regclass
  `;
  const [columns] = await prisma.$queryRaw`
    SELECT
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Session' AND column_name = 'endsAt') AS has_ends_at,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Session' AND column_name = 'mentorProfileId') AS has_mentor_profile_id,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Session' AND column_name = 'menteeProfileId') AS has_mentee_profile_id
  `;
  const nulls = columns.has_ends_at && columns.has_mentor_profile_id && columns.has_mentee_profile_id
    ? await prisma.$queryRaw`
        SELECT COUNT(*)::int AS incomplete_intervals
        FROM "Session"
        WHERE "endsAt" IS NULL OR "mentorProfileId" IS NULL OR "menteeProfileId" IS NULL
      `
    : [{ incomplete_intervals: null }];
  const [pipeline] = await prisma.$queryRaw`
    SELECT
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'locale') AS user_locale,
      EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Notification' AND column_name = 'dedupeKey') AS notification_dedupe_key,
      EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'NotificationType' AND e.enumlabel = 'MENTOR_SUSPENDED') AS mentor_moderation_event
  `;
  console.log(JSON.stringify({ overlaps: rows, constraints, sessionColumns: columns, incompleteIntervals: nulls, notificationPipeline: pipeline }));
} finally {
  await prisma.$disconnect();
}
