@echo off
cd /d "%~dp0"
echo ============================================================
echo   Assistant comptable WhatsApp - demarrage du serveur
echo   Ne ferme PAS cette fenetre pendant les tests.
echo   Pour arreter : Ctrl + C (les deux touches en meme temps)
echo ============================================================
echo.
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { Write-Host 'Le serveur tourne DEJA sur le port 3000 : rien a faire.' -ForegroundColor Green; exit 1 }"
if errorlevel 1 goto fin
npm.cmd run dev
:fin
echo.
pause
