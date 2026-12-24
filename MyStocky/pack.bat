call npm run pack:preflight
if %errorlevel% neq 0 exit /b %errorlevel%
call npm run pack:init-db
if %errorlevel% neq 0 exit /b %errorlevel%
call npm run pack:assets
if %errorlevel% neq 0 exit /b %errorlevel%
call npm run bundle:backend
if %errorlevel% neq 0 exit /b %errorlevel%
call npm run bundle:jre
if %errorlevel% neq 0 exit /b %errorlevel%
call npx electron-builder --win nsis
if %errorlevel% neq 0 exit /b %errorlevel%
call npm run pack:postcheck
if %errorlevel% neq 0 exit /b %errorlevel%
