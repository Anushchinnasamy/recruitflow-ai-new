# RecruitFlow AI - start like Suvai: ONE visible PowerShell window per service.
#   powershell -ExecutionPolicy Bypass -File .\start-all-laptop.ps1
#   powershell -ExecutionPolicy Bypass -File .\start-all-laptop.ps1 -Rebuild
# Opens 10 backend windows + 1 frontend window, each titled, java in foreground
# so you SEE each service log live. Waits for each service port/health before
# starting the next one. Stop everything: .\stop-all-laptop.ps1
param([switch]$Rebuild)
$ErrorActionPreference = "Continue"
$Root = $PSScriptRoot
Set-Location $Root
$sw = [System.Diagnostics.Stopwatch]::StartNew()
function Mark($msg) { Write-Host ("[{0,5:N1}s] {1}" -f $sw.Elapsed.TotalSeconds, $msg) }

function Add-PathIfExists($dir) {
    if ($dir -and (Test-Path $dir) -and ($env:PATH -notlike "*$dir*")) { $env:PATH = "$dir;$env:PATH" }
}

function Test-Port($port) {
    $c = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $c.BeginConnect("127.0.0.1", $port, $null, $null)
        if (-not $iar.AsyncWaitHandle.WaitOne(400)) { return $false }
        $c.EndConnect($iar); return $true
    } catch { return $false } finally { $c.Close() }
}

# Wait until a service answers: actuator health UP, or at least its port open.
function Wait-Service($name, $port, $seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    $dots = 0
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/actuator/health" -TimeoutSec 2 -UseBasicParsing
            if ($r.StatusCode -eq 200) { Mark "$name UP on $port (health OK)"; return $true }
        } catch { }
        if (Test-Port $port) {
            # Port open but health not 200 yet (still booting / no actuator) -
            # give health a few more tries, then accept the open port.
            Start-Sleep -Seconds 3
            try {
                $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/actuator/health" -TimeoutSec 2 -UseBasicParsing
                if ($r.StatusCode -eq 200) { Mark "$name UP on $port (health OK)"; return $true }
            } catch { }
            Mark "$name UP on $port (port open)"
            return $true
        }
        Start-Sleep -Seconds 2
        $dots++
        if ($dots % 3 -eq 0) { Mark "  waiting for $name on $port ..." }
    }
    Mark "WARNING: $name not up on $port after ${seconds}s - check its window for the error (continuing)"
    return $false
}

# --- Environment: Gemini + DB + tools (child windows inherit these) ---
Mark "Environment + tools"
if (-not $env:GEMINI_API_KEY) { $env:GEMINI_API_KEY = [Environment]::GetEnvironmentVariable("GEMINI_API_KEY", "User") }
if (-not $env:GEMINI_MODEL) { $env:GEMINI_MODEL = [Environment]::GetEnvironmentVariable("GEMINI_MODEL", "User") }
if (-not $env:GEMINI_MODEL) { $env:GEMINI_MODEL = "gemini-2.0-flash" }
Mark $(if ($env:GEMINI_API_KEY) { "Gemini enabled (model $env:GEMINI_MODEL)" } else { "Gemini key not found - fallback AI (run .\setup-gemini.ps1)" })
Add-PathIfExists "$HOME\tools\node-v22.14.0-win-x64"
Add-PathIfExists "$HOME\tools\apache-maven-3.9.9\bin"
$pgBin = $null
foreach ($candidate in @("$HOME\tools\postgres\pgsql\bin", "$HOME\tools\postgres\bin")) {
    if (Test-Path "$candidate\pg_ctl.exe") { $pgBin = $candidate; break }
}
if ($pgBin) { Add-PathIfExists $pgBin }
foreach ($jdk in @("$HOME\tools\jdk-21", "$HOME\tools\jdk-17")) {
    if (Test-Path "$jdk\bin\java.exe") { $env:JAVA_HOME = $jdk; Add-PathIfExists "$jdk\bin"; break }
}
$env:DB_URL = "jdbc:postgresql://127.0.0.1:55432/recruitflow_local?sslmode=disable"
$env:DB_USERNAME = "recruitflow"
if (-not $env:DB_PASSWORD) { $env:DB_PASSWORD = "recruitflow" }
$env:EUREKA_CLIENT_ENABLED = "true"  # must stay true: eureka-server needs ApplicationInfoManager bean; register/fetch disabled in its yml
$env:PGCONNECT_TIMEOUT = "3"
New-Item -ItemType Directory -Force .local | Out-Null
$winPidFile = Join-Path $Root ".local\window-pids.txt"
"" | Out-File $winPidFile -Encoding ascii

