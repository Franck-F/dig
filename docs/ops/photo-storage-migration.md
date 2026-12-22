# Migration des photos vers Supabase Storage

Le script `scripts/migrate-photos.ts` recense les images encore stockées en
data URI et peut les transférer vers les buckets Supabase existants. Il traite
les avatars, profils mentor/mentoré, avatars de communauté, couvertures de
défi et pièces jointes de posts. Chaque écriture de base est conditionnelle à
la valeur lue avant l’upload; une image remplacée entre-temps n’est pas écrasée.

## Staging

Le wrapper utilise uniquement le projet Supabase staging défini dans le script
et lit `DATABASE_PASSWORD` ainsi que `SUPABASE_SERVICE_ROLE_KEY` dans
`.env.staging.local`. Ce fichier doit garder son ACL restreinte.

```powershell
# Lecture seule, mode par défaut
pwsh -NoLogo -NoProfile -File .\scripts\migrate-staging-photos.ps1

# Transférer au plus 500 images vers staging
pwsh -NoLogo -NoProfile -File .\scripts\migrate-staging-photos.ps1 -Apply
```

`-Apply` est le seul mode qui téléverse et modifie la base. Le script TypeScript
refuse l’écriture si la référence Supabase confirmée ne correspond pas à la
fois à l’URL Storage et à l’identité de la base.

## Production

Le script générique exige `--apply`, `--confirm-project-ref=<ref>` et
`--confirm-production` pour toute cible qui n’est pas staging. Ne l’utiliser
qu’après un backup vérifié, un dry-run contre la cible exacte et une validation
des comptes de candidats. Le wrapper PowerShell fourni ne cible que staging.
