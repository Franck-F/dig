import Link from 'next/link';
import CommunityChannelIcon from './CommunityChannelIcon';

type Props = {
  slug: string;
  name: string;
  emoji?: string | null; // accepted for backwards-compat; intentionally ignored
  color?: string | null;
  size?: 'sm' | 'md';
};

/**
 * Shared channel pill. The database emoji/color fields remain accepted for
 * compatibility, while visual treatment comes from the shared design system.
 */
export default function ChannelChip({ slug, name, size = 'sm' }: Props) {
  return (
    <Link
      href={`/community/c/${slug}`}
      className={`dz-chip dz-channel-chip${size === 'md' ? ' dz-channel-chip--md' : ''}`}
      style={{
        textDecoration: 'none',
      }}
    >
      <CommunityChannelIcon slug={slug} size={size === 'sm' ? 13 : 16} />
      <span>{name}</span>
    </Link>
  );
}
