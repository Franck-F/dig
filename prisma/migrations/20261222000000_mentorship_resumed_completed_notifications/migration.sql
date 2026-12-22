-- In-app notifications for lifecycle transitions previously missing a type.
-- PostgreSQL enum values are appended to preserve existing ordering.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MENTORSHIP_RESUMED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MENTORSHIP_COMPLETED';
