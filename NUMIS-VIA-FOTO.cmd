@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
 echo Chyba: vyzaduje sa uz nainstalovany Node.js 22 alebo 24.
 pause
 exit /b 1
)
node.exe scripts\run-station-desktop.mjs
if errorlevel 1 (
 echo Nepodarilo sa otvorit stanicu. Ochranu Windows nemenite.
 pause
 exit /b 1
)
