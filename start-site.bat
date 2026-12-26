@echo off
rem ============================================================
rem  Start the local static server (port 8123) and open the site.
rem  Close the minimized PowerShell window to stop the server.
rem  Equivalent manual command:
rem    powershell -ExecutionPolicy Bypass -File tools\serve.ps1 -Port 8123
rem ============================================================
cd /d "%~dp0"
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\serve.ps1" -Port 8123
ping -n 2 127.0.0.1 >nul
start "" "http://localhost:8123/index.html"
