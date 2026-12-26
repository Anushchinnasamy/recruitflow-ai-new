# Removes the old local/demo engine file and legacy browser data note.
# Run once after extracting the backend-only patch.
$demo = Join-Path $PSScriptRoot 'frontend\src\lib\demo.ts'
if (Test-Path $demo) { Remove-Item $demo -Force; Write-Host 'Removed frontend\src\lib\demo.ts' }
else { Write-Host 'demo.ts already gone' }
Write-Host 'Legacy local demo data in the browser is cleared automatically on first load; sign in again with a backend account.'
