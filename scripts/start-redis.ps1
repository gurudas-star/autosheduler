# Start Redis 8 on localhost:6379 (BullMQ requires Redis >= 5).
# Install: winget install --id taizod1024.redis-windows-fork -e --source winget
$ErrorActionPreference = 'Stop'
$env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
  [System.Environment]::GetEnvironmentVariable('Path', 'User')

$server = Get-Command redis-server -ErrorAction SilentlyContinue
if (-not $server) {
  Write-Error @"
redis-server not found. Install Redis >= 5 (8 recommended):
  winget install --id taizod1024.redis-windows-fork -e --source winget
Or with Docker: docker compose up -d redis
"@
  exit 1
}

$cli = Get-Command redis-cli -ErrorAction SilentlyContinue
function Get-RedisVersion {
  if (-not $cli) { return $null }
  try {
    $info = & $cli.Source -p 6379 INFO server 2>$null
    if ($info -match 'redis_version:([\d.]+)') { return $Matches[1] }
  } catch { }
  return $null
}

$listening = Test-NetConnection localhost -Port 6379 -WarningAction SilentlyContinue
if ($listening.TcpTestSucceeded) {
  $ver = Get-RedisVersion
  if ($ver) {
    $major = [int]($ver.Split('.')[0])
    if ($major -lt 5) {
      Write-Error "Redis $ver on :6379 is too old. BullMQ needs >= 5. Stop it and run this script again."
      exit 1
    }
    Write-Host "Redis $ver already listening on :6379"
    exit 0
  }
  Write-Host "Port 6379 already in use (could not read version)"
  exit 0
}

$dumpDir = Join-Path (Split-Path $PSScriptRoot) '.data\redis'
New-Item -ItemType Directory -Force -Path $dumpDir | Out-Null
# Single-string ArgumentList: empty --save value breaks Start-Process array form on Windows
Start-Process -FilePath $server.Source `
  -ArgumentList '--port 6379 --bind 127.0.0.1 --save "" --appendonly no' `
  -WorkingDirectory $dumpDir `
  -WindowStyle Hidden

$ok = $false
for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Milliseconds 250
  $probe = Test-NetConnection localhost -Port 6379 -WarningAction SilentlyContinue
  if ($probe.TcpTestSucceeded) { $ok = $true; break }
}
if (-not $ok) {
  Write-Error 'Redis did not start on :6379'
  exit 1
}

$ver = Get-RedisVersion
Write-Host ("Redis {0} started on :6379" -f $(if ($ver) { $ver } else { 'unknown' }))
