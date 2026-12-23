@echo off
title OPD card reader
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0opd-card-reader.ps1"
pause
