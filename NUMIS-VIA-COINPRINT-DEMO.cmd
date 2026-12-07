@echo off
setlocal
cd /d "%~dp0"
set "NUMIS_DEMO_NODE="
for /f "delims=" %%N in ('where node.exe 2^>nul') do if not defined NUMIS_DEMO_NODE set "NUMIS_DEMO_NODE=%%N"
if not defined NUMIS_DEMO_NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NUMIS_DEMO_NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NUMIS_DEMO_NODE for /d %%R in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime.*") do if exist "%%~R\dependencies\node\bin\node.exe" set "NUMIS_DEMO_NODE=%%~R\dependencies\node\bin\node.exe"
if not defined NUMIS_DEMO_NODE (
 echo Node.js 22 alebo novsi nie je dostupny. Stanica ani archiv sa nemenili.
 pause
 exit /b 1
)
"%NUMIS_DEMO_NODE%" "scripts\launch-offline-demo.mjs"
if errorlevel 1 pause
endlocal
