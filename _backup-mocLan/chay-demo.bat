@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   Demo goi y trang phuc MOC-LAN
echo   Dang mo http://localhost:8000/ trong trinh duyet...
echo   Dong cua so nay de tat demo.
echo ==============================================
start "" "http://localhost:8000/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8000
pause
