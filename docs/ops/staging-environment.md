---
titre: Environnement de staging — Vercel + Supabase
type: Configuration plate-forme à appliquer manuellement
dernière_revue: 2026-12-22
prochaine_revue: 2027-06-22
---

# Environnement de staging

> **Pourquoi** — les Preview Vercel utilisent la base Supabase staging.
> Les migrations et les parcours de test restent donc isolés de la base
> Production.

## État vérifié (22 décembre 2026)

Le projet Supabase `digizelle-staging` est créé dans l'organisation Free,
avec la deuxième place disponible. Le tableau de bord le marque Healthy.
Région staging : **eu-west-1 (Irlande)**. Région production :
**eu-central-1 (Francfort)**. La Data API est activée, l'octroi automatique
des droits API aux nouvelles tables est désactivé et le RLS est activé pour
les nouvelles tables.

Le projet Vercel `dig` est relié à la base staging pour le scope Preview.
Les 36 migrations du dépôt sont appliquées et les derniers builds Vercel
confirment qu'il n'en reste aucune. Les variables Preview
`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL` et
`SUPABASE_SERVICE_ROLE_KEY` pointent vers staging. Un déploiement Preview
redéployé avec ces variables est Ready. La protection des déploiements Vercel
redirige les requêtes HTTP anonymes; une session connectée est nécessaire pour
vérifier le rendu réel de l'application.

Pour Auth.js, le scope Preview utilise un proxy sur l'alias stable de la
branche `mentora/phase-1-safety-net`. `AUTH_URL` a été retiré de Preview pour
laisser Auth.js détecter l'hôte de la requête; `AUTH_URL` Production et le
secret `AUTH_SECRET` restent séparés. Les secrets OAuth sont encore partagés.
Les callbacks des fournisseurs doivent encore autoriser l'alias proxy avant
que les connexions OAuth Preview soient utilisables. `SUPABASE_ANON_KEY` reste
partagé, mais aucune référence à cette variable n'existe dans le code
applicatif actuel. Les secrets Resend, webhook, Sentry de build, Upstash et
cron sont limités à Production.

Le 22 décembre 2026, les 9 migrations en attente ont été appliquées en
Production après sauvegarde chiffrée, pré-vol sans chevauchement et validation
sur staging. La migration `20261221000200_session_legacy_write_compatibility`
installe un trigger avant les colonnes d'intervalle; les anciens workers
peuvent encore créer une séance pendant le déploiement et le trigger remplit
les champs devenus obligatoires. Le déploiement Production a ensuite été
préparé, vérifié et promu. `prisma migrate status` indique que le schéma est à
jour. Le déploiement actif est `dpl_5gT92YcWJaEm9P4kShDczLvKDfgY`.

La colonne `ChannelMembership.lastReadAt` existait déjà en Production au
moment de la migration. Son type et sa nullabilité correspondaient exactement
au SQL; l'historique Prisma a donc été réconcilié avec
`prisma migrate resolve --applied`. Le pré-vol final confirme les deux
contraintes anti-chevauchement, aucune valeur d'intervalle manquante et aucun
chevauchement de séance existant.

## Architecture cible

```
┌──────────────────┐    ┌──────────────────┐
│  GitHub: main    │ ─► │  Vercel: prod    │ ─► Supabase: digizelle-prod
└──────────────────┘    └──────────────────┘            (eu-central-1)

┌──────────────────┐    ┌──────────────────┐
│ GitHub: PR #N    │ ─► │  Vercel: preview │ ─► Supabase: digizelle-staging
└──────────────────┘    └──────────────────┘    (mêmes credentials que staging)
```

- `main` → production. Domaine `digizelle.fr`. DB prod réelle.
- PR previews → base Supabase staging, pour ne jamais toucher la production.
- Avec le forfait Hobby, il n’y a pas d’environnement Vercel personnalisé :
  une branche `staging` produira un Preview standard, sans domaine permanent.

## Étape 1 — Base Supabase staging créée

Le plan Free autorise deux projets actifs par propriétaire/administrateur,
tous organismes Free confondus. La place restante a été utilisée pour créer
ce staging, sans changement de forfait. Un projet Free peu actif peut être
mis en pause après sept jours, ce qui rendra les Preview dépendants d'un réveil
manuel. Prévoir une requête réelle régulière ou accepter cette indisponibilité.

Le projet a été créé sans upgrade. Copier
[`staging-env.example`](./staging-env.example) dans `.env.staging.local`, puis
remplir `DATABASE_PASSWORD` et `SUPABASE_SERVICE_ROLE_KEY` depuis le projet
staging. Ne pas envoyer ces valeurs dans le chat ni les committer; les scripts
restreignent l'ACL du fichier au compte Windows courant et aux comptes système.
Les scripts construisent les deux URI pooler en mémoire, encodent le mot de
passe et refusent la production.

## Étape 2 — Appliquer les migrations staging

```bash
pwsh -NoLogo -NoProfile -File .\scripts\deploy-staging-migrations.ps1
```

Le script valide project ref, ports et différence avec l'URL de production,
puis applique les migrations du dépôt via Prisma. Il ne lance aucun seed.

## Étape 3 — Cibler Preview sur Hobby

