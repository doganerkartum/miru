$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$MiruUrl = "http://localhost:5173"
$Python = "$ProjectRoot\backend\.venv\Scripts\python.exe"

function Test-MiruRunning {
    try {
        $Response = Invoke-WebRequest -UseBasicParsing -Uri $MiruUrl -TimeoutSec 1
        return $Response.StatusCode -eq 200
    } catch {
        return $false
    }
}

if (Test-MiruRunning) {
    Write-Host "Miru zaten çalışıyor: $MiruUrl" -ForegroundColor Green
    Start-Process $MiruUrl
    return
}

if (-not (Test-Path $Python)) { throw "Önce .\setup.ps1 çalıştırın." }
if (-not (Test-Path "$ProjectRoot\frontend\node_modules")) { throw "Önce .\setup.ps1 çalıştırın." }

$Backend = Start-Process -FilePath $Python -ArgumentList "run.py" -WorkingDirectory "$ProjectRoot\backend" -WindowStyle Hidden -PassThru
$Frontend = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory "$ProjectRoot\frontend" -WindowStyle Hidden -PassThru
$ProcessIds = @($Backend.Id, $Frontend.Id)

Write-Host "Miru başlatılıyor: $MiruUrl" -ForegroundColor Green
Write-Host "Durdurmak için bu pencerede Ctrl+C kullanın."
for ($Attempt = 0; $Attempt -lt 20; $Attempt++) {
    if (Test-MiruRunning) {
        Start-Process $MiruUrl
        break
    }
    Start-Sleep -Milliseconds 500
}
try { Wait-Process -Id $ProcessIds } finally {
    Stop-Process -Id $ProcessIds -ErrorAction SilentlyContinue
}
