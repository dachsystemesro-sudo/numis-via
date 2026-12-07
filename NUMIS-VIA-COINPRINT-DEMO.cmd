@echo off
setlocal
cd /d "%~dp0"
if not exist "%ProgramFiles%\nodejs\node.exe" (
  echo Node.js nie je dostupny na ocakavanom mieste. Ochrana Windows sa nemeni.
  pause
  exit /b 1
)
"%ProgramFiles%\nodejs\node.exe" scripts\coinprint-sandbox.mjs
if errorlevel 1 pause
