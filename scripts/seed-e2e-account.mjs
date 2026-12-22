import { PrismaClient, UserRole } from '@prisma/client';
import { hash } from 'bcryptjs';
import { assertTestDatabaseUrl } from '../src/test-setup/test-db-url.mjs';

const databaseUrl = process.env.DATABASE_URL_TEST;
assertTestDatabaseUrl(databaseUrl, {
  env: { ...process.env, DATABASE_URL: undefined, DIRECT_URL: undefined },
});

const email = process.env.E2E_TEST_EMAIL ?? 'e2e.mentee@digizelle.test';
const password = process.env.E2E_TEST_PASSWORD;
if (!email.endsWith('@digizelle.test')) {
  throw new Error('E2E_TEST_EMAIL must use the reserved @digizelle.test domain');
}
if (!password || password.length < 12) {
  throw new Error('Set E2E_TEST_PASSWORD to a test-only password of at least 12 characters');
}

process.env.DATABASE_URL = databaseUrl;
process.env.DIRECT_URL = databaseUrl;

const prisma = new PrismaClient();
try {
  const passwordHash = await hash(password, 10);
  const upsertUser = (userEmail, firstName, lastName, role = UserRole.STUDENT) =>
    prisma.user.upsert({
      where: { email: userEmail },
      update: {
        firstName,
        lastName,
        name: `${firstName} ${lastName}`,
        passwordHash,
        emailVerified: new Date(),
        role,
        roleConfirmed: true,
        mentoraEnabled: true,
        communityEnabled: false,
        deletedAt: null,
      },
      create: {
        email: userEmail,
        firstName,
        lastName,
        name: `${firstName} ${lastName}`,
        passwordHash,
        emailVerified: new Date(),
        role,
        roleConfirmed: true,
        mentoraEnabled: true,
        communityEnabled: false,
      },
      select: { id: true },
    });

  await upsertUser(email, 'Compte', 'E2E');
  const mentorUserId = 'e2e-mentor-user-1';
  await prisma.user.upsert({
    where: { email: 'e2e.mentor@digizelle.test' },
    update: {
      id: mentorUserId,
      firstName: 'Mentor',
      lastName: 'E2E',
      name: 'Mentor E2E',
      passwordHash,
      emailVerified: new Date(),
      role: UserRole.MENTOR,
      roleConfirmed: true,
      mentoraEnabled: true,
      communityEnabled: false,
      deletedAt: null,
    },
    create: {
      id: mentorUserId,
      email: 'e2e.mentor@digizelle.test',
      firstName: 'Mentor',
      lastName: 'E2E',
      name: 'Mentor E2E',
      passwordHash,
      emailVerified: new Date(),
      role: UserRole.MENTOR,
      roleConfirmed: true,
      mentoraEnabled: true,
      communityEnabled: false,
    },
  });
  const mentor = await prisma.mentorProfile.upsert({
    where: { userId: mentorUserId },
    update: {
      headline: 'Mentor synthétique pour les tests E2E',
      bio: 'Profil local utilisé uniquement pour vérifier les demandes de mentorat.',
      yearsExperience: 5,
      timezone: 'Europe/Paris',
      location: 'Paris',
      languages: ['fr'],
      supportedFormats: ['REMOTE'],
      isAcceptingMentees: true,
      maxConcurrentMentees: 5,
      status: 'ACTIVE',
      publishedAt: new Date(),
      deletedAt: null,
    },
    create: {
      id: 'e2e-mentor-profile-1',
      userId: mentorUserId,
      headline: 'Mentor synthétique pour les tests E2E',
      bio: 'Profil local utilisé uniquement pour vérifier les demandes de mentorat.',
      yearsExperience: 5,
      timezone: 'Europe/Paris',
      location: 'Paris',
      languages: ['fr'],
      supportedFormats: ['REMOTE'],
      isAcceptingMentees: true,
      maxConcurrentMentees: 5,
      status: 'ACTIVE',
      publishedAt: new Date(),
    },
    select: { id: true },
  });
  const skill = await prisma.skill.upsert({
    where: { slug: 'e2e-mentorat' },
    update: { name: 'Compétence E2E', category: 'TECHNICAL', aliases: [] },
    create: { name: 'Compétence E2E', slug: 'e2e-mentorat', category: 'TECHNICAL', aliases: [] },
    select: { id: true },
  });
  await prisma.mentorSkill.upsert({
    where: { mentorProfileId_skillId: { mentorProfileId: mentor.id, skillId: skill.id } },
    update: { isFeatured: true },
    create: { mentorProfileId: mentor.id, skillId: skill.id, isFeatured: true },
  });

  const requestMentees = [];
  for (const suffix of ['desktop', 'mobile']) {
    const requestUser = await upsertUser(`e2e.mentee.${suffix}@digizelle.test`, 'Mentee', suffix);
    const profile = await prisma.menteeProfile.upsert({
      where: { userId: requestUser.id },
      update: {
        goals: 'Progresser grâce au parcours de test E2E.',
        level: 'BEGINNER',
        languages: ['fr'],
        timezone: 'Europe/Paris',
        location: 'Paris',
        currentChallenges: 'Valider une demande de mentorat locale.',
        preferredFormat: 'REMOTE',
        discoveredVia: 'SEARCH',
        deletedAt: null,
      },
      create: {
        userId: requestUser.id,
        goals: 'Progresser grâce au parcours de test E2E.',
        level: 'BEGINNER',
        languages: ['fr'],
        timezone: 'Europe/Paris',
        location: 'Paris',
        currentChallenges: 'Valider une demande de mentorat locale.',
        preferredFormat: 'REMOTE',
        discoveredVia: 'SEARCH',
      },
      select: { id: true },
    });
    requestMentees.push(profile.id);
  }

  await prisma.mentorshipRequest.deleteMany({
    where: { fromMenteeId: { in: requestMentees }, toMentorId: mentor.id },
  });
  console.log(`E2E accounts and local mentor scenario ready; account: ${email}`);
} finally {
  await prisma.$disconnect();
}
