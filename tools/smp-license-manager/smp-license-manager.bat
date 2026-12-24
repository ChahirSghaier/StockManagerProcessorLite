@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
pushd "%SCRIPT_DIR%"
javac -d "." "src\SmpLicenseManager.java" 2>&1
if %ERRORLEVEL% neq 0 (
    echo Compilation failed.
    popd
    exit /b 1
)
java -cp "." SmpLicenseManager %*
popd
