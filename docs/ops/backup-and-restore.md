---
titre: Sauvegarde et restauration Supabase sans surcoût
type: Procédure opérationnelle
dernière_revue: 2026-12-21
prochaine_revue: 2027-06-21
---

# Sauvegarde et restauration Supabase

## Solution en place

Le plan Supabase Free ne fournissant pas de sauvegardes automatiques de la
base, ce poste exécute une sauvegarde PostgreSQL quotidienne à 02:30 (heure
locale) via une tâche Windows. Elle utilise `pg_dump` depuis l'image officielle
`postgres:17-alpine`, vérifie l'archive avec `pg_restore`, puis chiffre le
fichier avec Windows DPAPI pour le compte Windows courant.

Les archives sont dans `%LOCALAPPDATA%\Digizelle\backups` et sont conservées
30 jours. Aucun dump en clair n'est conservé après la fin du script. Le runner
utilise Vercel CLI pour le contexte du projet et de l'environnement. Les
variables Vercel de type Secret ne peuvent pas être exportées par la CLI :
`DIRECT_URL` vient donc du fichier local `.env`, ignoré par Git. Ce fichier
contient des identifiants de production; son ACL Windows est limitée au compte
utilisateur courant, SYSTEM et Administrators.
La machine doit rester allumée, avoir une session Windows ouverte, Docker
Desktop fonctionnel et Vercel CLI authentifiée. La tâche est configurée pour
démarrer dès que possible si l'horaire a été manqué.
Le runner garde aussi un journal mensuel, sans valeurs d'environnement, dans
`%LOCALAPPDATA%\Digizelle\logs`; les journaux sont conservés 180 jours.

## Vérifier l'exécution

Dans PowerShell :

```powershell
Get-ScheduledTaskInfo -TaskName 'Digizelle - sauvegarde Supabase production'
Get-ChildItem "$env:LOCALAPPDATA\Digizelle\backups" -File |
  Sort-Object LastWriteTime -Descending | Select-Object -First 5 Name, Length, LastWriteTime
```

`LastTaskResult` doit être `0`; le fichier le plus récent doit porter une date
récente. Pour voir le détail de la dernière exécution :

```powershell
Get-Content "$env:LOCALAPPDATA\Digizelle\logs\supabase-backup-$(Get-Date -Format 'yyyy-MM').log" -Tail 30
```

Pour lancer une sauvegarde manuellement depuis la racine du dépôt :

```powershell
pwsh -NoLogo -NoProfile -File .\scripts\run-production-backup.ps1
```

Le mode de test local (base dont le nom finit par `_test`) est disponible avec
`scripts/backup-supabase.ps1 -Test`; il ne cible pas la production.

## Restaurer

La restauration écrase les objets homonymes dans la base cible. En cas
d'incident, vérifier d'abord le projet et l'URL de destination, puis prévenir
les utilisateurs si une interruption est nécessaire. Ne pas exécuter sur une
base de production encore saine pour un simple test.

1. Dans PowerShell 7, sélectionner une archive et la déchiffrer avec le même
   compte Windows qui l'a créée :

```powershell
Add-Type -AssemblyName System.Security.Cryptography.ProtectedData
$file = Get-Item "$env:LOCALAPPDATA\Digizelle\backups\digizelle-db-YYYYMMDD-HHMMSSZ.dump.dpapi"
$bytes = [System.IO.File]::ReadAllBytes($file.FullName)
$entropy = [Text.Encoding]::UTF8.GetBytes('digizelle-postgres-backup-v1')
$plain = [System.Security.Cryptography.ProtectedData]::Unprotect(
  $bytes, $entropy, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
$dump = Join-Path $env:TEMP 'digizelle-restore.dump'
[System.IO.File]::WriteAllBytes($dump, $plain)
```

2. Restaurer avec PostgreSQL 17. Remplacer le placeholder localement; ne pas
   coller de credentials dans un ticket ou un terminal partagé. Pour une
   restauration sur une base vide, `--clean --if-exists` est inutile :

```powershell
docker run --rm --env RESTORE_URL --volume "${env:TEMP}:/restore" `
  postgres:17-alpine sh -c 'pg_restore --dbname="$RESTORE_URL" --no-owner --no-acl --exit-on-error /restore/digizelle-restore.dump'
```

Avant la commande, définir `$env:RESTORE_URL` dans la session PowerShell avec
l'URL directe de la base cible. Vérifier ensuite les tables, les migrations
Prisma et les parcours principaux de l'application. Supprimer le dump en
clair du répertoire temporaire après vérification :

```powershell
Remove-Item -LiteralPath $dump -Force
```

## Limites et prochaine amélioration

Le 21 décembre 2026, une archive de la base locale de test a été déchiffrée
et restaurée sans erreur dans un conteneur PostgreSQL 17 isolé : 49 tables et
29 entrées d'historique Prisma retrouvées. La base locale PostgreSQL 16 n'a
pas été utilisée comme cible, car elle ne sait pas restaurer l'option
`transaction_timeout` émise par PostgreSQL 17.

- Les archives sont sur ce seul ordinateur; panne, perte ou vol du poste peut
  donc supprimer les sauvegardes. Aucun stockage hors site gratuit déjà
  configuré n'a été trouvé.
- DPAPI `CurrentUser` lie le déchiffrement au profil Windows qui a créé
  l'archive. Une copie de fichier seule ne suffit pas pour restaurer depuis un
  autre compte ou ordinateur.
- Le plan gratuit n'apporte ni restauration à un instant précis ni garantie
  de récupération gérée par Supabase.
- Prochaine amélioration sans frais : copier périodiquement une archive
  chiffrée vers un stockage séparé déjà disponible et tester une restauration
  sur la base de test locale.
