@echo off
setlocal
set "ROOT=%~dp0.."
set "OUT=%ROOT%\dist-public"
if exist "%OUT%" rmdir /s /q "%OUT%"
mkdir "%OUT%"
robocopy "%ROOT%" "%OUT%" /E /XD .git tools admin dist-public reference demo site-access-live /XF shop-admin.html editor.html data-center.html site-access-admin.js product-management-admin.js product-management-admin.css *.bat *.ps1 >nul
set "RC=%ERRORLEVEL%"
if %RC% GEQ 8 exit /b %RC%
if exist "%OUT%\assets\reference" rmdir /s /q "%OUT%\assets\reference"
rem Keep owner-approved labeled sample shoe images used by public shop cards
echo Built public package: %OUT%
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0amo-public-qa.ps1" -Root "%OUT%"
exit /b %errorlevel%
