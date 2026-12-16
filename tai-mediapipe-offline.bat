@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Tai MediaPipe ve thu muc mp\ de demo chay khong can Internet (khoang 15 MB)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tai-mediapipe-offline.ps1"
pause
