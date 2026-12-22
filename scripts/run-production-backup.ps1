$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backupScript = Join-Path $PSScriptRoot 'backup-supabase.ps1'
$vercelCli = Join-Path $env:APPDATA 'npm\vercel.cmd'
$pwsh = Join-Path $PSHOME 'pwsh.exe'
$logDirectory = Join-Path $env:LOCALAPPDATA 'Digizelle\logs'
$logPath = Join-Path $logDirectory ('supabase-backup-' + (Get-Date -Format 'yyyy-MM') + '.log')
if (-not (Test-Path -LiteralPath $vercelCli)) {
  throw 'Vercel CLI introuvable dans le profil utilisateur.'
}
if (-not (Test-Path -LiteralPath $pwsh)) {
  throw 'PowerShell 7 (pwsh.exe) est requis pour le chiffrement Windows DPAPI.'
}
[System.IO.Directory]::CreateDirectory($logDirectory) | Out-Null
$exitCode = 0
"[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')] Démarrage de la sauvegarde Supabase production." |
  Add-Content -LiteralPath $logPath -Encoding utf8

Push-Location $repoRoot
try {
  & $vercelCli env run --environment production --project dig -- $pwsh -NoLogo -NoProfile -File $backupScript -Production *>> $logPath
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) { throw "La commande de sauvegarde a échoué (code $exitCode)." }
  "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')] Sauvegarde terminée avec succès." |
    Add-Content -LiteralPath $logPath -Encoding utf8
} catch {
  $exitCode = 1
  "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')] ÉCHEC : $($_.Exception.Message)" |
    Add-Content -LiteralPath $logPath -Encoding utf8
} finally {
  Pop-Location
}

$logCutoff = (Get-Date).AddDays(-180)
Get-ChildItem -LiteralPath $logDirectory -Filter 'supabase-backup-*.log' -File |
  Where-Object { $_.LastWriteTime -lt $logCutoff } |
  Remove-Item -Force

exit $exitCode
