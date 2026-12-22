import { PrismaClient } from '@prisma/client';
import {
  deleteStoredAsset,
  uploadDataUriAsset,
  type UploadSurface,
} from '../src/lib/storage/upload-data-uri';
import { isStorageConfigured } from '../src/lib/storage/supabase';

const STAGING_PROJECT_REF = 'exaytqgitcfjvthycylf';
const args = new Set(process.argv.slice(2));
const projectArg = process.argv.find((arg) => arg.startsWith('--confirm-project-ref='))?.split('=')[1];
const limitArg = Number(process.argv.find((arg) => arg.startsWith('--limit='))?.split('=')[1] ?? '500');
const apply = args.has('--apply');
const confirmProduction = args.has('--confirm-production');

if (args.has('--help')) {
  console.log(
    'Usage: npx tsx scripts/migrate-photos.ts [--limit=500] [--apply --confirm-project-ref=<ref>] [--confirm-production]',
  );
  process.exit(0);
}
if (!Number.isInteger(limitArg) || limitArg < 1 || limitArg > 5000) {
  throw new Error('--limit must be an integer from 1 to 5000');
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL must be set explicitly; .env is not used as a target selector.');

function assertApplyTarget() {
  if (!projectArg) throw new Error('--apply requires --confirm-project-ref=<Supabase project ref>');
  if (!process.env.SUPABASE_URL) throw new Error('SUPABASE_URL must be set explicitly for --apply');
  const projectUrl = new URL(process.env.SUPABASE_URL);
  const databaseUrl = new URL(process.env.DATABASE_URL!);
  const urlRef = projectUrl.hostname.split('.')[0];
  const connectionIdentity = `${databaseUrl.hostname} ${decodeURIComponent(databaseUrl.username)}`;
  if (urlRef !== projectArg || !connectionIdentity.includes(projectArg)) {
    throw new Error('Confirmed Supabase ref does not match both database and Storage targets');
  }
  if (projectArg !== STAGING_PROJECT_REF && !confirmProduction) {
    throw new Error('Non-staging writes also require --confirm-production');
  }
}
if (apply) assertApplyTarget();

type AssetKind = 'userAvatar' | 'mentorPhoto' | 'menteePhoto' | 'communityAvatar' | 'challengeCover' | 'postAttachment';
type Summary = Record<AssetKind, { candidates: number; migrated: number; invalid: number; failed: number }>;
const kinds: AssetKind[] = ['userAvatar', 'mentorPhoto', 'menteePhoto', 'communityAvatar', 'challengeCover', 'postAttachment'];
const summary = Object.fromEntries(kinds.map((kind) => [kind, { candidates: 0, migrated: 0, invalid: 0, failed: 0 }])) as Summary;
const prisma = new PrismaClient();
let processed = 0;

function surfaceFor(kind: AssetKind): UploadSurface {
  if (kind === 'mentorPhoto') return 'mentorPhoto';
  if (kind === 'challengeCover') return 'challengeCover';
  if (kind === 'postAttachment') return 'postAttachment';
  return 'avatar';
}

async function upload(kind: AssetKind, userId: string, uri: string) {
  if (processed >= limitArg) return null;
  processed += 1;
  summary[kind].candidates += 1;
  if (!apply) return { url: uri, bucket: undefined as undefined, key: undefined as undefined };

  const result = await uploadDataUriAsset({ uri, surface: surfaceFor(kind), userId });
  if (result.kind === 'invalid') {
    summary[kind].invalid += 1;
    return null;
  }
  if (result.kind !== 'stored') throw new Error('Storage is not configured; refusing to replace a legacy data URI');

  const response = await fetch(result.url, { method: 'GET', cache: 'no-store' });
  if (!response.ok) {
    await response.body?.cancel();
    await deleteStoredAsset({ bucket: result.bucket, key: result.key });
    throw new Error(`Uploaded asset verification failed (${response.status})`);
  }
  await response.body?.cancel();
  return { url: result.url, bucket: result.bucket, key: result.key };
}

async function migrateField(input: {
  kind: Exclude<AssetKind, 'postAttachment'>;
  userId: string;
  uri: string;
  update: (url: string) => Promise<number>;
}) {
  try {
    const stored = await upload(input.kind, input.userId, input.uri);
    if (!stored || !apply) return;
    const changed = await input.update(stored.url);
    if (changed !== 1) {
      await deleteStoredAsset({ bucket: stored.bucket!, key: stored.key! });
      summary[input.kind].failed += 1;
      return;
    }
    summary[input.kind].migrated += 1;
  } catch (error) {
    summary[input.kind].failed += 1;
    console.error(`[photo-migration] ${input.kind} failed`, error instanceof Error ? error.message : 'unknown error');
  }
}

async function main() {
  for (const row of await prisma.user.findMany({
    where: { image: { startsWith: 'data:image/' } }, select: { id: true, image: true }, take: limitArg,
  })) {
    if (processed >= limitArg) break;
    await migrateField({
      kind: 'userAvatar', userId: row.id, uri: row.image!,
      update: async (image) => (await prisma.user.updateMany({ where: { id: row.id, image: row.image }, data: { image } })).count,
    });
  }

  for (const row of await prisma.mentorProfile.findMany({
    where: { photoUrl: { startsWith: 'data:image/' } }, select: { id: true, userId: true, photoUrl: true }, take: limitArg,
  })) {
    if (processed >= limitArg) break;
    await migrateField({
      kind: 'mentorPhoto', userId: row.userId, uri: row.photoUrl!,
      update: async (photoUrl) => (await prisma.mentorProfile.updateMany({ where: { id: row.id, photoUrl: row.photoUrl }, data: { photoUrl } })).count,
    });
  }

  for (const row of await prisma.menteeProfile.findMany({
    where: { photoUrl: { startsWith: 'data:image/' } }, select: { id: true, userId: true, photoUrl: true }, take: limitArg,
  })) {
    if (processed >= limitArg) break;
    await migrateField({
      kind: 'menteePhoto', userId: row.userId, uri: row.photoUrl!,
      update: async (photoUrl) => (await prisma.menteeProfile.updateMany({ where: { id: row.id, photoUrl: row.photoUrl }, data: { photoUrl } })).count,
    });
  }

  for (const row of await prisma.communityMember.findMany({
    where: { avatarUrl: { startsWith: 'data:image/' } }, select: { id: true, userId: true, avatarUrl: true }, take: limitArg,
  })) {
    if (processed >= limitArg) break;
    await migrateField({
      kind: 'communityAvatar', userId: row.userId, uri: row.avatarUrl!,
      update: async (avatarUrl) => (await prisma.communityMember.updateMany({ where: { id: row.id, avatarUrl: row.avatarUrl }, data: { avatarUrl } })).count,
    });
  }

  for (const row of await prisma.challenge.findMany({
    where: { coverImageUrl: { startsWith: 'data:image/' } },
    select: { id: true, coverImageUrl: true, author: { select: { userId: true } } }, take: limitArg,
  })) {
    if (processed >= limitArg) break;
    if (!row.author?.userId) continue;
    await migrateField({
      kind: 'challengeCover', userId: row.author.userId, uri: row.coverImageUrl!,
      update: async (coverImageUrl) => (await prisma.challenge.updateMany({ where: { id: row.id, coverImageUrl: row.coverImageUrl }, data: { coverImageUrl } })).count,
    });
  }

  for (const row of await prisma.post.findMany({
    where: { attachmentUrls: { isEmpty: false } }, select: { id: true, attachmentUrls: true, author: { select: { userId: true } } }, take: limitArg,
  })) {
    if (processed >= limitArg) break;
    const next = [...row.attachmentUrls];
    const uploaded: Array<{ bucket: 'post-attachments'; key: string }> = [];
    let changed = false;
    for (let index = 0; index < next.length && processed < limitArg; index += 1) {
      const uri = next[index];
      if (!uri.startsWith('data:image/')) continue;
      try {
        const stored = await upload('postAttachment', row.author.userId, uri);
        if (!stored || !apply) continue;
        next[index] = stored.url;
        uploaded.push({ bucket: 'post-attachments', key: stored.key! });
        changed = true;
      } catch (error) {
        summary.postAttachment.failed += 1;
        console.error('[photo-migration] postAttachment failed', error instanceof Error ? error.message : 'unknown error');
      }
    }
    if (!apply || !changed) continue;
    const updated = await prisma.$executeRaw`
      UPDATE "Post"
      SET "attachmentUrls" = ${next}::text[], "updatedAt" = NOW()
      WHERE "id" = ${row.id} AND "attachmentUrls" = ${row.attachmentUrls}::text[]
    `;
    if (updated !== 1) {
      for (const object of uploaded) await deleteStoredAsset(object);
      summary.postAttachment.failed += uploaded.length;
    } else {
      summary.postAttachment.migrated += uploaded.length;
    }
  }

  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', limit: limitArg, processed, summary }));
}

async function run() {
  try {
    if (apply && !isStorageConfigured()) throw new Error('Supabase Storage must be configured for --apply');
    await main();
  } finally {
    await prisma.$disconnect();
  }
}

void run();
