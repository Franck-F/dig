import Image from 'next/image';
import Link from 'next/link';
import { BadgeCheck, Star } from '@/components/icons';
import { getTranslations } from 'next-intl/server';
import type { MentorCardData } from '@/lib/actions/mentora/discovery';
import SaveMentorButton from './SaveMentorButton';
import styles from './MentorDirectoryCard.module.css';

export default async function MentorDirectoryCard({ mentor, initialSaved = false, showSave = true }: { mentor: MentorCardData; initialSaved?: boolean; showSave?: boolean }) {
  const t = await getTranslations('mentora.dashboard.home.design.card');
  const name = mentor.name || 'Mentor';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase()).filter(Boolean).join('') || 'M';
  return <article className={styles.card}>
    <div className={styles.photoLink}>
      <Link href={`/mentora/${mentor.userId}`} className={styles.photoAnchor} aria-label={`Voir le profil de ${name}`}>
        {mentor.photoUrl ? <Image className={styles.photo} src={mentor.photoUrl} alt="" width={420} height={260} /> : <span className={styles.placeholder} aria-hidden="true">{initials}</span>}
        <span className={styles.available}>{mentor.isAvailable ? t('available') : t('unavailable')}</span>
      </Link>
      {showSave && <SaveMentorButton mentorProfileId={mentor.mentorProfileId} initialSaved={initialSaved} labels={{ save: t('save'), remove: t('remove') }} />}
    </div>
    <Link href={`/mentora/${mentor.userId}`} className={styles.body}>
      <div className={styles.heading}><div><h3>{name}</h3><p>{mentor.headline}</p></div><BadgeCheck className={styles.verified} size={19} aria-label={t('verified')} /></div>
      <div className={styles.rating}><Star size={14} fill="currentColor" /><strong>{mentor.averageRating === null ? t('new') : mentor.averageRating.toFixed(1)}</strong><span>({mentor.reviewCount} {t('reviews')})</span></div>
      <div className={styles.skills}>{mentor.topSkills.slice(0, 3).map((skill) => <span key={skill.id}>{skill.name}</span>)}</div>
      <div className={styles.stats}><span><strong>{mentor.yearsExperience} {t('years')}</strong><small>{t('experience')}</small></span><span><strong>{mentor.completedSessions}</strong><small>{t('sessions')}</small></span></div>
    </Link>
  </article>;
}
