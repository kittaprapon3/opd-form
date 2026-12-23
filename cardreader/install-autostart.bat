@echo off
rem Start the OPD card reader automatically (minimized) when this user logs in.
set "T=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\opd-card-reader.bat"
> "%T%" echo @start "OPD card reader" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0opd-card-reader.ps1"
echo Installed. The card reader will start automatically at login.
start "OPD card reader" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0opd-card-reader.ps1"
pause
