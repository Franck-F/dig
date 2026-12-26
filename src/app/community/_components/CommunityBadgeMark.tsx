import type { BadgeKind } from '@prisma/client';

import {
  BadgeCheck,
  CalendarDays,
  GraduationCap,
  Heart,
  MessageSquareText,
  MessagesSquare,
  Rocket,
  ShieldCheck,
  Trophy,
  UsersRound,
} from '@/components/icons';

const BADGE_ICONS: Record<BadgeKind, typeof BadgeCheck> = {
  FIRST_POST: MessageSquareText,
  TEN_POSTS: MessagesSquare,
  HUNDRED_REACTIONS: Heart,
  FIRST_COMMENT: MessageSquareText,
  FIFTY_COMMENTS: MessagesSquare,
  FIRST_CHALLENGE_SUBMISSION: Rocket,
  FIRST_CHALLENGE_WIN: Trophy,
  EARLY_MEMBER: CalendarDays,
  ANNIVERSARY: CalendarDays,
  MENTOR_BADGE: GraduationCap,
  PARTNER_BADGE: UsersRound,
  FOUNDER: BadgeCheck,
  CORE_TEAM: UsersRound,
  AMBASSADOR: BadgeCheck,
  HACKATHON_WINNER: Trophy,
  GUEST_SPEAKER: MessageSquareText,
  MODERATOR: ShieldCheck,
};

type Props = {
  kind: BadgeKind;
  size?: 'sm' | 'md' | 'lg' | 'xl';
};

/** Shared badge pictogram and tile. Badge display never depends on stored emoji. */
export default function CommunityBadgeMark({ kind, size = 'md' }: Props) {
  const Icon = BADGE_ICONS[kind];
  return (
    <span className={`community-badge-mark community-badge-mark--${size}`} aria-hidden="true">
      <Icon size={size === 'xl' ? 64 : size === 'lg' ? 42 : size === 'sm' ? 16 : 26} strokeWidth={1.8} />
    </span>
  );
}
