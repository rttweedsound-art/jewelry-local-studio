@echo off
chcp 65001 >nul
title Jewelry Local Studio
cd /d "%~dp0"

echo.
echo   ==========================================
echo     Jewelry Local Studio (100%% Local PC)
echo   ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [!] Node.js is not installed.
  echo   Please install Node.js 20 LTS or newer from https://nodejs.org
  echo   then double-click Start-Windows.bat again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo   [1/2] Installing desktop dependencies for first launch...
  call npm install
  if errorlevel 1 (
    echo   [!] npm install failed. Check your internet connection and retry.
    pause
    exit /b 1
  )
)

echo   [2/2] Starting Jewelry Local Studio desktop app...
call npm run desktop
if errorlevel 1 (
  echo.
  echo   [!] Desktop app exited with an error.
  pause
)
