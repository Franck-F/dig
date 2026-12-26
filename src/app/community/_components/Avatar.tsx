/**
 * Member avatar — image if available, else initials on a solid brand color.
 * Pure UI; size is in px. Used across PostCard, MemberCard and MemberProfile.
 */

const palettes = [
  '#6042a7',
  '#7b55c4',
  '#b34d86',
  '#24325f',
];

function avatarColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palettes[h % palettes.length];
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

type Props = {
  size?: number;
  src?: string | null;
  seed?: string;
  name?: string | null;
  alt?: string;
};

export default function Avatar({
  size = 40,
  src,
  seed,
  name,
  alt = '',
}: Props) {
  const displayName = name ?? 'Membre';
  const seedKey = seed ?? displayName;
  const color = avatarColor(seedKey);

  if (src) {
     
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }}
      />
    );
  }

  return (
    <div
      aria-hidden={alt === ''}
      aria-label={alt || undefined}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'white',
        fontWeight: 700,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        flexShrink: 0,
        // Defensive: clip any inner content that exceeds the circle.
        // Without this, an unusually long `name` (e.g. user typed
        // their displayName as a sentence) escaped the avatar and
        // visually bled into the next column.
        overflow: 'hidden',
        lineHeight: 1,
        letterSpacing: '0.02em',
      }}
    >
      {initials(displayName)}
    </div>
  );
}
