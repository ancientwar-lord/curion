# Curion one-command launcher (Windows PowerShell, using uv)
$ErrorActionPreference = "Stop"

# Kill any stale/zombie process still holding port 8000
$stalePids = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique
foreach ($procId in $stalePids) {
    if ($procId -and $procId -gt 0) {
        Write-Host "Cleaning up stale process on port 8000 (PID $procId)..." -ForegroundColor Yellow
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    }
}

Write-Host "Starting Curion Backend (FastAPI + Relate via uv)..." -ForegroundColor Cyan
$backend = Start-Process -PassThru -NoNewWindow -FilePath "uv" -ArgumentList "run --project backend uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1 --reload --reload-dir backend --reload-exclude logs"

Write-Host "Starting Curion Frontend (Next.js)..." -ForegroundColor Green
try {
    Push-Location frontend
    npm run dev
} finally {
    Pop-Location
    if ($backend -and !$backend.HasExited) {
        taskkill /PID $backend.Id /T /F 2>$null | Out-Null
    }
}
