@echo off
title Portfolio Studio - Reyhan Abelard CMS
cd /d "%~dp0"
echo Menjalankan Portfolio Studio di http://127.0.0.1:4321/admin ...
start "" "http://127.0.0.1:4321/admin"
"C:\Program Files\nodejs\node.exe" "_admin\server.js"
pause
