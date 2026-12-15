@echo off
setlocal
cd /d "%~dp0"
rem Builds the page and runs the server in this window on http://127.0.0.1:9000.
rem Started by a double click: the window stays up after a failure, so its message can be read
set "ACRYLDAW_WAIT="
if "%~1"=="" if not defined ACRYLDAW_NO_PAUSE echo %cmdcmdline% | find /i "%~nx0" >nul && set "ACRYLDAW_WAIT=1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch.ps1" -Mode prod %*
exit /b %errorlevel%
