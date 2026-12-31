@echo off
setlocal
cd /d "%~dp0"

if exist "%~dp0.tools\nodejs" set "PATH=%~dp0.tools\nodejs;%PATH%"
if exist "%~dp0.tools\cloudflared" set "PATH=%~dp0.tools\cloudflared;%PATH%"
if exist "C:\Program Files\nodejs" set "PATH=%PATH%;C:\Program Files\nodejs"
if exist "C:\Program Files (x86)\cloudflared" set "PATH=%PATH%;C:\Program Files (x86)\cloudflared"
if exist "C:\Program Files\cloudflared" set "PATH=%PATH%;C:\Program Files\cloudflared"
if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links" set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WinGet\Links"

where node >nul 2>&1
if errorlevel 1 (
  echo [FOUT] Node.js is niet gevonden in PATH of C:\Program Files\nodejs.
  pause
  exit /b 1
)

if not exist "server\node_modules" (
  echo [KerstQuiz] Server dependencies installeren...
  call npm --prefix server install
  if errorlevel 1 (
    echo [FOUT] Server npm install mislukt.
    pause
    exit /b 1
  )
)

if not exist "client\node_modules" (
  echo [KerstQuiz] Client dependencies installeren...
  call npm --prefix client install
  if errorlevel 1 (
    echo [FOUT] Client npm install mislukt.
    pause
    exit /b 1
  )
)

rem Bouw opnieuw zodra de code nieuwer is dan de gebouwde versie
powershell -NoProfile -Command "$b = Get-Item 'server/dist/server/src/index.js' -EA 0; if (-not $b -or (@(Get-ChildItem server/src, shared -Recurse -File -EA 0) + @(Get-Item server/tsconfig.json -EA 0) | Where-Object LastWriteTime -gt $b.LastWriteTime)) { exit 1 }"
if errorlevel 1 (
  echo [KerstQuiz] Server bouwen, even geduld...
  call npm --prefix server run build
  if errorlevel 1 (
    if not exist "server\dist\server\src\index.js" (
      echo [FOUT] Server build mislukt.
      pause
      exit /b 1
    )
    echo [LET OP] Server build mislukt. De quiz start met de vorige versie.
    pause
  )
)

powershell -NoProfile -Command "$b = Get-Item 'client/dist/index.html' -EA 0; if (-not $b -or (@(Get-ChildItem client/src, client/public, shared -Recurse -File -EA 0) + @(Get-Item client/index.html, client/*.config.*, client/tsconfig*.json -EA 0) | Where-Object LastWriteTime -gt $b.LastWriteTime)) { exit 1 }"
if errorlevel 1 (
  echo [KerstQuiz] Client bouwen, even geduld...
  call npm --prefix client run build
  if errorlevel 1 (
    if not exist "client\dist\index.html" (
      echo [FOUT] Client build mislukt.
      pause
      exit /b 1
    )
    echo [LET OP] Client build mislukt. De quiz start met de vorige versie.
    pause
  )
)

echo.
echo ===================================================
echo   KerstQuiz Live wordt gestart op poort 3000...
echo   Host dashboard: http://localhost:3000/host
echo   Sluit dit venster om de quizserver te stoppen.
echo ===================================================
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000/host"
node server\dist\server\src\index.js
pause
