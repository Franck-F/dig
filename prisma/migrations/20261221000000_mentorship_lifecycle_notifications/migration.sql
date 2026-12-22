-- Notifications for lifecycle changes; existing rows are unaffected.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MENTORSHIP_PAUSED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MENTORSHIP_TERMINATED';
