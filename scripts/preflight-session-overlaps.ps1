param(
  [string]$EnvironmentFile = (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.staging.local')
)

$ErrorActionPreference = 'Stop'
$projectRef = 'exaytqgitcfjvthycylf'
$environmentPath = Split-Path $PSScriptRoot -Parent
$production = @{}
foreach ($line in Get-Content -LiteralPath (Join-Path $environmentPath '.env')) {
  if ($line -match '^\s*(?:#|$)') { continue }
  if ($line -match '^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$') {
    $production[$Matches[1]] = $Matches[2].Trim().Trim('"')
  }
}

$staging = @{}
foreach ($line in Get-Content -LiteralPath $EnvironmentFile) {
  if ($line -match '^\s*(?:#|$)') { continue }
  if ($line -notmatch '^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$') {
    throw 'Format invalide dans le fichier de variables (attendu CLE=valeur).'
  }
  $staging[$Matches[1]] = $Matches[2].Trim().Trim('"')
}

if (-not $staging['DATABASE_PASSWORD'] -or $staging['DATABASE_PASSWORD'] -match '<|>|\[[A-Z_]+\]') {
  throw 'DATABASE_PASSWORD absent ou placeholder encore présent.'
}
if ($production['SUPABASE_URL'].TrimEnd('/') -eq "https://$projectRef.supabase.co") {
  throw 'Refus du pré-vol : SUPABASE_URL correspond au projet staging.'
}

$encodedPassword = [Uri]::EscapeDataString($staging['DATABASE_PASSWORD'])
$poolerHost = 'aws-1-eu-west-1.pooler.supabase.com'
$poolerUser = "postgres.$projectRef"
$databaseUrl = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:5432/postgres"
$previousDatabaseUrl = $env:DATABASE_URL
$env:DATABASE_URL = $databaseUrl
Push-Location $environmentPath
try {
  node .\scripts\preflight-session-overlaps.mjs
  if ($LASTEXITCODE -ne 0) { throw "Pré-vol PostgreSQL échoué (code $LASTEXITCODE)." }
} finally {
  Pop-Location
  if ($null -eq $previousDatabaseUrl) {
    Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  } else {
    $env:DATABASE_URL = $previousDatabaseUrl
  }
  $encodedPassword = $null
  $databaseUrl = $null
  $staging['DATABASE_PASSWORD'] = $null
}
