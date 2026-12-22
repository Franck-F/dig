# Mentora allégé, version Entourage Pro : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** ramener l'espace connecté Mentora au niveau de simplicité du backoffice Entourage Pro. On supprime les pages redondantes et on ajoute l'accueil, la carte référent, l'annuaire enrichi et des formations avec suivi de progression.

**Architecture :**
- Une seule fonction pure `buildMentoraNav` remplace les trois listes de navigation dupliquées (dashboard, `[slug]`, discover).
- Les pages supprimées sont redirigées via une table `MENTORA_LEGACY_REDIRECTS` branchée dans `next.config.ts`.
- Les nouvelles règles métier vivent dans `src/lib/mentora/*` en fonctions pures testées avec `node:test` : badges, paramètres discover, référent, catalogue de formations.
- L'UI les consomme en server components.

**Tech Stack :** Next.js 16 (App Router, RSC), next-intl, Prisma 6 (PostgreSQL), `node:test` + `--experimental-strip-types`, AppShell maison.

**Spec :** décisions utilisateur du 2026-10-23, résumées dans la section Contexte ci-dessous, et audit du backoffice Entourage Pro (compte candidat) réalisé le même jour.

## Contexte (décisions verrouillées)

Côté Entourage Pro, on a observé :
- **Navigation** : 5 entrées (Accueil, Réseau d'entraide, Groupes, Événements, Ressources). La cloche, la messagerie et le menu compte (Mon profil, Se déconnecter) sont en haut à droite.
- **Accueil** :
  - carte profil avec la complétion en %, la présentation et le CV ;
  - 3 coachs recommandés avec des badges (« Super engagé », « Très réactif », « Profil complémentaire ») et une infobulle « Comment ça marche ? » ;
  - carte « Votre contact » (référent avec nom, rôle et email) ;
  - bloc « Pour aller plus loin » (événements, réseau, charte) ;
  - derniers messages ;
  - guides.
- **Annuaire** : filtres département, type d'aide, secteur, type de contact, disponibilité et badge. Tri par pertinence ou par dernière connexion.
- **Ressources > Formations** : des modules de 2 à 5 minutes avec « Votre progression X % complété » et un bouton « Revoir ».

Décisions de l'utilisateur :
- **Supprimer** : Agenda (fusionné dans Sessions), Feedbacks, Activity, Objectifs en entrée de menu, Notifications et Disponibilités du menu, et tout ce qui peut l'être. La page hub `/mentora/dashboard/profile` entre dans ce dernier cas : son contenu chevauche le nouvel Accueil.
- **Ajouter** : l'Accueil style Entourage, la carte référent Digizelle, l'annuaire enrichi et les formations à progression.
- **Navigation** : on garde la sidebar AppShell, allégée à 7 entrées maximum, Paramètres compris.

## Global Constraints

- Branche de travail `feat/mentora-slim`, créée depuis `main`. Ne pas partir de `feat/site-analytics`.
- Toute la copie UI passe par next-intl, dans `messages/fr.json` et `messages/en.json`. On ajoute les clés dans les deux fichiers.
- Les tests unitaires utilisent `node:test` + `assert/strict`. Ils vivent dans `src/lib/mentora/__tests__/*.test.ts` et importent avec une extension `.ts` explicite. Commande : `npm test`.
- Les fichiers `src/lib/mentora/*.ts` testés n'importent ni `.tsx` ni `@/`. Ils utilisent des imports relatifs, sinon le loader de test échoue.
- Une route supprimée ne doit jamais renvoyer 404 : elle passe par une redirection permanente (`permanent: true`).
- Les nouvelles données personnelles (complétion de formation) sont supprimées en cascade avec le `User`. On les ajoute à l'export RGPD s'il existe un agrégateur central dans `src/lib/rgpd`.
- Pas de nouvelle dépendance npm.
- Le serveur de dev Digizelle tourne sur `--port 3100`, parce que le port 3000 est occupé par AuditIQ.
- Couleurs de marque : `#7301FF` (violet) et `#A34BF5` (mauve). On reprend les primitives existantes (`dz-card`, `StatusPill`, `WhyMatchTooltip`).

## Review Focus

1. **Anciens liens et favoris** : `/mentora/dashboard/{agenda,feedbacks,activity,goals,availability,profile}`, liens d'emails et `hrefForNotif` doivent tous rediriger vers une page vivante. Ça se teste dans la Task 2 (`legacy-redirects.test.ts`) et avec un grep de sortie à zéro.
2. **Rôle `none`, avec et sans admin** : la sidebar reste cohérente (pas d'entrée vers une page réservée aux mentors). Testé en Task 1.
3. **Slug de formation inconnu ou trafiqué** envoyé à l'action : refus, sans écriture en base. Testé en Task 6 (`isKnownTrainingSlug`).
4. **URL discover avec des paramètres invalides** (`sort=foo`, `category=xyz`, `page=-3`, `reactive=maybe`) : on retombe sur les valeurs par défaut sans erreur. Testé en Task 5.
5. **Mentor tout neuf** (0 session, 0 mentorat, aucun score) : aucun badge, et rien ne plante sur la carte. Testé en Task 4.

---

### Task 0 : Branche

- [ ] **Step 1 :** `git switch main && git pull --ff-only && git switch -c feat/mentora-slim`
- [ ] **Step 2 :** `npm test`. Attendu : tout est vert, c'est la référence de départ.

---

### Task 1 : Navigation unifiée `buildMentoraNav`

**Files :**
- Create : `src/lib/mentora/nav.ts`
- Test : `src/lib/mentora/__tests__/nav.test.ts`
- Modify : `src/app/mentora/dashboard/layout.tsx:127-189`, `src/app/mentora/[slug]/layout.tsx:95-118`, `src/app/mentora/discover/layout.tsx` (bloc `nav`)
- Delete : `src/app/mentora/dashboard/_components/DashboardSidebar.tsx` (code mort, importé nulle part)
- Modify : `messages/fr.json`, `messages/en.json` (`app.shell.nav`)
- Modify : `package.json` (script `test`, si le glob ne couvre pas déjà le nouveau fichier ; il le couvre via `src/lib/mentora/__tests__/*.test.ts`)

**Interfaces :**
- Produces :
  ```ts
  export type MentoraNavItem = { href: string; label: string; icon: string; badge?: number | null; matchPrefix?: boolean }; // structurellement = AppShellNavItem
  export type MentoraNavKind = 'mentor' | 'mentee' | 'none';
  export type MentoraNavLabels = { home: string; discover: string; mentors: string; mentees: string; sessions: string; messages: string; resources: string; settings: string; becomeMentee: string; becomeMentor: string };
  export function buildMentoraNav(kind: MentoraNavKind, opts: { isAdmin: boolean; labels: MentoraNavLabels }): MentoraNavItem[];
  export const MENTORA_REMOVED_ROUTES: readonly string[]; // les 6 routes de la Task 2
  ```

Contenu exact, dans l'ordre :
- **mentee** : `/mentora/dashboard` (home), `/mentora/discover` (discover, prefix), `/mentora/dashboard/mentorships` (mentors, prefix), `/mentora/dashboard/sessions` (sessions, prefix), `/mentora/dashboard/messages` (messages, prefix), `/mentora/dashboard/resources` (resources, prefix), `/account/settings` (settings, prefix).
- **mentor** : home, `/mentora/dashboard/mentorships` (mentees), sessions, messages, resources, settings.
- **none + !isAdmin** : home, discover, `/mentora/onboarding` (becomeMentee), `/mentora/become-a-mentor` (becomeMentor), settings.
- **none + isAdmin** : la liste admin actuelle (`dashboard/layout.tsx:141-150`) sans l'entrée notifications. Les libellés admin restent codés en dur, comme aujourd'hui.

Aucune entrée Notifications : la cloche AppShell et son « Voir tout » suffisent. Aucune entrée « Mon profil » : on y accède par l'avatar, via `profileHref`.

- [ ] **Step 1 : écrire les tests qui échouent** dans `nav.test.ts` :
  - `mentee nav = 7 items, hrefs exacts dans l'ordre ci-dessus` (`assert.deepEqual(items.map(i => i.href), [...])`).
  - `mentor nav = 6 items, sans /mentora/discover`.
  - `aucune nav ne contient de route supprimée` : pour chaque kind × isAdmin, `items.every(i => !MENTORA_REMOVED_ROUTES.includes(i.href))`.
  - `aucune nav ne contient /mentora/dashboard/notifications ni /mentora/dashboard/availability`.
  - `none non-admin ne contient aucune route mentor-only` (`/mentora/dashboard/sessions` absent).
  - `toutes les navs font au plus 8 items`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL, `Cannot find module '../nav.ts'`.
- [ ] **Step 3 :** implémenter `buildMentoraNav` et `MENTORA_REMOVED_ROUTES` dans `src/lib/mentora/nav.ts`. Icônes : on reprend celles des layouts actuels.
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 : brancher les 3 layouts.**
  - Chaque layout construit `labels` à partir de `getTranslations('app.shell')`.
  - Il appelle `buildMentoraNav(kind, { isAdmin, labels })`.
  - Pour les mentorés, il injecte `badge: unreadMessages` sur l'item messages s'il en a un ; sinon on garde `null` comme aujourd'hui.
  - Clés i18n : ajouter `app.shell.nav.mentora.{home,discover,mentors,mentees,sessions,messages,resources,becomeMentee,becomeMentor}`.
    - FR : Accueil, Trouver un mentor, Mes mentors, Mes mentorées, Sessions, Messages, Ressources, Devenir mentorée, Devenir mentor.
    - EN : Home, Find a mentor, My mentors, My mentees, Sessions, Messages, Resources, Become a mentee, Become a mentor.
  - `settings` réutilise `nav.community.settings`.
- [ ] **Step 6 :** supprimer `DashboardSidebar.tsx`, puis lancer `npm run typecheck`. Attendu : 0 erreur.
- [ ] **Step 7 : commit** : `feat(mentora): unify and slim dashboard navigation`

---

### Task 2 : Suppression des pages et redirections

**Files :**
- Delete : `src/app/mentora/dashboard/activity/`, `feedbacks/`, `agenda/`, `goals/`, `profile/page.tsx` (le hub ; on garde `profile/edit/`)
- Create : `src/lib/mentora/legacy-redirects.ts`
- Test : `src/lib/mentora/__tests__/legacy-redirects.test.ts`
- Modify : `next.config.ts` (ajouter `async redirects()` dans `nextConfig`)
- Modify : `src/app/mentora/dashboard/layout.tsx` (`hrefForNotif` : aucune cible supprimée), `src/app/app/page.tsx`, `src/app/community/notifications/page.tsx` si elles pointent vers une route supprimée
- Modify : `messages/fr.json`, `messages/en.json` : retirer `mentora.dashboard.{agendaPage,feedbacksPage,goalsPage}` et `mentora.activity`, après avoir vérifié par grep qu'aucun autre fichier ne les utilise
- Modify : `PROJECT.md` (lignes 148, 166, 485 et les mentions des routes supprimées)

**Interfaces :**
- Consumes : `MENTORA_REMOVED_ROUTES` (Task 1). Le test vérifie que les deux listes sont identiques.
- Produces : `export const MENTORA_LEGACY_REDIRECTS: { source: string; destination: string; permanent: true }[]`

Table exacte :

| source | destination |
|---|---|
| `/mentora/dashboard/agenda` | `/mentora/dashboard/sessions` |
| `/mentora/dashboard/feedbacks` | `/mentora/dashboard` |
| `/mentora/dashboard/activity` | `/mentora/dashboard/notifications` |
| `/mentora/dashboard/goals` | `/mentora/dashboard/mentorships` |
| `/mentora/dashboard/availability` | `/mentora/dashboard/profile/edit#disponibilites` |
| `/mentora/dashboard/profile` | `/mentora/dashboard/profile/edit` |

Attention : `/mentora/dashboard/profile` doit matcher exactement, sans wildcard, pour ne pas capturer `/profile/edit`.

- [ ] **Step 1 : tests qui échouent** :
  - `chaque route de MENTORA_REMOVED_ROUTES a exactement une redirection` ;
  - `aucune destination n'est elle-même une route supprimée` ;
  - `toutes permanent === true` ;
  - `aucune source ne contient de wildcard`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL (module absent).
- [ ] **Step 3 :** implémenter `legacy-redirects.ts` et le brancher dans `next.config.ts` (`redirects: async () => MENTORA_LEGACY_REDIRECTS`).
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 :** supprimer les dossiers et le fichier listés.
  - Corriger les liens entrants : `SlotPicker.tsx:115` pointe vers `/mentora/dashboard/profile/edit#disponibilites`.
  - Retirer les clés i18n orphelines.
  - Mettre `PROJECT.md` à jour.
- [ ] **Step 6 : vérifier.** `git grep -nE "mentora/dashboard/(agenda|feedbacks|activity|goals|availability)\b|mentora/dashboard/profile['\"\`]" -- src e2e messages`. Attendu : seules `legacy-redirects.ts` et `nav.ts` sortent. Puis `npm run typecheck && npm run lint`. Attendu : 0 erreur.
- [ ] **Step 7 : commit** : `refactor(mentora): remove agenda, feedbacks, activity, goals and profile hub pages`

---

### Task 3 : Disponibilités intégrées aux paramètres du profil

**Files :**
- Move : `src/app/mentora/dashboard/availability/{AvailabilityEditor,ExceptionsList}.tsx` vers `src/app/mentora/dashboard/profile/edit/`
- Delete : `src/app/mentora/dashboard/availability/page.tsx`. Son chargement de données (règles et exceptions du mentor) part dans `profile/edit/page.tsx`.
- Modify : `src/app/mentora/dashboard/profile/edit/page.tsx` : pour `kind === 'mentor'` uniquement, ajouter une section `<section id="disponibilites">` sous le formulaire, qui rend les deux composants.
- Modify : `src/lib/actions/mentora/availability.ts:45,76,98,140` : `revalidatePath('/mentora/dashboard/profile/edit')`
- Modify : `src/auth.config.ts:73` (commentaire)

- [ ] **Step 1 :** déplacer les fichiers avec `git mv` et adapter les imports.
- [ ] **Step 2 :** `npm run typecheck`. Attendu : 0 erreur.
- [ ] **Step 3 : vérification manuelle** sur `npm run dev -- --port 3100`, avec un compte mentor de démo (`npm run seed:demo` si besoin) :
  - `/mentora/dashboard/availability` redirige vers la section Disponibilités de `profile/edit`.
  - Ajouter puis supprimer une règle fonctionne et la page se rafraîchit.
  - Un compte mentoré ne voit pas la section.
- [ ] **Step 4 : commit** : `refactor(mentora): move availability editor into profile settings`

---

### Task 4 : Badges mentor et disponibilité

**Files :**
- Create : `src/lib/mentora/badges.ts`
- Test : `src/lib/mentora/__tests__/badges.test.ts`
- Modify : `src/lib/actions/mentora/discovery.ts` (`MentorCardData` et les selects de `discoverMentors` + `recommendMentorsForMe`)
- Modify : `src/app/mentora/_components/MentorCard.tsx` (chips de badges et pastille « Disponible »)
- Modify : `messages/*.json` → `mentora.badges.{reactive,reactiveHint,engaged,engagedHint,complementary,complementaryHint,available,full}`
  - FR : « Très réactif·ve » / « Répond généralement en moins de 24 h », « Super engagé·e » / « Accompagne activement des mentoré·es », « Profil complémentaire » / « Son parcours correspond à votre projet », « Disponible », « Complet ».

**Interfaces :**
- Produces :
  ```ts
  export type MentorBadge = 'reactive' | 'engaged' | 'complementary';
  export function computeMentorBadges(i: { responseTime: 'WITHIN_HOUR'|'WITHIN_DAY'|'WITHIN_WEEK'|'WITHIN_MONTH'; completedSessions: number; activeMentorships: number; matchScore?: number | null }): MentorBadge[];
  export function isMentorAvailable(i: { isAcceptingMentees: boolean; activeMentorships: number; maxConcurrentMentees: number }): boolean;
  ```
  `MentorCardData` gagne `responseTime`, `completedSessions`, `activeMentorships`, `isAvailable: boolean` et `badges: MentorBadge[]`.

Règles :
- `reactive` si `responseTime` vaut `WITHIN_HOUR` ou `WITHIN_DAY`.
- `engaged` si `completedSessions >= 5` ou `activeMentorships >= 2`.
- `complementary` si `matchScore >= 70`. Le score est sur 0–100, cf. `matching.ts:261`.
- Ordre de sortie : `engaged`, `reactive`, `complementary`.
- `isMentorAvailable` : `isAcceptingMentees && activeMentorships < maxConcurrentMentees`.

- [ ] **Step 1 : tests qui échouent** :
  - `mentor neuf → []` (avec `WITHIN_WEEK`, 0, 0, `null`) ;
  - `WITHIN_DAY → ['reactive']` ;
  - `5 sessions → contient 'engaged'` ;
  - `matchScore 69.9 → pas complementary ; 70 → complementary` ;
  - `ordre stable engaged, reactive, complementary` ;
  - `isMentorAvailable false quand activeMentorships === maxConcurrentMentees` ;
  - `false quand !isAcceptingMentees`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL.
- [ ] **Step 3 :** implémenter `badges.ts`.
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 :** étendre `discovery.ts`.
  - Comptages via `_count` Prisma : sessions `COMPLETED` et mentorships `ACTIVE` du `MentorProfile`.
  - Remplir `isAvailable` et `badges`, en passant `match?.total` comme `matchScore`.
  - Dans `MentorCard`, afficher la pastille Disponible ou Complet et au plus 2 chips de badge, avec l'indication en `title`.
- [ ] **Step 6 :** `npm run typecheck`. Attendu : 0 erreur.
- [ ] **Step 7 : commit** : `feat(mentora): mentor engagement badges and availability pill`

---

### Task 5 : Annuaire enrichi (filtres et tri)

**Files :**
- Create : `src/lib/mentora/discover-params.ts`
- Test : `src/lib/mentora/__tests__/discover-params.test.ts`
- Modify : `src/app/mentora/discover/page.tsx:56-99`. Le parsing et `buildPageHref` passent par le nouveau module.
- Modify : `src/lib/actions/mentora/discovery.ts` (`filtersSchema` et la requête)
- Modify : `src/app/mentora/discover/DiscoverFilters.tsx`
- Modify : `messages/*.json` → `mentora.discover.filters.{category,categoryAny,reactive,sortRelevance,sortRecent}` et `mentora.skillCategories` (vérifier qu'il couvre les 5 valeurs de l'enum)

**Interfaces :**
- Produces :
  ```ts
  export type DiscoverSort = 'relevance' | 'recent';
  export type ParsedDiscoverParams = { q?: string; skillSlugs?: string[]; languages?: string[]; format?: 'REMOTE'|'IN_PERSON'|'HYBRID'; minRating?: number; category?: 'TECHNICAL'|'SOFT'|'CAREER'|'BUSINESS'|'CREATIVE'; reactiveOnly: boolean; sort: DiscoverSort; page: number };
  export function parseDiscoverParams(sp: Record<string, string | undefined>): ParsedDiscoverParams;
  export function buildDiscoverHref(p: ParsedDiscoverParams, overrides?: Partial<ParsedDiscoverParams>): string; // omet les valeurs par défaut
  ```
  Avant d'écrire le type, vérifier dans `prisma/schema.prisma` les valeurs exactes de l'enum `PreferredFormat`, et les recopier telles quelles.
- `filtersSchema` gagne `category: z.nativeEnum(SkillCategory).optional()`, `reactiveOnly: z.boolean().optional()` et `sort: z.enum(['relevance','recent']).optional()`.

Comportement :
- `category` filtre sur `skills: { some: { skill: { category } } }`.
- `reactiveOnly` filtre sur `responseTime in [WITHIN_HOUR, WITHIN_DAY]`.
- `sort=recent` force le chemin Prisma (pas le chemin FTS brut), avec `orderBy: [{ user: { lastLoginAt: { sort: 'desc', nulls: 'last' } } }]`. `relevance` garde le comportement actuel.
- UI :
  - le champ texte « slugs séparés par des virgules » est remplacé par un `<select>` de catégorie ;
  - le paramètre `skills` reste lu pour la compatibilité, mais n'est plus saisi ;
  - on ajoute une case « Très réactif·ve uniquement » ;
  - on ajoute un sélecteur « Trier par : Pertinence / Dernière connexion ».

- [ ] **Step 1 : tests qui échouent** :
  - `params vides → { reactiveOnly:false, sort:'relevance', page:1 }` ;
  - `sort=foo → 'relevance'` ;
  - `category=xyz → undefined` ;
  - `category=CAREER → 'CAREER'` ;
  - `page=-3 → 1` et `page=abc → 1` ;
  - `reactive=1 → true`, `reactive=maybe → false` ;
  - `q de 300 caractères → tronqué à 200` ;
  - `buildDiscoverHref(defaults) === '/mentora/discover'` ;
  - `buildDiscoverHref(p, {page:2})` contient `page=2` et garde `category`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL.
- [ ] **Step 3 :** implémenter `discover-params.ts`.
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 :** brancher la page, le schéma, la requête et le formulaire de filtres.
- [ ] **Step 6 : vérification manuelle** sur le port 3100 : chaque filtre seul, puis tous combinés, avec la pagination qui conserve les filtres. `?sort=foo&page=-3` s'affiche sans erreur.
- [ ] **Step 7 : commit** : `feat(mentora): richer mentor directory filters and last-login sort`

---

### Task 6 : Formations à progression

**Files :**
- Create : `src/lib/mentora/trainings.ts` (catalogue statique et fonctions pures)
- Test : `src/lib/mentora/__tests__/trainings.test.ts`
- Modify : `prisma/schema.prisma` : modèle `MentoraTrainingCompletion`, plus la relation inverse `trainingCompletions MentoraTrainingCompletion[]` sur `User`
- Create : `prisma/migrations/20261023000000_mentora_training_completion/migration.sql` (SQL écrit à la main, au format des migrations voisines)
- Create : `src/lib/actions/mentora/trainings.ts` (server action)
- Create : `src/app/mentora/dashboard/resources/formations/[slug]/page.tsx`
- Modify : `src/app/mentora/dashboard/resources/page.tsx` (section « Formations » en tête)
- Modify : `src/lib/rgpd/*` : ajouter les complétions à l'export s'il existe un agrégateur central

**Interfaces :**
- Produces :
  ```ts
  export type TrainingAudience = 'mentee' | 'mentor' | 'all';
  export type TrainingModule = { slug: string; title: string; summary: string; durationMin: number; audience: TrainingAudience; steps: { heading: string; body: string }[] };
  export const TRAININGS: readonly TrainingModule[];
  export function trainingsFor(role: 'mentor' | 'mentee'): TrainingModule[]; // audience === role || 'all', ordre du catalogue
  export function isKnownTrainingSlug(slug: unknown): slug is string;
  export function computeTrainingProgress(modules: readonly TrainingModule[], completedSlugs: Iterable<string>): { done: number; total: number; percent: number }; // percent entier arrondi ; total 0 → percent 0 ; ignore les slugs hors modules
  // action (src/lib/actions/mentora/trainings.ts)
  export async function markTrainingCompleted(slug: string): Promise<ActionResult<{ slug: string }>>; // même type ActionResult que les autres actions mentora
  ```
- Modèle :
  ```prisma
  model MentoraTrainingCompletion {
    id          String   @id @default(cuid())
    userId      String
    user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
    moduleSlug  String
    completedAt DateTime @default(now())
    @@unique([userId, moduleSlug])
    @@index([userId])
  }
  ```

Catalogue (le contenu FR est rédigé à l'implémentation, 3 à 5 étapes courtes par module, sur le ton de la marque) :
- `bien-demarrer` (all, 5 min) : « Découvrir Mentora et bien démarrer »
- `role-du-mentor` (mentee, 2 min) : « Qui sont les mentors et comment peuvent-ils m'aider ? »
- `bien-communiquer` (mentee, 5 min) : « Bien communiquer avec son mentor »
- `posture-mentor` (mentor, 5 min) : « La posture du mentor Digizelle »
- `premiere-session` (mentor, 5 min) : « Mener une première session réussie »

- [ ] **Step 1 : tests qui échouent** :
  - `slugs uniques` ;
  - `trainingsFor('mentee')` vaut `['bien-demarrer','role-du-mentor','bien-communiquer']` et `trainingsFor('mentor')` vaut `['bien-demarrer','posture-mentor','premiere-session']` ;
  - `isKnownTrainingSlug('../x') === false`, `isKnownTrainingSlug(42) === false`, `isKnownTrainingSlug('bien-demarrer') === true` ;
  - `progress 1/3 → percent 33` ;
  - `slug inconnu dans completed ignoré` ;
  - `0 module → percent 0` ;
  - `chaque module a au moins 1 étape et durationMin > 0`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL.
- [ ] **Step 3 :** implémenter `trainings.ts`.
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 :** modèle Prisma et migration SQL (`CREATE TABLE`, l'index unique, l'index `userId`, la FK `ON DELETE CASCADE`), puis `npx prisma validate && npx prisma generate`. Attendu : OK.
- [ ] **Step 6 :** écrire l'action `markTrainingCompleted`.
  - Elle exige une session ; sinon, erreur `UNAUTHENTICATED`, comme les autres actions.
  - Elle rejette avant toute requête si `!isKnownTrainingSlug(slug)`.
  - Elle fait un `upsert` sur `userId_moduleSlug`.
  - Elle appelle `revalidatePath('/mentora/dashboard/resources')` et `revalidatePath('/mentora/dashboard')`.
- [ ] **Step 7 : UI.**
  - La section « Formations » de Ressources affiche une barre « Votre progression X % complété ».
  - Chaque carte de module montre la durée et un bouton « Commencer » ou « Revoir », comme chez Entourage.
  - La page `[slug]` affiche les étapes et un bouton « Marquer comme terminé ». Elle fait un `notFound()` si le slug est inconnu ou si le module ne correspond pas au rôle.
- [ ] **Step 8 :** `npm run typecheck`. Attendu : 0 erreur. Vérification manuelle sur le port 3100 : terminer un module fait passer la progression de 0 à 33 %.
- [ ] **Step 9 : commit** : `feat(mentora): onboarding trainings with progress tracking`

---

### Task 7 : Carte référent

**Files :**
- Create : `src/lib/mentora/referent.ts`
- Test : `src/lib/mentora/__tests__/referent.test.ts`
- Create : `src/app/mentora/dashboard/_components/ReferentCard.tsx` (server component)
- Modify : `.env.example`, en ajoutant `MENTORA_REFERENT_NAME`, `MENTORA_REFERENT_ROLE`, `MENTORA_REFERENT_EMAIL` et `MENTORA_REFERENT_PHOTO_URL`, commentées

**Interfaces :**
- Produces : `export function getMentoraReferent(env?: Record<string, string | undefined>): { name: string; role: string; email: string; photoUrl: string | null }` (par défaut `process.env`).
- Valeurs par défaut : name `Équipe Digizelle`, role `Référente Mentorat`, email `contact@digizelle.fr`, photoUrl `null`.
- Un email qui ne matche pas `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` retombe sur la valeur par défaut.
- Une `photoUrl` qui ne commence pas par `https://` donne `null`.
- La carte affiche l'avatar (ou les initiales si pas de photo), le nom, le rôle, un lien `mailto:` et la phrase d'aide. Clés i18n `mentora.dashboard.referent.{title,help}`.
  - FR title : « Votre contact Digizelle ».
  - FR help : « Une question sur le programme, une difficulté sur la plateforme ? Écrivez-nous ! »

- [ ] **Step 1 : tests qui échouent** :
  - `env vide → valeurs par défaut` ;
  - `env complet → valeurs env` ;
  - `email invalide → contact@digizelle.fr` ;
  - `photo http:// → null` ;
  - `chaînes vides traitées comme absentes`.
- [ ] **Step 2 :** `npm test`. Attendu : FAIL.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** `npm test`. Attendu : PASS.
- [ ] **Step 5 : commit** : `feat(mentora): referent contact card`

---

### Task 8 : Accueil style Entourage (mentoré et mentor)

**Files :**
- Modify, en grande partie réécrits : `src/app/mentora/dashboard/_components/MenteeOverview.tsx` (1106 lignes) et `MentorOverview.tsx` (837 lignes)
- Create : `src/app/mentora/dashboard/_components/GoFurtherTiles.tsx`, `LatestMessages.tsx`, `TrainingsWidget.tsx`
- Modify : `messages/*.json` → `mentora.dashboard.home.*` (titres de section ci-dessous). Les clés de l'ancien accueil qui ne servent plus sont retirées.

**Interfaces :**
- Consumes :
  - `getMentoraReferent()` et `ReferentCard` (Task 7) ;
  - `trainingsFor`, `computeTrainingProgress` (Task 6) et la table `MentoraTrainingCompletion` ;
  - `recommendMentorsForMe()`, avec `badges` et `isAvailable` (Task 4) ;
  - `MentorCard` et `WhyMatchTooltip` (existants).
- `LatestMessages` prend `{ threads: { id: string; name: string; preview: string; at: Date; href: string }[] }`.
  - Les données viennent d'une requête sur les 3 derniers fils de l'utilisateur.
  - Réutiliser la requête de `src/lib/actions/mentora/messages.ts` si elle expose la liste des fils ; sinon, lire les 3 mentorships les plus récemment actives avec leur dernier message.
  - Aperçu tronqué à 90 caractères.
- `GoFurtherTiles` affiche 3 tuiles fixes :
  - « Participer à une rencontre » vers `/community/events` ;
  - « Trouver un mentor » vers `/mentora/discover` (côté mentor : « Rejoindre la communauté » vers `/community`) ;
  - « Avoir la bonne posture » vers `/community/charte`.

Mise en page des deux accueils : 2 colonnes, qui se replient en 1 colonne sous 900 px.
- **Colonne gauche** : carte profil (avatar, nom, localisation, pastille Disponible pour un mentor, barre « Complétion du profil X % », 3 lignes de présentation, bouton « Compléter » vers `/mentora/dashboard/profile/edit`), puis `ReferentCard`.
- **Colonne droite, mentoré**, dans l'ordre :
  1. « Les mentors recommandés pour vous » : 3 `MentorCard` avec badges, une infobulle « Comment ça marche ? » et un bouton « Voir tous les mentors » vers `/mentora/discover` ;
  2. bloc « Prochaine session » sur une ligne, affiché seulement s'il y en a une ;
  3. `GoFurtherTiles` ;
  4. `LatestMessages` avec « Accéder à la messagerie » ;
  5. `TrainingsWidget` (« Guides et formations » : progression en % et 3 modules).
- **Colonne droite, mentor** :
  1. « Demandes en attente », 3 au maximum, avec « Voir les demandes » vers `/mentora/dashboard/requests` ;
  2. « Sessions à venir », 3 au maximum ;
  3. `GoFurtherTiles` ;
  4. `LatestMessages` ;
  5. `TrainingsWidget`.

On supprime de l'ancien accueil tout ce qui n'apparaît pas dans cette liste : grilles de statistiques, fil d'activité, note moyenne, compétences, « next step » marketing.

- [ ] **Step 1 :** écrire les 3 nouveaux composants (props typées comme ci-dessus).
- [ ] **Step 2 :** réécrire `MenteeOverview` et `MentorOverview` selon cette mise en page, en gardant les requêtes de données existantes qui servent encore et en retirant les autres.
- [ ] **Step 3 :** `npm run typecheck && npm run lint`. Attendu : 0 erreur.
- [ ] **Step 4 : vérification visuelle** sur `npm run dev -- --port 3100`, avec les comptes de démo mentoré et mentor, en 1440 px puis 390 px. À vérifier :
  - aucun débordement horizontal ;
  - toutes les tuiles et tous les liens mènent à une page vivante ;
  - un compte sans messages ni recommandations affiche des états vides propres, sans section cassée.
- [ ] **Step 5 : commit** : `feat(mentora): Entourage-style home for mentees and mentors`

---

### Task 9 : Vérification finale

- [ ] **Step 1 :** `npm test && npm run typecheck && npm run lint`. Attendu : tout est vert.
- [ ] **Step 2 :** `npm run build:ci`. Attendu : le build réussit et aucune route supprimée n'apparaît dans la liste des routes.
- [ ] **Step 3 :** `git grep -n "mentora/dashboard/" -- e2e`. Mettre à jour les specs e2e qui ciblent des routes supprimées ou les anciens libellés de nav.
- [ ] **Step 4 : parcours manuel** sur le port 3100 :
  - côté mentoré : accueil, recommandations, discover filtré, demande, messages, ressources, formation terminée ;
  - côté mentor : accueil, demandes, sessions, disponibilités dans le profil.
  - Les 6 anciennes URLs redirigent bien.
- [ ] **Step 5 : commit** des correctifs e2e et de la doc : `chore(mentora): update e2e and docs after slim-down`
