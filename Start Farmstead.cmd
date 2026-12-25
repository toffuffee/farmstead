@echo off
cd /d "%~dp0"
if not exist node_modules\vite call npm ci
if errorlevel 1 goto failed
choice /C SCU /T 5 /D S /M "Start [S], choose game folder [C] or update game and build site [U]"
if errorlevel 3 goto update
if not errorlevel 2 goto start
call npm run choose-game
if errorlevel 1 goto failed
:start
call npm start
goto failed
:update
call npm run update-game
if errorlevel 1 goto failed
start "" "%~dp0release"
exit /b 0
:failed
if errorlevel 1 pause