Le plan Hobby n'inclut pas les environnements Vercel personnalisés. Les
Preview de PR restent l'environnement de test et partagent la base staging.
Les variables seront remplacées uniquement sur le scope Preview une fois
`.env.staging.local` rempli. [Documentation Vercel](https://vercel.com/docs/deployments/environments)

Le fichier `.env.staging.local` doit contenir le mot de passe de base et la
clé `service_role` du projet staging. Le modèle a été copié à l’étape 1.

```powershell
pwsh -NoLogo -NoProfile -File .\scripts\sync-staging-preview-env.ps1
```

Cette opération ne modifie que Preview. Elle remplace `DATABASE_URL`,
`DIRECT_URL`, `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`, retire `AUTH_URL`
du scope Preview puis ajoute `AUTH_REDIRECT_PROXY_URL`. La production garde
ses valeurs `AUTH_URL` et `AUTH_SECRET`.

### Variables Preview mises à jour par le script

| Clé                          | Valeur                                                                     |
| ---------------------------- | -------------------------------------------------------------------------- |
| `DATABASE_URL`               | Supabase staging Transaction pooler (6543, `pgbouncer=true`)               |
| `DIRECT_URL`                 | Supabase staging Session pooler (5432)                                     |
| `SUPABASE_URL`               | `https://<project-ref>.supabase.co`                                        |
| `SUPABASE_SERVICE_ROLE_KEY`  | staging service role                                                       |

Les Preview gardent `AUTH_SECRET` distinct de Production. Les secrets OAuth
restent partagés avec Production jusqu'à la création de credentials OAuth
distincts. Le proxy Auth.js permet les callbacks sur l'alias stable tout en
gardant le même `AUTH_SECRET` dans le scope Preview; il n'utilise pas le secret
Production. Ajouter ces URLs aux applications OAuth existantes :

```text
https://dig-git-mentora-phas-e3357f-franck-dilane1fambou-1168s-projects.vercel.app/api/auth/callback/google
https://dig-git-mentora-phas-e3357f-franck-dilane1fambou-1168s-projects.vercel.app/api/auth/callback/github
https://dig-git-mentora-phas-e3357f-franck-dilane1fambou-1168s-projects.vercel.app/api/auth/callback/discord
```

Une fois l'alias autorisé, tester chaque fournisseur depuis un Preview et
confirmer le retour vers l'URL Preview de départ. Référence :
[Auth.js — sécuriser les Preview](https://authjs.dev/getting-started/deployment#securing-a-preview-deployment).
Les emails, crons, Sentry build et Upstash demeurent sans secret en Preview.

## Étape 4 — Vérifier l’isolation

Après l’application des migrations et la mise à jour des variables Preview,
créer un nouveau déploiement Preview (par exemple avec un commit sur une
branche de test), puis vérifier dans Vercel que le déploiement a bien reçu les
variables Preview. La CLI n’affiche que les noms, types et scopes; ne pas
utiliser `vercel env pull` vers un fichier suivi par Git.

Tester une page nécessitant une lecture en base et confirmer dans Supabase
staging que les tables existent. Garder les premières écritures de test
identifiables et supprimer uniquement des données de test depuis le projet
staging. Ne pas lancer ces vérifications sur un déploiement Production.

## Étape 5 — Workflow de promotion

```
PR opens          → Preview deployment     (DB staging)
PR merges → main  → Production deployment (DB prod)
release/X.Y.Z     → tag, post-mortem si nécessaire
```

Pour un test sur staging avant prod :

```bash
git checkout -b test-staging
git merge main          # ou cherry-pick
git push -u origin test-staging
# Vercel déploie un Preview → tester sur son URL vercel.app
# Si OK → merger main vers prod via PR habituelle
```

## Étape 6 — Cron sur staging ?

Les crons Vercel (`/api/cron/sessions-reminder`) ne s'exécutent **que sur
production** par défaut. Le plan Hobby ne permet pas de cron sur Preview.
Pour tester un cron sur staging, créer un endpoint `/api/cron/test-trigger`
authentifié et le frapper manuellement avec curl.

## Étape 7 — Données de seed pour staging

`prisma/seed.ts` peut être adapté pour pousser un dataset de démo sur
staging (10 mentors, 30 mentees, channels seed, posts d'exemple). Garder
des emails `+staging` pour qu'ils ne se mélangent pas avec d'éventuels
utilisateurs réels.

## Coûts estimés

| Composant       | Plan staging | Coût mensuel |
| --------------- | ------------ | ------------ |
| Vercel staging  | Hobby        | 0 €          |
| Supabase staging| Free         | 0 €          |
| Resend staging  | Free 3000/mo | 0 €          |
| Sentry staging  | Inclus       | 0 €          |

Tant qu'on n'augmente pas le volume sur staging, le surcoût reste nul.

## Sauvegarde de secours sans surcoût

Le projet Supabase est sur Free, qui ne fournit pas de sauvegardes
automatiques de base. Un script local produit une archive PostgreSQL chaque
nuit et la chiffre avec DPAPI Windows. Voir
[`backup-and-restore.md`](./backup-and-restore.md) pour le lancement, la
restauration et les limites. Cela apporte un point de récupération local,
mais pas une copie hors site.

## Historique

| Date       | Auteur | Motif                                |
| ---------- | ------ | ------------------------------------ |
| 2026-12-22 | Codex  | Staging en service; 9 migrations Production appliquées, schéma vérifié et déploiement promu. |
| 2026-05-07 | Franck | Documentation initiale.              |
