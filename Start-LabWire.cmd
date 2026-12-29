@echo off
rem Double-click to start LabWire. Uses npm.cmd, so PowerShell script rules do not matter.
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm.cmd install || (pause & exit /b 1)
call npm.cmd run build || (pause & exit /b 1)
call npm.cmd run dev -- --open
pause
