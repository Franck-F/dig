import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ArrowRight, BookmarkCheck, BookOpenText } from '@/components/icons';

import { breadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo/jsonld';
import { prisma } from '@/lib/prisma';

import PostCard, { type PostCardData } from '../_components/PostCard';
import { getCommunityViewer } from '../_components/viewer';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('community.bookmarks');
  return { title: t('metaTitle') };
}

function bodyExcerpt(raw: string, max = 240): string {
  const flat = raw.replace(/[`*_>#~]+/g, '').replace(/\n+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

export default async function BookmarksPage() {
  const t = await getTranslations('community.bookmarks');
  const viewer = await getCommunityViewer();

  if (viewer.kind === 'guest') {
    redirect('/login?next=/community/bookmarks');
  }
  if (viewer.kind === 'logged-in-no-member') {
    redirect('/community/onboarding');
  }

  const bookmarks = await prisma.bookmark.findMany({
    where: { memberId: viewer.member.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      post: {
        include: {
          author: { select: { handle: true, displayName: true, avatarUrl: true } },
          channel: { select: { slug: true, name: true, emoji: true, coverColor: true } },
          hashtags: { select: { tag: true } },
        },
      },
    },
  });

  const cards: PostCardData[] = bookmarks
    .filter((b) => b.post.status === 'PUBLISHED')
    .map((b) => ({
      id: b.post.id,
      title: b.post.title,
      bodyExcerpt: bodyExcerpt(b.post.body),
      publishedAt: b.post.publishedAt,
      isPinned: b.post.isPinned,
      isLocked: b.post.isLocked,
      reactionCount: b.post.reactionCount,
      commentCount: b.post.commentCount,
      bookmarkCount: b.post.bookmarkCount,
      hashtags: b.post.hashtags.map((h) => h.tag),
      author: b.post.author,
      channel: b.post.channel,
    }));

  return (
    <>
      <script
        {...jsonLdScriptProps(
          breadcrumbJsonLd([
            { name: 'Accueil', url: '/' },
            { name: 'Communauté', url: '/community' },
            { name: t('metaTitle'), url: '/community/bookmarks' },
          ]),
        )}
      />

      <section className="dz-section dz-community-page" style={{ paddingTop: 22 }}>
        <header className="dz-community-page-heading">
          <div>
            <p className="dz-community-eyebrow"><BookmarkCheck size={15} aria-hidden /> Communauté · Votre sélection</p>
            <h1 className="dz-h1">Publications enregistrées</h1>
            <p className="dz-body">{t('intro')}</p>
          </div>
          <div className="dz-community-count"><BookOpenText size={17} aria-hidden /><strong>{cards.length}</strong><span>{cards.length === 1 ? 'publication' : 'publications'}</span></div>
        </header>
        {cards.length === 0 ? (
          <div className="dz-card dz-community-empty-help">
            <div className="dz-community-empty-icon"><BookmarkCheck size={22} aria-hidden /></div>
            <div><h2>Votre sélection commence ici</h2><p>{t('empty')}</p><p>Enregistrez une publication avec l’icône de signet pour la retrouver facilement.</p></div>
            <Link href="/community" className="dz-btn dz-btn-primary dz-btn-sm">Parcourir le fil <ArrowRight size={15} aria-hidden /></Link>
          </div>
        ) : (
          <div className="dz-community-bookmark-list">
            {cards.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
