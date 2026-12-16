@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0chay-kiem-thu.ps1"
echo.
echo (Co the xem bang ket qua chi tiet: chay chay-demo.bat roi mo http://localhost:8000/tests/)
pause
