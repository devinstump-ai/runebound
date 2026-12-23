@echo off
cd /d "%~dp0"
echo Opening RUNEBOUND at http://127.0.0.1:2567/
echo Keep this window open during play. Press Ctrl+C here to stop.
node tools/local.mjs tools/open.mjs
pause
