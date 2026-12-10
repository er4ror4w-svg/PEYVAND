@echo off
title PEYVAND - Local Server Launcher
echo ==================================================
echo   PEYVAND (پیوند) - Local Server Launcher
echo ==================================================
echo.
where python >nul 2>nul
if %errorlevel%==0 (
  echo Starting local server on http://localhost:8080 ...
  start http://localhost:8080/index.html
  python -m http.server 8080
  goto :eof
)
where py >nul 2>nul
if %errorlevel%==0 (
  echo Starting local server on http://localhost:8080 ...
  start http://localhost:8080/index.html
  py -m http.server 8080
  goto :eof
)
echo Python not found. Opening index.html directly in your default browser...
start index.html
