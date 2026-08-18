$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Python = "$ProjectRoot\backend\.venv\Scripts\python.exe"
if (-not (Test-Path $Python)) { throw "Önce .\setup.ps1 çalıştırın." }
if (-not (Test-Path "$ProjectRoot\frontend\node_modules")) { throw "Önce .\setup.ps1 çalıştırın." }

$Backend = Start-Process -FilePath $Python -ArgumentList "run.py" -WorkingDirectory "$ProjectRoot\backend" -WindowStyle Hidden -PassThru
$Frontend = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory "$ProjectRoot\frontend" -WindowStyle Hidden -PassThru
$ProcessIds = @($Backend.Id, $Frontend.Id)

Write-Host "WatchTrack çalışıyor: http://localhost:5173" -ForegroundColor Green
Write-Host "Durdurmak için bu pencerede Ctrl+C kullanın."
try { Wait-Process -Id $ProcessIds } finally {
    Stop-Process -Id $ProcessIds -ErrorAction SilentlyContinue
}

