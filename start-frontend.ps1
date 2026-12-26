# RecruitFlow AI frontend - run in PowerShell from the unzipped folder
Set-Location "$PSScriptRoot\frontend"
if (-not (Test-Path node_modules)) { npm install }
npm run dev
