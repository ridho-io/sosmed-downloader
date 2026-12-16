$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$env:Path = "$env:LOCALAPPDATA\Programs\Python\Python312;$env:LOCALAPPDATA\Programs\Python\Python312\Scripts;$env:LOCALAPPDATA\Programs\nodejs;$env:LOCALAPPDATA\Programs\ffmpeg\bin;$env:Path"

Write-Host "Running Fetchly backend tests..." -ForegroundColor Cyan
Push-Location (Join-Path $root "backend")
& ".\.venv\Scripts\pytest.exe" -v
Pop-Location

Write-Host "Building Fetchly frontend..." -ForegroundColor Cyan
Push-Location (Join-Path $root "frontend")
& npm.cmd run build
Pop-Location
