-- Restore parity between Prisma's ChannelMembership model and the schema
-- produced by replaying migrations from an empty database. This nullable
-- marker only supports unread counts and is safe for the current app.
ALTER TABLE "ChannelMembership"
  ADD COLUMN "lastReadAt" TIMESTAMP(3);
