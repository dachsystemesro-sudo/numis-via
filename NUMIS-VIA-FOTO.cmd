@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
 echo Chyba: vyzaduje sa uz nainstalovany Node.js 22 alebo 24.
 pause
 exit /b 1
)
node.exe scripts\photo-station-server.mjs
echo Stanica bola ukoncena. Ziadne zdrojove fotografie sa nemazali.
pause
