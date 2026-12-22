param(
  [switch]$Apply,
  [int]$Limit = 500,
  [string]$EnvironmentFile = (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.staging.local')
)

$ErrorActionPreference = 'Stop'
$projectRef = 'exaytqgitcfjvthycylf'
$poolerHost = 'aws-1-eu-west-1.pooler.supabase.com'
$repoRoot = Split-Path $PSScriptRoot -Parent

if ($Limit -lt 1 -or $Limit -gt 5000) { throw 'Limit must be between 1 and 5000.' }
if (-not (Test-Path -LiteralPath $EnvironmentFile -PathType Leaf)) { throw 'Staging environment file is missing.' }

$values = @{}
foreach ($line in Get-Content -LiteralPath $EnvironmentFile) {
  if ($line -match '^\s*(?:#|$)') { continue }
  if ($line -notmatch '^\s*(DATABASE_PASSWORD|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*(.*?)\s*$') {
    throw 'Unsupported key or invalid format in .env.staging.local.'
  }
  $value = $Matches[2].Trim()
  if ($value.Length -ge 2 -and $value.StartsWith('"') -and $value.EndsWith('"')) {
    $value = $value.Substring(1, $value.Length - 2)
  }
  $values[$Matches[1]] = $value
}
foreach ($key in @('DATABASE_PASSWORD', 'SUPABASE_SERVICE_ROLE_KEY')) {
  if (-not $values[$key] -or $values[$key] -match '<|>|\[[A-Z_]+\]') { throw "$key is missing or still a placeholder." }
}

$oldEnvironment = @{}
foreach ($key in @('DATABASE_URL', 'DIRECT_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'NODE_OPTIONS')) {
  $oldEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
}

try {
  $encodedPassword = [Uri]::EscapeDataString($values['DATABASE_PASSWORD'])
  $poolerUser = "postgres.$projectRef"
  $env:DATABASE_URL = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:6543/postgres?pgbouncer=true&connection_limit=1"
  $env:DIRECT_URL = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:5432/postgres"
  $env:SUPABASE_URL = "https://$projectRef.supabase.co"
  $env:SUPABASE_SERVICE_ROLE_KEY = $values['SUPABASE_SERVICE_ROLE_KEY']
  $env:NODE_OPTIONS = '--conditions=react-server'

  Push-Location $repoRoot
  try {
    $scriptArgs = @('--import', 'tsx', 'scripts/migrate-photos.ts', "--limit=$Limit")
    if ($Apply) { $scriptArgs += @('--apply', "--confirm-project-ref=$projectRef") }
    & node @scriptArgs
    if ($LASTEXITCODE -ne 0) { throw 'Photo migration command failed.' }
  } finally {
    Pop-Location
  }
} finally {
  foreach ($key in $oldEnvironment.Keys) {
    [Environment]::SetEnvironmentVariable($key, $oldEnvironment[$key], 'Process')
  }
  $encodedPassword = $null
  $values['DATABASE_PASSWORD'] = $null
  $values['SUPABASE_SERVICE_ROLE_KEY'] = $null
}
