import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, ChevronRight, GraduationCap, MapPin, Pencil, ShieldCheck, UserRound, Wrench } from 'lucide-react';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getDpoEmail } from '@/lib/contact';
import { getCurrentRoleProfile } from '@/lib/mentora/current-profile';
import TwoFactorCard from '@/app/community/settings/_components/TwoFactorCard';
import DataPortabilityPanel from '@/app/community/settings/_components/DataPortabilityPanel';
import DangerZone from '@/app/community/settings/_components/DangerZone';
import EducationManager from './EducationManager';
import styles from './settings.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Paramètres · Mentora' };

type Section = 'overview' | 'personal' | 'skills' | 'education' | 'saved' | 'security';
const sectionLinks: { id: Section; label: string; icon: typeof UserRound }[] = [
  { id: 'personal', label: 'Informations personnelles', icon: UserRound },
  { id: 'skills', label: 'Compétences', icon: Wrench },
  { id: 'education', label: 'Formation', icon: GraduationCap },
  { id: 'saved', label: 'Mentors enregistrés', icon: BookOpen },
  { id: 'security', label: 'Sécurité et compte', icon: ShieldCheck },
];

export default async function MentoraSettingsPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/mentora/dashboard/settings');
  const { section: rawSection } = await searchParams;
  const section: Section = sectionLinks.some((item) => item.id === rawSection) ? rawSection as Section : 'overview';
  const [profile, savedRows, account] = await Promise.all([
    getCurrentRoleProfile(session.user.id),
    prisma.savedMentor.findMany({
      where: { userId: session.user.id, mentorProfile: { status: 'ACTIVE' } }, orderBy: { createdAt: 'desc' }, take: 8,
      include: { mentorProfile: { include: { user: { select: { name: true, firstName: true, lastName: true } }, skills: { include: { skill: { select: { name: true } } }, take: 3 } } } },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        role: true,
        totpEnabledAt: true,
        totpBackupCodeHashes: true,
        communityMember: { select: { isModerator: true } },
      },
    }),
  ]);
  if (profile.kind === 'guest' || !account) redirect('/login?next=/mentora/dashboard/settings');
  const mentor = profile.mentorProfile;
  const mentee = profile.menteeProfile;
  const education = mentor ? await prisma.mentorEducation.findMany({ where: { mentorProfileId: mentor.id }, orderBy: [{ isCurrent: 'desc' }, { startYear: 'desc' }] }) : [];
  const displayName = [profile.user.firstName, profile.user.lastName].filter(Boolean).join(' ') || profile.user.name || profile.user.email;
  const photo = mentor?.photoUrl || mentee?.photoUrl || profile.user.image;
  const headline = mentor?.headline || (mentee ? 'Mentoré·e Mentora' : 'Votre espace Mentora');
  const location = mentor?.location || mentee?.location;
  const subsection = section === 'overview' ? null : sectionLinks.find((item) => item.id === section)!;

  return <main className={styles.page}>
    <section className={styles.profileBanner}>
      <div className={styles.identity}>
        {photo ? <Image className={styles.avatar} src={photo} alt="" width={76} height={76} unoptimized /> : <span className={styles.avatarFallback}>{displayName.slice(0, 1).toUpperCase()}</span>}
        <div><p className={styles.role}>{mentor ? 'MENTOR' : 'MENTORÉ·E'}</p><h1>{displayName}</h1><p className={styles.headline}>{headline}</p>{location && <span className={styles.location}><MapPin size={13} />{location}</span>}</div>
      </div>
      <Link className={styles.editButton} href="/mentora/dashboard/profile/edit"><Pencil size={15} /> Modifier le profil</Link>
      <nav className={styles.topTabs} aria-label="Espace Mentora">
        <Link aria-current={section === 'overview' ? 'page' : undefined} href="/mentora/dashboard/settings">Vue d’ensemble</Link>
        <Link href="/mentora/dashboard/learning">Apprentissage</Link>
        <Link href="/mentora/dashboard/sessions">Sessions</Link>
        <Link href="/mentora/dashboard/help">Aide et support</Link>
      </nav>
    </section>

    <div className={styles.body}>
      <nav className={styles.sectionNav} aria-label="Paramètres du profil">
        {sectionLinks.map(({ id, label, icon: Icon }) => <Link key={id} href={`/mentora/dashboard/settings?section=${id}`} aria-current={section === id ? 'page' : undefined}><Icon size={16} /><span>{label}</span><ChevronRight size={14} /></Link>)}
      </nav>

      <div className={styles.content}>
        <div className={styles.contentHeading}><div><p>PARAMÈTRES DU PROFIL</p><h2>{subsection?.label ?? 'Vue d’ensemble'}</h2></div><Link href="/mentora/dashboard/profile/edit">Modifier le profil <ArrowRight size={15} /></Link></div>

        {(section === 'overview' || section === 'personal') && <section className={styles.panel}>
          <div className={styles.panelHeading}><span><UserRound size={17} /></span><div><h3>Informations personnelles</h3><p>Les informations associées à votre compte Mentora.</p></div></div>
          <dl className={styles.infoList}><div><dt>Nom</dt><dd>{displayName}</dd></div><div><dt>Email</dt><dd>{profile.user.email}</dd></div>{location && <div><dt>Adresse</dt><dd>{location}</dd></div>}{mentor && <><div><dt>Fuseau horaire</dt><dd>{mentor.timezone}</dd></div><div><dt>Langues</dt><dd>{mentor.languages.length ? mentor.languages.join(', ') : 'À renseigner'}</dd></div></>}{mentee && <div><dt>Fuseau horaire</dt><dd>{mentee.timezone}</dd></div>}</dl>
          <Link className={styles.panelLink} href="/mentora/dashboard/profile/edit">Modifier mes informations <ArrowRight size={14} /></Link>
        </section>}

        {(section === 'overview' || section === 'skills') && <section className={styles.panel}>
          <div className={styles.panelHeading}><span><Wrench size={17} /></span><div><h3>Compétences</h3><p>{mentor ? 'Les compétences affichées sur votre profil mentor.' : 'Vos sujets de mentorat et objectifs de progression.'}</p></div></div>
          <div className={styles.chips}>{mentor?.skills.length ? mentor.skills.map((row) => <span key={row.id}>{row.skill.name}<small>{row.level === 'EXPERT' ? 'Expert' : row.level === 'ADVANCED' ? 'Avancé' : row.level === 'BEGINNER' ? 'Débutant' : 'Intermédiaire'}</small></span>) : mentee?.goalSkills.length ? mentee.goalSkills.map((row) => <span key={row.id}>{row.skill.name}<small>Objectif</small></span>) : <p className={styles.emptyText}>Aucune compétence renseignée pour le moment.</p>}</div>
          <Link className={styles.panelLink} href="/mentora/dashboard/profile/edit">Gérer mes compétences <ArrowRight size={14} /></Link>
        </section>}

        {(section === 'overview' || section === 'education') && <section className={styles.panel}>
          <div className={styles.panelHeading}><span><GraduationCap size={17} /></span><div><h3>Formation</h3><p>Votre parcours académique et vos certifications.</p></div></div>
          {mentor ? <EducationManager entries={education} /> : <div className={styles.educationEmpty}><GraduationCap size={20} /><div><strong>Formation</strong><p>Cette section est disponible dans les paramètres du profil mentor.</p></div><Link href="/mentora/dashboard/profile/edit">Compléter mon profil <ArrowRight size={14} /></Link></div>}
        </section>}

        {(section === 'overview' || section === 'saved') && <section className={styles.panel}>
          <div className={styles.panelHeading}><span><BookOpen size={17} /></span><div><h3>Mentors enregistrés</h3><p>Retrouvez les profils que vous souhaitez consulter plus tard.</p></div></div>
          {savedRows.length ? <div className={styles.savedList}>{savedRows.map(({ mentorProfile: item }) => { const name = item.user.name || [item.user.firstName, item.user.lastName].filter(Boolean).join(' ') || 'Mentor'; return <Link key={item.id} href={`/mentora/${item.userId}`} className={styles.savedRow}><span className={styles.savedAvatar}>{item.photoUrl ? <Image src={item.photoUrl} alt="" width={42} height={42} unoptimized /> : name.slice(0, 1)}</span><span><strong>{name}</strong><small>{item.headline}</small><small>{item.skills.map((skill) => skill.skill.name).join(' · ')}</small></span><ArrowRight size={15} /></Link>; })}</div> : <div className={styles.educationEmpty}><BookOpen size={20} /><div><strong>Aucun mentor enregistré</strong><p>Enregistrez un profil depuis Explorer pour le retrouver ici.</p></div><Link href="/mentora/discover">Explorer les mentors <ArrowRight size={14} /></Link></div>}
          <Link className={styles.panelLink} href="/mentora/dashboard/saved">Voir tous les mentors enregistrés <ArrowRight size={14} /></Link>
        </section>}

        {section === 'overview' && <section className={styles.securityStrip}><span><ShieldCheck size={18} /></span><div><h3>Sécurité du compte</h3><p>Authentification à deux facteurs, export et gestion des données.</p></div><Link href="/mentora/dashboard/settings?section=security">Gérer la sécurité <ArrowRight size={14} /></Link></section>}

        {section === 'security' && <section className={styles.securityContent} aria-label="Sécurité et compte">
          <div className={styles.securityIntro}>
            <span><ShieldCheck size={18} /></span>
            <div><h3>Protégez et gérez votre compte</h3><p>Gérez la connexion à votre compte et les données associées à votre espace Mentora.</p></div>
          </div>
          <TwoFactorCard
            enabled={Boolean(account.totpEnabledAt)}
            totpEnabledAtIso={account.totpEnabledAt?.toISOString() ?? null}
            backupCodesRemaining={account.totpBackupCodeHashes.length}
            isPrivileged={account.role === 'ADMIN' || Boolean(account.communityMember?.isModerator) || mentor?.status === 'ACTIVE'}
            privilegedReason={account.role === 'ADMIN' ? 'admin' : account.communityMember?.isModerator ? 'moderator' : mentor?.status === 'ACTIVE' ? 'mentor' : null}
            dpoEmail={getDpoEmail()}
          />
          <DataPortabilityPanel />
          <DangerZone dpoEmail={getDpoEmail()} />
        </section>}
      </div>
    </div>
  </main>;
}
