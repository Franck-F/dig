import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { auth } from '@/auth';
import { breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo/jsonld';
import { prisma } from '@/lib/prisma';

import { getCommunityViewer } from '../_components/viewer';
import JoinChannelButton from '../_components/JoinChannelButton';
import CommunityChannelIcon, { communityChannelColor } from '../_components/CommunityChannelIcon';

export const dynamic = 'force-dynamic';
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('community.channels');
  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
  };
}

export default async function ChannelsDirectoryPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login?next=/community/channels');

  const t = await getTranslations('community.channels');
  const viewer = await getCommunityViewer();

  const channels = await prisma.channel.findMany({
    where: { archivedAt: null },
    orderBy: [{ isDefault: 'desc' }, { position: 'asc' }, { name: 'asc' }],
    include: {
      _count: {
        select: {
          memberships: { where: { status: 'ACTIVE' } },
          posts: { where: { status: 'PUBLISHED' } },
        },
      },
    },
  });

  const myMemberships =
    viewer.kind === 'member'
      ? await prisma.channelMembership.findMany({
          where: {
            memberId: viewer.member.id,
            status: { in: ['ACTIVE', 'PENDING'] },
          },
          select: { channelId: true, status: true },
        })
      : [];

  const myMap = new Map(myMemberships.map((m) => [m.channelId, m.status]));
  const canAct = viewer.kind === 'member' && viewer.member.status === 'ACTIVE';
  // True when the viewer needs to claim a community profile before they can
  // join any channel (i.e. they're authenticated but have no `CommunityMember`).
  // The previous version disabled the button silently — clicking did nothing.
  const needsOnboarding = viewer.kind === 'logged-in-no-member';

  return (
    <>
      <script
        {...jsonLdScriptProps(
          breadcrumbJsonLd([
            { name: 'Accueil', url: '/' },
            { name: 'Communauté', url: '/community' },
            { name: t('metaTitle'), url: '/community/channels' },
          ]),
        )}
      />

      <section className="dz-section" style={{ paddingTop: 40 }}>
        <h1 className="dz-h1">
          {t('title')} <span>{t('titleHighlight')}</span>
        </h1>
        <p className="dz-body" style={{ fontSize: 17, marginTop: 14, maxWidth: 640 }}>
          {t('intro')}
        </p>
      </section>

      <section className="dz-section" style={{ paddingTop: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {channels.length === 0 ? (
          <div className="dz-card" style={{ padding: 40, textAlign: 'center' }}>
            <p className="dz-body">{t('empty')}</p>
          </div>
        ) : (
          (() => {
            // Split into "Mes groupes" (joined or pending) and "À découvrir"
            // (everything else). Channels stay sorted by isDefault → position
            // → name within each group.
            const joined = channels.filter((c) => myMap.has(c.id));
            const discover = channels.filter((c) => !myMap.has(c.id));
            return (
              <>
                {/* ── Mes groupes ─────────────────────────────────── */}
                <div className="dz-card" style={{ padding: 22 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 14,
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                      {t('myGroupsTitle')}
                    </h2>
                    {canAct && (
                      <Link href="/community/channels/new" className="dz-btn dz-btn-primary dz-btn-sm">
                        {t('createGroupCta')}
                      </Link>
                    )}
                  </div>
                  {joined.length === 0 ? (
                    <p className="dz-body" style={{ margin: 0 }}>
                      {t('myGroupsEmpty')}
                    </p>
                  ) : (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                        gap: 14,
                      }}
                    >
                      {joined.map((c) => {
                        const accent = communityChannelColor(c.slug);
                        const status = myMap.get(c.id) ?? null;
                        const initialState =
                          status === 'ACTIVE'
                            ? 'ACTIVE'
                            : status === 'PENDING'
                              ? 'PENDING'
                              : 'NONE';
                        return (
                          <article
                            key={c.id}
                            style={{
                              borderRadius: 14,
                              overflow: 'hidden',
                              border: '1px solid var(--surface-border)',
                              background: 'var(--surface-card)',
                            }}
                          >
                            {/* Solid cover band with type chip + overlapping
                                square # icon — matches the handoff. */}
                            <div
                              aria-hidden
                              style={{
                                height: 90,
                                background: accent,
                                position: 'relative',
                              }}
                            >
                              <span
                                style={{
                                  position: 'absolute',
                                  top: 10,
                                  right: 10,
                                  padding: '3px 9px',
                                  borderRadius: 999,
                                  background: 'var(--brand-violet-soft)',
                                  color: 'var(--brand-violet-action)',
                                  fontSize: 10,
                                  fontWeight: 700,
                                }}
                              >
                                {t(`typeLabels.${c.type}`)}
                              </span>
                              <div
                                style={{
                                  position: 'absolute',
                                  bottom: -22,
                                  left: 16,
                                  width: 50,
                                  height: 50,
                                  borderRadius: 14,
                                  background: 'var(--surface-card)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  color: communityChannelColor(c.slug),
                                  border: '3px solid var(--surface-card)',
                                  boxShadow: 'var(--shadow-sm)',
                                }}
                              >
                                <CommunityChannelIcon slug={c.slug} size={23} />
                              </div>
                            </div>
                            <div style={{ padding: '28px 16px 16px' }}>
                              <Link
                                href={`/community/c/${c.slug}`}
                                style={{
                                  fontSize: 14,
                                  fontWeight: 700,
                                  color: 'var(--ink)',
                                  textDecoration: 'none',
                                }}
                              >
                                {c.name}
                              </Link>
                              {c.description && (
                                <div
                                  className="dz-small"
                                  style={{
                                    fontSize: 11,
                                    marginTop: 2,
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                  }}
                                >
                                  {c.description}
                                </div>
                              )}
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  marginTop: 12,
                                  flexWrap: 'wrap',
                                  gap: 8,
                                }}
                              >
                                <span className="dz-small" style={{ fontSize: 11 }}>
                                  {t('membersCount', { count: c._count.memberships })} · {t('postsCount', { count: c._count.posts })}
                                </span>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <Link
                                    href={`/community/c/${c.slug}`}
                                    className="dz-btn dz-btn-ghost dz-btn-sm"
                                  >
                                    {t('viewCta')}
                                  </Link>
                                  <JoinChannelButton
                                    slug={c.slug}
                                    type={c.type}
                                    initialState={initialState}
                                    canAct={canAct}
                                  />
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ── À découvrir ────────────────────────────────── */}
                {discover.length > 0 && (
                  <div className="dz-card" style={{ padding: 22 }}>
                    <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 700 }}>
                      {t('discoverTitle')}
                    </h2>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                        gap: 12,
                      }}
                    >
                      {discover.map((c) => {
                        const initialState =
                          c.type === 'PRIVATE' ? 'INVITE_ONLY' : 'NONE';
                        const accent = communityChannelColor(c.slug);
                        return (
                          <article
                            key={c.id}
                            style={{
                              padding: 16,
                              borderRadius: 14,
                              background: 'var(--surface-panel)',
                              border: '1px solid var(--surface-border)',
                              textAlign: 'center',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 8,
                            }}
                          >
                            <div
                              aria-hidden
                              style={{
                                width: 52,
                                height: 52,
                                margin: '0 auto',
                                borderRadius: 14,
                                background: 'var(--brand-violet-soft)',
                                color: accent,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <CommunityChannelIcon slug={c.slug} size={24} />
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)' }}>
                              {c.name}
                            </div>
                            {c.description && (
                              <div
                                className="dz-small"
                                style={{
                                  fontSize: 11,
                                  minHeight: 30,
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }}
                              >
                                {c.description}
                              </div>
                            )}
                            <div className="dz-small" style={{ fontSize: 11 }}>
                              {t('membersCount', { count: c._count.memberships })}
                            </div>
                            <div style={{ marginTop: 'auto' }}>
                              {needsOnboarding ? (
                                <Link
                                  href={`/community/onboarding?next=${encodeURIComponent('/community/channels')}`}
                                  className="dz-btn dz-btn-primary dz-btn-sm"
                                  style={{ width: '100%' }}
                                >
                                  {t('joinCommunityCta')}
                                </Link>
                              ) : (
                                <JoinChannelButton
                                  slug={c.slug}
                                  type={c.type}
                                  initialState={initialState}
                                  canAct={canAct}
                                />
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            );
          })()
        )}
      </section>
    </>
  );
}
