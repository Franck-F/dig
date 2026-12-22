param(
  [string]$EnvironmentFile = (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.staging.local')
)

$ErrorActionPreference = 'Stop'
$projectRef = 'exaytqgitcfjvthycylf'
$productionEnvFile = Join-Path (Split-Path $PSScriptRoot -Parent) '.env'

function Read-KeyValueFile([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
    throw "Fichier de variables manquant : $Path"
  }

  $values = @{}
  foreach ($line in Get-Content -LiteralPath $Path) {
    if ($line -match '^\s*(?:#|$)') { continue }
    if ($line -notmatch '^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$') {
      throw 'Format invalide dans le fichier de variables (attendu CLE=valeur).'
    }
    $value = $Matches[2].Trim()
    if ($value.Length -ge 2 -and $value.StartsWith('"') -and $value.EndsWith('"')) {
      $value = $value.Substring(1, $value.Length - 2)
    }
    $values[$Matches[1]] = $value
  }
  return $values
}

function Protect-SecretFile([string]$Path) {
  $acl = Get-Acl -LiteralPath $Path
  $identities = @([Security.Principal.WindowsIdentity]::GetCurrent().Name, 'NT AUTHORITY\SYSTEM', 'BUILTIN\Administrators')
  $rules = @($acl.Access)
  $allowed = @($rules | Where-Object {
    $_.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow -and
    $_.FileSystemRights -eq [Security.AccessControl.FileSystemRights]::FullControl -and
    -not $_.IsInherited
  } | ForEach-Object { $_.IdentityReference.Value })
  $unexpected = @($rules | Where-Object { $_.IdentityReference.Value -notin $identities })
  if ($acl.AreAccessRulesProtected -and $unexpected.Count -eq 0 -and @($identities | Where-Object { $_ -notin $allowed }).Count -eq 0) {
    return
  }
  $acl.SetAccessRuleProtection($true, $false)
  foreach ($identity in $identities) {
    $rule = [Security.AccessControl.FileSystemAccessRule]::new(
      $identity,
      [Security.AccessControl.FileSystemRights]::FullControl,
      [Security.AccessControl.AccessControlType]::Allow
    )
    [void]$acl.AddAccessRule($rule)
  }
  Set-Acl -LiteralPath $Path -AclObject $acl
}

function Assert-StagingConnection([string]$Name, [string]$Value, [int]$ExpectedPort) {
  if (-not $Value -or $Value -match '<|>|\[[A-Z_]+\]') { throw "$Name absent ou placeholder encore présent." }
  try { $uri = [Uri]$Value } catch { throw "$Name n'est pas une URL PostgreSQL valide." }
  if ($uri.Scheme -notin @('postgres', 'postgresql') -or $uri.Port -ne $ExpectedPort) {
    throw "$Name doit être une URL PostgreSQL sur le port $ExpectedPort."
  }
  if ($Value.IndexOf($projectRef, [StringComparison]::OrdinalIgnoreCase) -lt 0) {
    throw "$Name ne pointe pas vers le projet Supabase de staging attendu."
  }
}

Protect-SecretFile $EnvironmentFile
$staging = Read-KeyValueFile $EnvironmentFile
$production = Read-KeyValueFile $productionEnvFile
$expectedProjectUrl = "https://$projectRef.supabase.co"
if (-not $staging['DATABASE_PASSWORD'] -or $staging['DATABASE_PASSWORD'] -match '^\[.*\]$') {
  throw 'DATABASE_PASSWORD absent ou placeholder encore présent.'
}
if ($production['SUPABASE_URL'].TrimEnd('/') -eq $expectedProjectUrl) {
  throw 'Refus de lancer les migrations : SUPABASE_URL correspond à la production.'
}
if (-not $staging['SUPABASE_SERVICE_ROLE_KEY'] -or $staging['SUPABASE_SERVICE_ROLE_KEY'] -match '<|>|\[[A-Z_]+\]') {
  throw 'SUPABASE_SERVICE_ROLE_KEY absent ou placeholder encore présent.'
}

# Build the pooler URLs from one raw password so reserved characters are
# percent-encoded consistently and never printed or placed in process args.
$encodedPassword = [Uri]::EscapeDataString($staging['DATABASE_PASSWORD'])
$poolerHost = 'aws-1-eu-west-1.pooler.supabase.com'
$poolerUser = "postgres.$projectRef"
$databaseUrl = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:6543/postgres?pgbouncer=true&connection_limit=1"
$directUrl = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:5432/postgres"
Assert-StagingConnection 'DATABASE_URL' $databaseUrl 6543
Assert-StagingConnection 'DIRECT_URL' $directUrl 5432

$env:DATABASE_URL = $databaseUrl
$env:DIRECT_URL = $directUrl
$env:SUPABASE_URL = $expectedProjectUrl
$env:SUPABASE_SERVICE_ROLE_KEY = $staging['SUPABASE_SERVICE_ROLE_KEY']

Push-Location (Split-Path $PSScriptRoot -Parent)
try {
  npm run db:migrate:deploy
  if ($LASTEXITCODE -ne 0) { throw "Prisma migrate deploy a échoué (code $LASTEXITCODE)." }
} finally {
  Pop-Location
  Remove-Item Env:DATABASE_URL, Env:DIRECT_URL, Env:SUPABASE_URL, Env:SUPABASE_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
  $encodedPassword = $null
  $databaseUrl = $null
  $directUrl = $null
  $staging['DATABASE_PASSWORD'] = $null
  $staging['SUPABASE_SERVICE_ROLE_KEY'] = $null
}
