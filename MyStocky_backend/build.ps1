param(
    [switch]$SkipTests,
    [switch]$Clean = $true
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Definition

Write-Host "======================================" -ForegroundColor Cyan
Write-Host " MyStocky - Build & Package Script   " -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan

# Phase 1: Clean
if ($Clean) {
    Write-Host "`n[1/4] Cleaning..." -ForegroundColor Yellow
    & "$root\mvnw.cmd" clean -q
    if ($LASTEXITCODE -ne 0) { throw "Clean failed" }
}

# Phase 2: Tests
if (-not $SkipTests) {
    Write-Host "`n[2/4] Running tests..." -ForegroundColor Yellow
    $testResult = & "$root\mvnw.cmd" test 2>&1
    $testResult | Select-String -Pattern "Tests run:|BUILD|FAILURE"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "`nTESTS FAILED. Aborting package." -ForegroundColor Red
        exit 1
    }
    Write-Host "Tests passed." -ForegroundColor Green
} else {
    Write-Host "`n[2/4] Skipping tests." -ForegroundColor DarkGray
}

# Phase 3: Package
Write-Host "`n[3/4] Packaging..." -ForegroundColor Yellow
$packageArgs = @("package", "-DskipTests")
& "$root\mvnw.cmd" @packageArgs -q 2>&1
if ($LASTEXITCODE -ne 0) { throw "Package failed" }

# Phase 4: Locate artifact
Write-Host "`n[4/4] Locating artifact..." -ForegroundColor Yellow
$jar = Get-ChildItem -Path "$root\target" | Where-Object { $_.Name -like "*.jar" -and $_.Name -notlike "*-sources.jar" -and $_.Name -notlike "*-javadoc.jar" } | Select-Object -First 1
if (-not $jar) {
    throw "No JAR found in target/"
}

Write-Host "`n======================================" -ForegroundColor Cyan
Write-Host " BUILD SUCCESSFUL" -ForegroundColor Green
Write-Host " Artifact : $($jar.FullName)" -ForegroundColor White
Write-Host " Size     : $('{0:N2}' -f ($jar.Length / 1MB)) MB" -ForegroundColor White
Write-Host "======================================" -ForegroundColor Cyan
