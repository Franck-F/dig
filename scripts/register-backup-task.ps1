param([string]$At = '02:30')

$ErrorActionPreference = 'Stop'
$runner = Join-Path $PSScriptRoot 'run-production-backup.ps1'
$pwsh = Join-Path $PSHOME 'pwsh.exe'
if (-not (Test-Path -LiteralPath $runner)) { throw 'run-production-backup.ps1 introuvable.' }
if (-not (Test-Path -LiteralPath $pwsh)) { throw 'PowerShell 7 (pwsh.exe) est requis.' }

$taskAction = New-ScheduledTaskAction -Execute $pwsh -Argument "-NoLogo -NoProfile -File `"$runner`""
$taskTrigger = New-ScheduledTaskTrigger -Daily -At $At
$taskSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
$taskPrincipal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited

Register-ScheduledTask `
  -TaskName 'Digizelle - sauvegarde Supabase production' `
  -Action $taskAction `
  -Trigger $taskTrigger `
  -Settings $taskSettings `
  -Principal $taskPrincipal `
  -Description 'Sauvegarde PostgreSQL chiffrée locale. Nécessite une session Windows ouverte et Vercel CLI authentifiée.' `
  -Force | Out-Null

Write-Output "Tâche quotidienne installée à $At (heure locale), exécutée sous le compte courant."
