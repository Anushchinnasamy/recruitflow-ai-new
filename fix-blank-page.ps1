Remove-Item "$PSScriptRoot\frontend\src\types\index.js" -ErrorAction SilentlyContinue
Remove-Item "$PSScriptRoot\frontend\src\lib\skills.js" -ErrorAction SilentlyContinue
Remove-Item "$PSScriptRoot\frontend\src\components\candidate\utils.js" -ErrorAction SilentlyContinue
Write-Host "Fixed. Now run: cd frontend; npm run dev"
