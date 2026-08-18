$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

Set-Location "$ProjectRoot\backend"
if (-not (Test-Path ".venv")) { python -m venv .venv }
& ".\.venv\Scripts\python.exe" -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "pip güncellenemedi." }
& ".\.venv\Scripts\python.exe" -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "Backend bağımlılıkları kurulamadı." }
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
& ".\.venv\Scripts\python.exe" -m flask --app run.py db upgrade
if ($LASTEXITCODE -ne 0) { throw "Veritabanı migration'ı uygulanamadı." }
& ".\.venv\Scripts\python.exe" -m flask --app run.py seed
if ($LASTEXITCODE -ne 0) { throw "Demo verisi eklenemedi." }

Set-Location "$ProjectRoot\frontend"
npm install
if ($LASTEXITCODE -ne 0) { throw "Frontend bağımlılıkları kurulamadı." }
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }

Write-Host "WatchTrack kurulumu tamamlandı." -ForegroundColor Green
Write-Host "Çalıştırmak için: .\start.ps1"
