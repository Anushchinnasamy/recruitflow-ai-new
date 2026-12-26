# RecruitFlow AI - Gemini key setup (run from recruitflow-ai folder)
$secure = Read-Host "Paste Gemini API key" -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
if (-not $key) { Write-Host "No key entered."; exit 1 }
$env:GEMINI_API_KEY = $key
$env:GEMINI_MODEL = "gemini-2.0-flash"
[Environment]::SetEnvironmentVariable("GEMINI_API_KEY", $key, "User")
[Environment]::SetEnvironmentVariable("GEMINI_MODEL", "gemini-2.0-flash", "User")
Write-Host "Gemini key saved for your Windows user. Close and reopen PowerShell, then start backend."
Write-Host "Verify (shows only length):"
Write-Host ("GEMINI_API_KEY length = " + $env:GEMINI_API_KEY.Length)
