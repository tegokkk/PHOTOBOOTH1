@echo off
title POINTER BOOTH - Mode LAN Lokal (25 FPS Zero-Delay)
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js belum terpasang di laptop ini.
  echo Silakan install Node.js LTS dari https://nodejs.org lalu coba lagi.
  pause
  exit /b 1
)

node scripts\booth-local-launcher.mjs
pause
