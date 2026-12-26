#requires -Version 5.1
<#
  Paani Alert - start the backend and frontend locally.

  Usage (from the paani-alert folder):
      powershell -ExecutionPolicy Bypass -File .\start-paani.ps1

  What it does:
    - Checks that the Python virtualenv, backend/.env, node_modules and frontend/.env.local exist,
      creating/copying them if needed.
    - Starts the API on http://localhost:8000 and the website on http://localhost:3000,
      each in its OWN PowerShell window, so they stay alive independently.
    - Opens the website in your default browser.

  Keep the two windows open while you use the site. To stop the servers, close those windows
  or run .\stop-paani.ps1.
#>

param(
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$python = Join-Path $backend ".venv\Scripts\python.exe"

function Test-PortListening([int]$port) {
    $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    return [bool]$conn
}

# Uses curl.exe against 127.0.0.1 (avoids Windows PowerShell 5.1 Invoke-WebRequest quirks
# and localhost IPv6/IPv4 resolution issues). Falls back to a plain TCP check.
function Test-Ready([string]$url, [int]$timeoutSeconds) {
    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    if ($curl) {
        $code = & $curl.Source --noproxy "*" -s -o NUL -w "%{http_code}" --max-time $timeoutSeconds $url 2>$null
        return ("$code".Trim() -eq "200")
    }
    try {
        $uri = [Uri]$url
        $client = New-Object System.Net.Sockets.TcpClient
        $async = $client.BeginConnect("127.0.0.1", $uri.Port, $null, $null)
        if ($async.AsyncWaitHandle.WaitOne($timeoutSeconds * 1000)) {
            $client.EndConnect($async)
            $client.Close()
            return $true
        }
        $client.Close()
        return $false
    } catch {
        return $false
    }
}

Write-Host ""
Write-Host "  Paani Alert - local launcher" -ForegroundColor Cyan
Write-Host "  ----------------------------" -ForegroundColor Cyan

# ---------------------------------------------------------------- backend ----
if (Test-PortListening 8000) {
    Write-Host "  [ok]   API is already running on http://localhost:8000" -ForegroundColor Green
} else {
    if (-not (Test-Path $python)) {
        Write-Host "  [setup] Creating the Python virtual environment (first time only)..." -ForegroundColor Yellow
        Push-Location $backend
        try {
            py -m venv .venv
            if ($LASTEXITCODE -ne 0) { throw "Could not create the Python venv. Make sure Python 3.11+ (the 'py' launcher) is installed." }
            & $python -m pip install --quiet --upgrade pip
            & $python -m pip install --quiet -r requirements.txt
            if ($LASTEXITCODE -ne 0) { throw "Could not install backend dependencies from requirements.txt." }
        } finally {
            Pop-Location
        }
    }
    if (-not (Test-Path (Join-Path $backend ".env"))) {
        Copy-Item (Join-Path $backend ".env.example") (Join-Path $backend ".env")
        Write-Host "  [setup] Created backend\.env from .env.example" -ForegroundColor Yellow
    }
    if (-not (Test-Path (Join-Path $backend "data\paani.db"))) {
        Write-Host "  [setup] Loading demo data (10 reports + tanker requests)..." -ForegroundColor Yellow
        Push-Location $backend
        try { & $python seed.py --reset } finally { Pop-Location }
    }

    # No --reload: one process per server, so stopping is clean and reliable (restart the window after editing .env or backend code).
    $backendCmd = "Set-Location -LiteralPath '$backend'; Write-Host 'Paani Alert API - http://localhost:8000   (Ctrl+C or close this window to stop)' -ForegroundColor Cyan; & '$python' -m uvicorn app.main:app --port 8000"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd
    Write-Host "  [start] API window opened on http://localhost:8000" -ForegroundColor Green
}

# --------------------------------------------------------------- frontend ----
if (Test-PortListening 3000) {
    Write-Host "  [ok]   Website is already running on http://localhost:3000" -ForegroundColor Green
} else {
    if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
        Write-Host "  [setup] Installing frontend packages (first time only, may take a minute)..." -ForegroundColor Yellow
        Push-Location $frontend
        try {
            npm install --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
        } finally {
            Pop-Location
        }
    }
    if (-not (Test-Path (Join-Path $frontend ".env.local"))) {
        Copy-Item (Join-Path $frontend ".env.example") (Join-Path $frontend ".env.local")
        Write-Host "  [setup] Created frontend\.env.local (NEXT_PUBLIC_API_URL=http://localhost:8000)" -ForegroundColor Yellow
    }

    $frontendCmd = "Set-Location -LiteralPath '$frontend'; Write-Host 'Paani Alert website - http://localhost:3000   (Ctrl+C or close this window to stop)' -ForegroundColor Cyan; npm run dev"
    Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd
    Write-Host "  [start] Website window opened on http://localhost:3000" -ForegroundColor Green
}

# --------------------------------------------------------------- wait + open --
Write-Host "  [wait]  Waiting for both servers to respond (first load can take a little while)..." -ForegroundColor Yellow
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    $apiOk = Test-Ready "http://127.0.0.1:8000/api/health" 4
    # The website check compiles the first page when using `npm run dev`; allow up to 25s for it.
    $webOk = Test-Ready "http://127.0.0.1:3000/" 25
    if ($apiOk -and $webOk) { $ready = $true; break }
    Start-Sleep -Milliseconds 1000
}

if ($ready) {
    Write-Host ""
    Write-Host "  Paani Alert is ready!" -ForegroundColor Green
    Write-Host "    Website : http://localhost:3000"
    Write-Host "    Admin   : http://localhost:3000/admin   (passcode: paani-admin unless you changed it in backend\.env)"
    Write-Host "    API     : http://localhost:8000/docs"
    Write-Host ""
    Write-Host "  Keep the two server windows open. Close them (or run .\stop-paani.ps1) to stop." -ForegroundColor DarkGray
    if (-not $NoBrowser) { Start-Process "http://localhost:3000" }
} else {
    Write-Host ""
    Write-Host "  Servers did not both respond in time." -ForegroundColor Yellow
    Write-Host "  Check the two server windows for an error message (often a missing dependency or a port conflict)." -ForegroundColor Yellow
    Write-Host "  The first page load can take a few seconds; once ready, open http://localhost:3000 yourself."
    exit 1
}
