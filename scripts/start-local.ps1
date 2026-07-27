param(
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Url = "http://127.0.0.1:4177/"
$HealthUrl = "http://127.0.0.1:4177/api/health"

function Test-LocalServer {
  try {
    Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2 | Out-Null
    return $true
  } catch {
    return $false
  }
}

Set-Location $Root

if (-not (Test-Path (Join-Path $Root "node_modules\.bin\tsx.cmd"))) {
  throw "Missing node_modules. Run npm install in the project directory first."
}

if (-not (Test-Path (Join-Path $Root "dist\index.html"))) {
  Write-Host "Building frontend..."
  & npm.cmd run build
}

if (-not (Test-LocalServer)) {
  Write-Host "Starting local server..."
  $tsx = Join-Path $Root "node_modules\.bin\tsx.cmd"
  $serverCommand = '"' + $tsx + '" server\index.ts'
  Start-Process -FilePath "C:\Windows\System32\cmd.exe" `
    -ArgumentList @("/c", $serverCommand) `
    -WorkingDirectory $Root `
    -WindowStyle Hidden

  for ($i = 0; $i -lt 30; $i += 1) {
    Start-Sleep -Milliseconds 500
    if (Test-LocalServer) { break }
  }
}

if (-not (Test-LocalServer)) {
  throw "Local server failed to start. Check whether port 4177 is already in use."
}

Write-Host "Local tool is running: $Url"
if (-not $NoBrowser) {
  Start-Process $Url
}
