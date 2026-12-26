# RecruitFlow - one-stretch apply for all cumulative changes
# Extract the patch zip over your recruitflow-ai folder first, then run:
#   powershell -ExecutionPolicy Bypass -File .\apply-all.ps1
$ErrorActionPreference = "Continue"
$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
Set-Location $root

function Step($n, $msg) {
    Write-Host ""
    Write-Host "=== Step $n/5: $msg ===" -ForegroundColor Cyan
}

Write-Host "RecruitFlow apply-all: backend-only + HR fixes + salary/invitations" -ForegroundColor Green
Write-Host "Folder: $root"

# Portable Node (company laptop, no admin install)
$nodeDir = Join-Path $HOME "tools\node-v22.14.0-win-x64"
if (Test-Path $nodeDir) { $env:PATH = "$nodeDir;$env:PATH" }

Step 1 "Removing old local/demo data"
if (Test-Path ".\remove-local-demo.ps1") {
    & powershell -ExecutionPolicy Bypass -File ".\remove-local-demo.ps1"
} else {
    Write-Host "remove-local-demo.ps1 not found, skipping."
}

Step 2 "Stopping old RecruitFlow services"
if (Test-Path ".\stop-all-laptop.ps1") {
    & powershell -ExecutionPolicy Bypass -File ".\stop-all-laptop.ps1"
} else {
    Write-Host "stop-all-laptop.ps1 not found, skipping."
}
Start-Sleep -Seconds 2

Step 3 "Installing frontend packages (npm install)"
Push-Location ".\frontend"
try {
    & npm install
    if ($LASTEXITCODE -ne 0) { Write-Host "npm install reported an issue - continuing, start script will retry if needed." -ForegroundColor Yellow }
} catch {
    Write-Host "npm install failed: $_ - continuing." -ForegroundColor Yellow
} finally {
    Pop-Location
}

Step 4 "Rebuilding backend and starting all services (separate windows, waits for health)"
Write-Host "This takes some time on first rebuild. Keep the service windows open." -ForegroundColor Yellow
& powershell -ExecutionPolicy Bypass -File ".\start-all-laptop.ps1" -Rebuild

Step 5 "Opening RecruitFlow"
Start-Sleep -Seconds 3
Start-Process "http://localhost:5174"
Write-Host ""
Write-Host "Done. If the page does not load yet, wait for the gateway/frontend windows to finish, then hard refresh (Ctrl+Shift+R)." -ForegroundColor Green
Write-Host "HR login:        demo@recruitflow.ai / demo1234"
Write-Host "Candidate login: candidate@recruitflow.ai / candidate1234"
Write-Host "Or register a new candidate account."
