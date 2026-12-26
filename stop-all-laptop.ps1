# RecruitFlow AI - stop all service windows + frontend
#   powershell -ExecutionPolicy Bypass -File .\stop-all-laptop.ps1          (keeps PostgreSQL)
#   powershell -ExecutionPolicy Bypass -File .\stop-all-laptop.ps1 -StopDb  (also stops PostgreSQL)
param([switch]$StopDb)
$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot
Set-Location $Root

# 1) Kill java running RecruitFlow jars (the actual services in the windows)
Get-CimInstance Win32_Process -Filter "Name='java.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*recruitflow-ai*target*jar*" } |
    ForEach-Object {
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        Write-Host "Stopped java PID $($_.ProcessId)"
    }

# 2) Kill anything listening on service/frontend ports (safety net)
foreach ($port in @(9888, 9761, 9081, 9082, 9083, 9084, 9085, 9086, 9087, 9080, 5174)) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object {
            Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue
            Write-Host "Stopped process on port $port (PID $_)"
        }
}

# 3) Close the visible service windows recorded by start script
foreach ($pidFile in @(".local\window-pids.txt", ".local\pids.txt")) {
    $full = Join-Path $Root $pidFile
    if (Test-Path $full) {
        foreach ($line in Get-Content $full) {
            if ($line -match "^(.+)=(\d+)$") {
                $name = $Matches[1]; $procId = [int]$Matches[2]
                if (Get-Process -Id $procId -ErrorAction SilentlyContinue) {
                    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                    Write-Host "Closed window $name (PID $procId)"
                }
            }
        }
        Remove-Item $full -ErrorAction SilentlyContinue
    }
}

# PostgreSQL left running by default; -StopDb stops it too.
if ($StopDb) {
    foreach ($candidate in @("$HOME\tools\postgres\pgsql\bin", "$HOME\tools\postgres\bin")) {
        if (Test-Path "$candidate\pg_ctl.exe") {
            & "$candidate\pg_ctl.exe" -D "$HOME\tools\pgdata" stop -m fast
            Write-Host "Stopped PostgreSQL"
            break
        }
    }
} else {
    Write-Host "PostgreSQL left running on 55432 (use -StopDb to stop it)"
}
Write-Host "RecruitFlow stopped."
