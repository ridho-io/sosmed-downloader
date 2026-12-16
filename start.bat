@echo off
setlocal enabledelayedexpansion

title Fetchly Launcher
set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"

echo ==========================================
echo   Starting FETCHLY (Backend + Frontend)
echo ==========================================

:: Ensure per-user tools are on PATH if installed locally
if exist "%LOCALAPPDATA%\Programs\Python\Python312" set "PATH=%LOCALAPPDATA%\Programs\Python\Python312;%LOCALAPPDATA%\Programs\Python\Python312\Scripts;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\ffmpeg\bin" set "PATH=%LOCALAPPDATA%\Programs\ffmpeg\bin;%PATH%"

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python 3.12+ is required and was not found on PATH.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is required and was not found on PATH.
  pause
  exit /b 1
)

if not exist "%BACKEND%\.venv\Scripts\python.exe" (
  echo [INFO] Creating Python virtual environment...
  python -m venv "%BACKEND%\.venv"
  "%BACKEND%\.venv\Scripts\pip.exe" install -r "%BACKEND%\requirements.txt"
)

if not exist "%BACKEND%\.env" (
  copy "%BACKEND%\.env.example" "%BACKEND%\.env" >nul
)

if not exist "%FRONTEND%\node_modules" (
  echo [INFO] Installing frontend dependencies...
  pushd "%FRONTEND%"
  call npm.cmd install
  popd
)

echo [INFO] Starting FastAPI backend on http://127.0.0.1:8000 ...
start "Fetchly Backend" cmd /k "cd /d "%BACKEND%" && .venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000"

echo [INFO] Starting Vite frontend on http://127.0.0.1:5173 ...
start "Fetchly Frontend" cmd /k "cd /d "%FRONTEND%" && npm.cmd run dev"

timeout /t 3 /nobreak >nul
start "" http://127.0.0.1:5173

echo [OK] Fetchly is running. Close the Backend/Frontend windows to stop.
endlocal
