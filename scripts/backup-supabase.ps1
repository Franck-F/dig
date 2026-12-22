param(
  [switch]$Production,
  [switch]$Test,
  [string]$BackupDirectory = (Join-Path $env:LOCALAPPDATA 'Digizelle\backups')
)

$ErrorActionPreference = 'Stop'

if ($Production -eq $Test) {
  throw 'Choisir exactement une source : -Production ou -Test.'
}

if ($Production) {
  if ($env:VERCEL_ENV -ne 'production') {
    throw 'La source production doit être injectée par `vercel env run --environment production`.'
  }
  $databaseUrl = $env:DIRECT_URL
  if (-not $databaseUrl) { throw 'DIRECT_URL absent de Vercel Production.' }
} else {
  $databaseUrl = $env:DATABASE_URL_TEST
  if (-not $databaseUrl) { throw 'DATABASE_URL_TEST absent.' }
  $testUri = [Uri]$databaseUrl
  if ($testUri.AbsolutePath -notmatch '_test(?:\?|$)' -or $testUri.Host -notin @('localhost', '127.0.0.1')) {
    throw 'La source test doit être une base locale dont le nom finit par _test.'
  }
  # The dump runs inside Docker, where localhost refers to the dump container.
  $databaseUrl = $databaseUrl -replace 'localhost', 'host.docker.internal' -replace '127\.0\.0\.1', 'host.docker.internal'
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw 'Docker est requis pour executer pg_dump sans installer le client PostgreSQL.'
}

Add-Type -AssemblyName System.Security.Cryptography.ProtectedData
[System.IO.Directory]::CreateDirectory($BackupDirectory) | Out-Null
$workDirectory = Join-Path $env:TEMP ('digizelle-backup-' + [Guid]::NewGuid().ToString('N'))
[System.IO.Directory]::CreateDirectory($workDirectory) | Out-Null
$plainDump = Join-Path $workDirectory 'database.dump'
$utcStamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmssZ')
$encryptedPath = Join-Path $BackupDirectory "digizelle-db-$utcStamp.dump.dpapi"
$previousDirectUrl = $env:DIRECT_URL
$env:DIRECT_URL = $databaseUrl

try {
  # DIRECT_URL is passed through the container environment; it never appears in
  # the command line or console output. Test URLs are checked above.
  & docker run --rm --env DIRECT_URL --volume "${workDirectory}:/backup" postgres:17-alpine sh -c 'pg_dump --dbname="$DIRECT_URL" --format=custom --no-owner --no-acl --file=/backup/database.dump'
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $plainDump)) {
    throw "pg_dump a échoué (code $LASTEXITCODE)."
  }

  # Ask pg_restore to parse the archive before encrypting it.
  & docker run --rm --volume "${workDirectory}:/backup" postgres:17-alpine pg_restore --list /backup/database.dump *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Le fichier pg_dump n est pas un archive restaurable.' }

  $plainBytes = [System.IO.File]::ReadAllBytes($plainDump)
  $cipherBytes = [System.Security.Cryptography.ProtectedData]::Protect(
    $plainBytes,
    [Text.Encoding]::UTF8.GetBytes('digizelle-postgres-backup-v1'),
    [System.Security.Cryptography.DataProtectionScope]::CurrentUser
  )
  [System.IO.File]::WriteAllBytes($encryptedPath, $cipherBytes)

  $checkBytes = [System.Security.Cryptography.ProtectedData]::Unprotect(
    [System.IO.File]::ReadAllBytes($encryptedPath),
    [Text.Encoding]::UTF8.GetBytes('digizelle-postgres-backup-v1'),
    [System.Security.Cryptography.DataProtectionScope]::CurrentUser
  )
  if ($checkBytes.Length -ne $plainBytes.Length) {
    throw 'La vérification du chiffrement a échoué.'
  }

  $sizeMiB = [Math]::Round($cipherBytes.Length / 1MB, 2)
  Write-Output "Sauvegarde chiffrée créée : $encryptedPath ($sizeMiB MiB)"

  $cutoff = [DateTime]::UtcNow.AddDays(-30)
  Get-ChildItem -LiteralPath $BackupDirectory -Filter 'digizelle-db-*.dump.dpapi' -File |
    Where-Object { $_.LastWriteTimeUtc -lt $cutoff } |
    Remove-Item -Force
} finally {
  $env:DIRECT_URL = $previousDirectUrl
  if (Test-Path -LiteralPath $workDirectory) {
    Remove-Item -LiteralPath $workDirectory -Recurse -Force
  }
}
