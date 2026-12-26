import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Pencil } from '@/components/icons';
import { auth } from '@/auth';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import styles from './profile-workspace-header.module.css';

type WorkspaceTab = 'overview' | 'learning' | 'sessions' | 'help';

const tabs: { key: WorkspaceTab; label: string; href: string }[] = [
  { key: 'overview', label: 'Vue d’ensemble', href: '/mentora/dashboard/settings' },
  { key: 'learning', label: 'Apprentissage', href: '/mentora/dashboard/learning' },
  { key: 'sessions', label: 'Sessions', href: '/mentora/dashboard/sessions' },
  { key: 'help', label: 'Aide et support', href: '/mentora/dashboard/help' },
];

export default async function ProfileWorkspaceHeader({ active }: { active: WorkspaceTab }) {
  const session = await auth();
  if (!session?.user?.id) return null;
  const profile = await getCurrentRoleProfile(session.user.id);
  if (profile.kind === 'guest' || profile.kind === 'none') return null;

  const mentor = profile.mentorProfile;
  const mentee = profile.menteeProfile;
  const name = [profile.user.firstName, profile.user.lastName].filter(Boolean).join(' ') || profile.user.name || profile.user.email;
  const image = mentor?.photoUrl || mentee?.photoUrl || profile.user.image;
  const label = mentor ? 'MENTOR' : 'MENTORÉ·E';
  const headline = mentor?.headline || 'Faites avancer votre parcours avec Mentora.';

  return <section className={styles.profile}>
    <div className={styles.identity}>
      {image ? <Image className={styles.avatar} src={image} alt="" width={64} height={64} unoptimized /> : <span className={styles.fallback}>{name.slice(0, 1).toUpperCase()}</span>}
      <div><p>{label}</p><h2>{name}</h2><span>{headline}</span></div>
      <Link className={styles.edit} href="/mentora/dashboard/profile/edit"><Pencil size={14} /> Modifier le profil <ArrowUpRight size={14} /></Link>
    </div>
    <nav className={styles.tabs} aria-label="Espace Mentora">
      {tabs.map((tab) => <Link key={tab.key} href={tab.href} aria-current={active === tab.key ? 'page' : undefined}>{tab.label}</Link>)}
    </nav>
  </section>;
}
