param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('preview', 'production')]
  [string]$Environment,
  [string[]]$Keys = @()
)

$ErrorActionPreference = 'Stop'
if ($env:VERCEL_ENV -ne $Environment) {
  throw "Run this script through `vercel env run --environment $Environment`."
}

$allowedKeys = @(
  'DATABASE_URL',
  'DIRECT_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'AUTH_SECRET',
  'AUTH_GOOGLE_SECRET',
  'AUTH_GITHUB_SECRET',
  'AUTH_DISCORD_SECRET',
  'RESEND_API_KEY',
  'RESEND_WEBHOOK_SECRET',
  'SENTRY_AUTH_TOKEN',
  'UPSTASH_REDIS_REST_TOKEN',
  'CRON_SECRET'
)

if ($Keys.Count -eq 0) {
  if ($Environment -eq 'production') {
    $Keys = $allowedKeys
  } else {
    $Keys = @(
      'DATABASE_URL',
      'DIRECT_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'AUTH_GOOGLE_SECRET',
      'AUTH_GITHUB_SECRET',
      'AUTH_DISCORD_SECRET'
    )
  }
}

if ($Keys | Where-Object { $_ -notin $allowedKeys }) {
  throw 'Requested key is not on the sensitive-key allowlist.'
}

$vercelCli = Join-Path $env:APPDATA 'npm\vercel.cmd'
if (-not (Test-Path -LiteralPath $vercelCli)) {
  throw 'Vercel CLI introuvable dans le profil utilisateur.'
}

foreach ($key in $Keys) {
  $value = [Environment]::GetEnvironmentVariable($key)
  if (-not $value) { throw "Environment value missing: $key" }
  $value | & $vercelCli env update $key $Environment --project dig --type secret --yes *> $null
  if ($LASTEXITCODE -ne 0) { throw "Could not save $key as Secret in $Environment." }
  Write-Output "Stored as Secret: $key ($Environment)"
}
