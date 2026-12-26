import {
  BriefcaseIcon,
  HashIcon,
  MegaphoneIcon,
  MessageCircleIcon,
  PaletteIcon,
  RocketIcon,
  ZapIcon,
} from '@/components/icons';

const CHANNEL_ICONS = {
  annonces: MegaphoneIcon,
  general: MessageCircleIcon,
  projets: RocketIcon,
  frontend: PaletteIcon,
  career: BriefcaseIcon,
  hackathon: ZapIcon,
} as const;

const CHANNEL_COLORS = {
  annonces: 'var(--brand-navy)',
  general: 'var(--brand-violet-action)',
  projets: 'var(--brand-violet-action-hover)',
  frontend: 'var(--brand-violet-action)',
  career: 'var(--brand-navy-light)',
  hackathon: 'var(--brand-violet-light)',
} as const;

export function communityChannelColor(slug: string) {
  return CHANNEL_COLORS[slug.toLowerCase() as keyof typeof CHANNEL_COLORS] ?? 'var(--brand-violet-action)';
}

type Props = {
  slug: string;
  size?: number;
};

/** Consistent, emoji-free pictogram for community channels. */
export default function CommunityChannelIcon({ slug, size = 24 }: Props) {
  const Icon = CHANNEL_ICONS[slug.toLowerCase() as keyof typeof CHANNEL_ICONS] ?? HashIcon;
  return <Icon size={size} strokeWidth={1.9} aria-hidden="true" />;
}
