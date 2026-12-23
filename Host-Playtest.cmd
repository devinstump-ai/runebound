@echo off
cd /d "%~dp0"
echo This starts a temporary public RUNEBOUND website via Cloudflare.
echo Anyone with the website link can open it. Press Ctrl+C to stop.
node tools/local.mjs tools/playtest.mjs
pause