# --- PostgreSQL (direct pg_ctl, exactly like the working manual command) ---
Mark "PostgreSQL on 55432"
$pgData = "$HOME\tools\pgdata"
if ($pgBin) {
    if (Test-Port 55432) {
        Mark "PostgreSQL already listening on 55432"
    } else {
        if (-not (Test-Path "$pgData\PG_VERSION")) {
            Mark "initdb first run ..."
            & "$pgBin\initdb.exe" -D $pgData -U recruitflow --auth=trust
        }
        Mark "pg_ctl start (direct, -w -t 20) ..."
        & "$pgBin\pg_ctl.exe" -D $pgData -o "-p 55432 -h 127.0.0.1" -l "$HOME\tools\pg.log" -w -t 20 start
        Wait-Service "postgres" 55432 30 | Out-Null
    }
    # Ensure role + database exist (idempotent; password reset fixes auth).
    if (Test-Port 55432) {
        $env:PGPASSWORD = "recruitflow"
        & "$pgBin\psql.exe" -w -h 127.0.0.1 -p 55432 -U postgres -d postgres -tAc "SELECT 1" 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            & "$pgBin\psql.exe" -w -h 127.0.0.1 -p 55432 -U postgres -d postgres -c "DO `$`$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='recruitflow') THEN CREATE ROLE recruitflow LOGIN PASSWORD 'recruitflow' SUPERUSER; ELSE ALTER ROLE recruitflow WITH PASSWORD 'recruitflow' SUPERUSER; END IF; END `$`$" | Out-Null
            & "$pgBin\createdb.exe" -w -h 127.0.0.1 -p 55432 -U postgres -O recruitflow recruitflow_local 2>$null
            Mark "Database recruitflow_local ready (user recruitflow)"
        } else {
            Mark "WARNING: psql as postgres failed - if backend cannot connect, check DB user/password"
        }
        Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    }
} else { Mark "WARNING: portable PostgreSQL not found - start PostgreSQL on 55432 yourself" }

# --- Services in dependency order ---
$services = @(
    @{ Name = "config-server";        Port = 9888; Args = "--spring.profiles.active=native,local" },
    @{ Name = "eureka-server";        Port = 9761; Args = "--spring.profiles.active=local" },
    @{ Name = "ai-service";           Port = 9081; Args = "--spring.profiles.active=local" },
    @{ Name = "candidate-service";    Port = 9082; Args = "--spring.profiles.active=local" },
    @{ Name = "matching-service";     Port = 9083; Args = "--spring.profiles.active=local" },
    @{ Name = "job-service";          Port = 9084; Args = "--spring.profiles.active=local" },
    @{ Name = "enrichment-service";   Port = 9085; Args = "--spring.profiles.active=local" },
    @{ Name = "workflow-service";     Port = 9086; Args = "--spring.profiles.active=local" },
    @{ Name = "notification-service"; Port = 9087; Args = "--spring.profiles.active=local" },
    @{ Name = "api-gateway";          Port = 9080; Args = "--spring.profiles.active=local" }
)

# --- Build if jars missing or -Rebuild (visible, in this window) ---
$needBuild = $Rebuild.IsPresent
if (-not $needBuild) {
    foreach ($svc in $services) {
        if (-not (Test-Path (Join-Path $Root "$($svc.Name)\target\$($svc.Name)-0.0.1-SNAPSHOT.jar"))) { $needBuild = $true; break }
    }
}
if ($needBuild) {
    Mark "Building backend: mvn -DskipTests package ..."
    mvn -DskipTests package
    if ($LASTEXITCODE -ne 0) { Mark "ERROR: Maven build failed. Fix build, then rerun."; exit 1 }
    Mark "Build done"
} else { Mark "Backend jars present - build skipped (use -Rebuild to force)" }

# --- Start each service in its OWN visible window, wait, then next ---
$total = $services.Count + 1
$i = 0
foreach ($svc in $services) {
    $i++
    if (Test-Port $svc.Port) { Mark "[$i/$total] $($svc.Name) already running on $($svc.Port) - skipping"; continue }
    $jar = Join-Path $Root "$($svc.Name)\target\$($svc.Name)-0.0.1-SNAPSHOT.jar"
    if (-not (Test-Path $jar)) { Mark "WARNING: missing $jar - skipping $($svc.Name)"; continue }
    Mark "[$i/$total] Starting $($svc.Name) in its own window (port $($svc.Port)) ..."
    $title = "RecruitFlow - $($svc.Name) :$($svc.Port)"
    $cmd = "`$Host.UI.RawUI.WindowTitle = '$title'; Set-Location '$Root'; " +
           "Write-Host '=== $title ===' -ForegroundColor Cyan; " +
           "java -Xms32m -Xmx192m -XX:+UseSerialGC -jar '$jar' $($svc.Args)"
    $proc = Start-Process powershell -ArgumentList "-NoExit", "-Command", $cmd -PassThru
    "$($svc.Name)=$($proc.Id)" | Out-File $winPidFile -Append -Encoding ascii
    Wait-Service $svc.Name $svc.Port 180 | Out-Null
}

# --- Frontend in its own visible window ---
$i++
if (Test-Port 5174) {
    Mark "[$i/$total] Frontend already running on 5174 - skipping"
} else {
    $frontendDir = Join-Path $Root "frontend"
    $needNpm = -not (Test-Path "$frontendDir\node_modules\pdfjs-dist\build\pdf.worker.min.mjs")
    Mark "[$i/$total] Starting frontend in its own window (port 5174) ..."
    $feCmd = "`$Host.UI.RawUI.WindowTitle = 'RecruitFlow - frontend :5174'; Set-Location '$frontendDir'; " +
             $(if ($needNpm) { "npm install; " } else { "" }) + "npm run dev"
    $proc = Start-Process powershell -ArgumentList "-NoExit", "-Command", $feCmd -PassThru
    "frontend=$($proc.Id)" | Out-File $winPidFile -Append -Encoding ascii
    Wait-Service "frontend" 5174 120 | Out-Null
}

Mark "READY  Frontend http://localhost:5174   Gateway http://localhost:9080"
Mark "Each service log is live in its own window. Stop all: .\stop-all-laptop.ps1"
