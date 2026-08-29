$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$WatchTrackUrl = "http://localhost:5173"
$Python = "$ProjectRoot\backend\.venv\Scripts\python.exe"

function Test-WatchTrackRunning {
    try {
        $Response = Invoke-WebRequest -UseBasicParsing -Uri $WatchTrackUrl -TimeoutSec 1
        return $Response.StatusCode -eq 200
    } catch {
        return $false
    }
}

if (Test-WatchTrackRunning) {
    Write-Host "WatchTrack zaten çalışıyor: $WatchTrackUrl" -ForegroundColor Green
    Start-Process $WatchTrackUrl
    return
}

if (-not (Test-Path $Python)) { throw "Önce .\setup.ps1 çalıştırın." }
if (-not (Test-Path "$ProjectRoot\frontend\node_modules")) { throw "Önce .\setup.ps1 çalıştırın." }

$Backend = Start-Process -FilePath $Python -ArgumentList "run.py" -WorkingDirectory "$ProjectRoot\backend" -WindowStyle Hidden -PassThru
$Frontend = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory "$ProjectRoot\frontend" -WindowStyle Hidden -PassThru
$ProcessIds = @($Backend.Id, $Frontend.Id)

Write-Host "WatchTrack başlatılıyor: $WatchTrackUrl" -ForegroundColor Green
Write-Host "Durdurmak için bu pencerede Ctrl+C kullanın."
for ($Attempt = 0; $Attempt -lt 20; $Attempt++) {
    if (Test-WatchTrackRunning) {
        Start-Process $WatchTrackUrl
        break
    }
    Start-Sleep -Milliseconds 500
}
try { Wait-Process -Id $ProcessIds } finally {
    Stop-Process -Id $ProcessIds -ErrorAction SilentlyContinue
}
