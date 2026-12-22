param(
  [string]$EnvironmentFile = (Join-Path (Split-Path $PSScriptRoot -Parent) '.env.staging.local')
)

$ErrorActionPreference = 'Stop'
$projectRef = 'exaytqgitcfjvthycylf'
$poolerHost = 'aws-1-eu-west-1.pooler.supabase.com'
$authProxyUrl = 'https://dig-git-mentora-phas-e3357f-franck-dilane1fambou-1168s-projects.vercel.app/api/auth'
$repoRoot = Split-Path $PSScriptRoot -Parent
$vercelCli = Join-Path $env:APPDATA 'npm\vercel.cmd'

if (-not (Test-Path -LiteralPath $vercelCli)) { throw 'Vercel CLI introuvable.' }
if (-not (Test-Path -LiteralPath $EnvironmentFile -PathType Leaf)) { throw 'Fichier .env.staging.local manquant.' }

$acl = Get-Acl -LiteralPath $EnvironmentFile
$identities = @([Security.Principal.WindowsIdentity]::GetCurrent().Name, 'NT AUTHORITY\SYSTEM', 'BUILTIN\Administrators')
$rules = @($acl.Access)
$allowed = @($rules | Where-Object {
  $_.AccessControlType -eq [Security.AccessControl.AccessControlType]::Allow -and
  $_.FileSystemRights -eq [Security.AccessControl.FileSystemRights]::FullControl -and
  -not $_.IsInherited
} | ForEach-Object { $_.IdentityReference.Value })
$unexpected = @($rules | Where-Object { $_.IdentityReference.Value -notin $identities })
if (-not ($acl.AreAccessRulesProtected -and $unexpected.Count -eq 0 -and @($identities | Where-Object { $_ -notin $allowed }).Count -eq 0)) {
  $acl.SetAccessRuleProtection($true, $false)
  foreach ($identity in $identities) {
  $rule = [Security.AccessControl.FileSystemAccessRule]::new(
    $identity,
    [Security.AccessControl.FileSystemRights]::FullControl,
    [Security.AccessControl.AccessControlType]::Allow
  )
  [void]$acl.AddAccessRule($rule)
  }
  Set-Acl -LiteralPath $EnvironmentFile -AclObject $acl
}

$values = @{}
foreach ($line in Get-Content -LiteralPath $EnvironmentFile) {
  if ($line -match '^\s*(?:#|$)') { continue }
  if ($line -notmatch '^\s*(DATABASE_PASSWORD|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*(.*)\s*$') {
    throw 'Clé non prise en charge ou format invalide dans .env.staging.local.'
  }
  $value = $Matches[2].Trim()
  if ($value.Length -ge 2 -and $value.StartsWith('"') -and $value.EndsWith('"')) {
    $value = $value.Substring(1, $value.Length - 2)
  }
  $values[$Matches[1]] = $value
}

foreach ($key in @('DATABASE_PASSWORD', 'SUPABASE_SERVICE_ROLE_KEY')) {
  if (-not $values[$key] -or $values[$key] -match '<|>|\[[A-Z_]+\]') { throw "$key absent ou placeholder encore présent." }
}
$encodedPassword = [Uri]::EscapeDataString($values['DATABASE_PASSWORD'])
$poolerUser = "postgres.$projectRef"
$values['DATABASE_URL'] = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:6543/postgres?pgbouncer=true&connection_limit=1"
$values['DIRECT_URL'] = "postgresql://${poolerUser}:${encodedPassword}@${poolerHost}:5432/postgres"
$values['SUPABASE_URL'] = "https://$projectRef.supabase.co"

Push-Location $repoRoot
try {
  foreach ($key in @('DATABASE_URL', 'DIRECT_URL', 'SUPABASE_SERVICE_ROLE_KEY')) {
    $values[$key] | & $vercelCli env add $key preview --project dig --force --type secret --yes *> $null
    if ($LASTEXITCODE -ne 0) { throw "Échec de mise à jour Vercel pour $key." }
    Write-Output "Variable Preview mise à jour en Secret : $key"
  }
  $values['SUPABASE_URL'] | & $vercelCli env add SUPABASE_URL preview --project dig --force --type config --yes *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Échec de mise à jour Vercel pour SUPABASE_URL.' }
  Write-Output 'Variable Preview mise à jour en Config : SUPABASE_URL'

  # Auth.js should infer the incoming Preview host. A fixed AUTH_URL sends
  # OAuth flows back to production; use one stable Preview deployment as the
  # redirect proxy instead. Production AUTH_URL and AUTH_SECRET stay untouched.
  & $vercelCli env rm AUTH_URL preview --project dig --yes *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Échec de suppression de AUTH_URL du scope Preview.' }
  $authProxyUrl | & $vercelCli env add AUTH_REDIRECT_PROXY_URL preview --project dig --force --no-sensitive --yes *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Échec de configuration du proxy OAuth Preview.' }
  Write-Output 'Proxy OAuth Preview configuré; AUTH_URL Production conservée.'
} finally {
  Pop-Location
  $encodedPassword = $null
  $values['DATABASE_PASSWORD'] = $null
  $values['DATABASE_URL'] = $null
  $values['DIRECT_URL'] = $null
  $values['SUPABASE_SERVICE_ROLE_KEY'] = $null
  $authProxyUrl = $null
}
