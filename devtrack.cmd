@echo off
setlocal
cd /d "%~dp0"
set "PATH=%CD%\.local;%PATH%"
node scripts/windows.mjs %*

