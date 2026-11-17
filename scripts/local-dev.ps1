param([ValidateSet('start','stop','restart','status')][string]$Action='status',[ValidateSet('web','api','both')][string]$Target='both')
$root = Split-Path $PSScriptRoot -Parent
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
$items = if ($Target -eq 'both') { @('web','api') } else { @($Target) }
foreach ($item in $items) {
  $port = if ($item -eq 'web') { 81 } else { 3001 }
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($Action -in @('stop','restart') -and $listener) {
    $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" -ErrorAction SilentlyContinue
    if ($owner.CommandLine -notmatch 'opendamoa') { throw "Port $port is owned by an unrecognized process" }
    Stop-Process -Id $listener.OwningProcess
    Start-Sleep -Seconds 2
    $listener = $null
  }
  if ($Action -in @('start','restart') -and -not $listener) {
    $script = if ($item -eq 'web') { 'dev:web' } else { 'dev:api' }
    Start-Process -FilePath $npm -ArgumentList "run $script" -WorkingDirectory $root -WindowStyle Hidden
  }
  if ($Action -eq 'status') { Write-Output "$item port $port listening: $([bool]$listener)" }
}
