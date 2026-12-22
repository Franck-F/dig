# SQL rules not represented in Prisma schema

Prisma does not model PostgreSQL exclusion constraints. Keep these rules in
versioned migrations and verify them against the live database after deploy.

## Scheduled session intervals

`20261222000200_sessions_no_overlap_constraints` installs `btree_gist` and
adds two partial exclusion constraints on `Session`:

- `Session_mentor_no_scheduled_overlap` prevents overlapping `[scheduledAt,
  endsAt)` intervals for one mentor while `status = 'SCHEDULED'`.
- `Session_mentee_no_scheduled_overlap` applies the same rule to one mentee.

The half-open interval permits one session to start exactly when another ends.
The participant IDs and `endsAt` are denormalized snapshots maintained by the
session service. Before applying the migration to a database with existing
sessions, run `scripts/preflight-session-overlaps.ps1`; it must report zero
conflicts. The migration itself backfills these values from `Mentorship` and
aborts if any row cannot be backfilled.

## Notification idempotency

`20261223000000_mentora_notification_outbox` adds a partial unique index on
`Notification(userId, dedupeKey)` for non-null keys. NULL allows ordinary,
repeatable notifications; stable keys make retried events idempotent. Prisma
does not represent the partial predicate, so keep this index in the migration.

## Session reminder lookup

`20260507140000_session_reminder_sent_at` adds
`Session_status_reminderSentAt_scheduledAt_idx` to support the reminder cron's
scheduled, not-yet-reminded upcoming-session query. This index is deliberately
not partial because the query also checks nullable `reminderSentAt`.
