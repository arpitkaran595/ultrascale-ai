@echo off
title UltraScale AI - Launcher
echo ===================================================
echo            UltraScale AI - Local Launcher          
echo ===================================================
echo.
echo [1/2] Syncing dependencies and checking updates...
call npm install
echo.
echo [2/2] Launching local Vite server...
echo.
:: Open web browser automatically after starting dev server
start "" "http://localhost:5173"
call npm run dev
pause
