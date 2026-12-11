# Curion one-command launcher (Windows PowerShell, using uv)
$ErrorActionPreference = "Stop"

Write-Host "Starting Curion Backend (FastAPI + Relate via uv)..." -ForegroundColor Cyan
$backend = Start-Process -PassThru -NoNewWindow -FilePath "uv" -ArgumentList "run --project backend uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1 --reload"

Write-Host "Starting Curion Frontend (Next.js)..." -ForegroundColor Green
try {
    Push-Location frontend
    npm run dev
} finally {
    Pop-Location
    if ($backend -and !$backend.HasExited) {
        Stop-Process -Id $backend.Id -Force
    }
}
