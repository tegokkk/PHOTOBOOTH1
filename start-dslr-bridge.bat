@echo off
setlocal enabledelayedexpansion
title POINTER BOOTH - Auto-Connect DSLR Bridge
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js belum terpasang di laptop ini.
  echo Silakan install Node.js LTS dari https://nodejs.org lalu coba lagi.
  pause
  exit /b 1
)

set "CF_BIN="
for /f "delims=" %%i in ('where cloudflared 2^>nul') do if not defined CF_BIN set "CF_BIN=%%i"
if not defined CF_BIN if exist "C:\Program Files (x86)\cloudflared\cloudflared.exe" set "CF_BIN=C:\Program Files (x86)\cloudflared\cloudflared.exe"
if not defined CF_BIN if exist "C:\Program Files\cloudflared\cloudflared.exe" set "CF_BIN=C:\Program Files\cloudflared\cloudflared.exe"
if not defined CF_BIN if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe" set "CF_BIN=%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe"

if not defined CF_BIN (
  echo [INFO] cloudflared belum terpasang. Menginstall otomatis lewat winget...
  winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
)

node scripts\dslr-bridge-launcher.mjs
pause
