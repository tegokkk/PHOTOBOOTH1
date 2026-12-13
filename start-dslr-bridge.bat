@echo off
setlocal enabledelayedexpansion
title POINTER BOOTH - DSLR Camera Bridge
cd /d "%~dp0"

echo =========================================================
echo        POINTER BOOTH - LAUNCHER DSLR BRIDGE (LAPTOP)
echo =========================================================
echo.
echo Pilih mode kamera:
echo   [1] DSLR Asli (Windows - digiCamControl)
echo   [2] Mode Simulasi / Tes (Tanpa kamera DSLR)
echo.
set /p MODE_CHOICE="Ketik 1 atau 2 lalu tekan Enter [default 2]: "
if "%MODE_CHOICE%"=="1" (
  set "DSLR_DRIVER=digicamcontrol"
) else (
  set "DSLR_DRIVER=mock"
)

echo.
echo Mode dipilih: %DSLR_DRIVER%
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js belum terpasang di laptop ini.
  echo Silakan install Node.js LTS dari https://nodejs.org lalu coba lagi.
  pause
  exit /b 1
)

where cloudflared >nul 2>nul
if errorlevel 1 (
  echo [INFO] cloudflared belum terpasang.
  echo cloudflared diperlukan agar web HTTPS ^(Vercel^) di iPad bisa terhubung ke laptop ini.
  echo.
  set /p INSTALL_CF="Install cloudflared otomatis sekarang lewat winget? ^(Y/N^) [Y]: "
  if /i not "!INSTALL_CF!"=="N" (
    echo Menginstall Cloudflare Tunnel ^(cloudflared^)...
    winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
    echo.
    echo [SELESAI] Jika perintah di atas berhasil, tutup jendela ini lalu klik 2x start-dslr-bridge.bat lagi.
    pause
    exit /b 0
  )
)

echo Menjalankan DSLR Bridge di port 4123...
start "Pointer Booth DSLR Server" /min cmd /c "set DSLR_DRIVER=%DSLR_DRIVER%&& node scripts\dslr-bridge-server.mjs"

timeout /t 2 /nobreak >nul

where cloudflared >nul 2>nul
if errorlevel 1 (
  echo.
  echo =========================================================
  echo   DSLR Bridge berjalan dalam mode LAN ^(HTTP^).
  echo   Cek jendela "Pointer Booth DSLR Server" untuk melihat IP LAN.
  echo   Tutup jendela tersebut jika sudah selesai.
  echo =========================================================
  pause
  exit /b 0
)

echo.
echo =========================================================
echo   Membuka HTTPS Tunnel untuk iPad ^(Web Deployed / Vercel^)...
echo   Cari alamat: https://xxxx.trycloudflare.com di bawah ini,
echo   lalu masukkan ke "Pengaturan Kamera & DSLR Bridge" di iPad.
echo   Biarkan jendela ini tetap terbuka selama acara berlangsung.
echo =========================================================
echo.
cloudflared tunnel --url http://localhost:4123

echo.
echo Tunnel berhenti. Menutup DSLR Bridge...
taskkill /fi "WINDOWTITLE eq Pointer Booth DSLR Server*" /f >nul 2>nul
pause
