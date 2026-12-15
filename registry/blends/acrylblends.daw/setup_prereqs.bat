@echo off
setlocal
cd /d "%~dp0"
rem Started by a double click (cmd /c "this.bat", no arguments): the script waits for Enter at the end, so the window stays readable
set "ACRYLDAW_WAIT="
if "%~1"=="" if not defined ACRYLDAW_NO_PAUSE echo %cmdcmdline% | find /i "%~nx0" >nul && set "ACRYLDAW_WAIT=1"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup_prereqs.ps1" %*
exit /b %errorlevel%
