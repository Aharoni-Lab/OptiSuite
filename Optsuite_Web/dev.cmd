@echo off
rem Same as "make", for Windows without make.
setlocal
cd /d "%~dp0frontend" || exit /b 1

if not exist ".env" (
    copy .env.example .env >NUL || exit /b 1
    echo Created frontend\.env. Add your Supabase URL and key there to use accounts and reports.
)

if not exist "node_modules\.package-lock.json" (
    call npm install || exit /b 1
)

call npm run dev
exit /b %ERRORLEVEL%
