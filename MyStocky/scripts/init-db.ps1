# SMP Lite 1.0 - Create an unversioned SQLite bootstrap for MigrationRunner
param(
    [string]$OutputPath,
    [switch]$Force
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path "$PSScriptRoot\.."
$backendRoot = Resolve-Path "$PSScriptRoot\..\..\MyStocky_backend"
$schemaFile = "$backendRoot\src\main\resources\schema.sql"
if (-not $OutputPath) {
    $OutputPath = Join-Path $root "resources\smplite.db"
}
$dbPath = [System.IO.Path]::GetFullPath($OutputPath)
$outputDir = Split-Path -Parent $dbPath

if (-not (Test-Path $schemaFile)) {
    throw "Canonical SQLite schema not found: $schemaFile"
}

# Use explicit path to sqlite3
$sqlite3 = "C:\Users\DELL\AppData\Local\Temp\sqlite-tools\sqlite3.exe"
if (-not (Test-Path $sqlite3)) {
    Write-Output ">>> Downloading SQLite3 CLI..."
    $url = "https://www.sqlite.org/2025/sqlite-tools-win-x64-3490100.zip"
    $zip = "$env:TEMP\sqlite.zip"; $extract = "$env:TEMP\sqlite-tools"
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    if (-not (Test-Path $extract)) { New-Item -ItemType Directory -Path $extract -Force | Out-Null }
    Expand-Archive -Path $zip -DestinationPath $extract -Force
    $sqlite3 = "$extract\sqlite3.exe"
    if (-not (Test-Path $sqlite3)) { throw "sqlite3.exe not found" }
    Write-Output "Downloaded: $sqlite3"
}

New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
if ((Test-Path -LiteralPath $dbPath) -and -not $Force) {
    throw "Refusing to replace existing SQLite seed: $dbPath. Pass -Force only after preserving the current file."
}
if (Test-Path -LiteralPath $dbPath) { Remove-Item -LiteralPath $dbPath -Force }

Write-Output ">>> Creating database: smplite.db"
Write-Output "Schema: $schemaFile"
Write-Output "Bootstrap version: 0 (MigrationRunner applies V1 through the latest migration on startup)"

$sql = Get-Content -LiteralPath $schemaFile -Raw
$dbo = "`"$dbPath`""

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $sqlite3
$psi.Arguments = $dbo
$psi.RedirectStandardInput = $true
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$proc.StandardInput.Write($sql)
$proc.StandardInput.Close()
$proc.WaitForExit()

if ($proc.ExitCode -ne 0) {
    Write-Error "Schema init failed (exit: $($proc.ExitCode))"
    exit 1
}

# Verify tables
$psi2 = New-Object System.Diagnostics.ProcessStartInfo
$psi2.FileName = $sqlite3
$psi2.Arguments = "$dbo .tables"
$psi2.RedirectStandardOutput = $true
$psi2.UseShellExecute = $false
$psi2.CreateNoWindow = $true
$proc2 = [System.Diagnostics.Process]::Start($psi2)
$tablesRaw = $proc2.StandardOutput.ReadToEnd()
$proc2.WaitForExit()

# Verify indexes
$psi3 = New-Object System.Diagnostics.ProcessStartInfo
$psi3.FileName = $sqlite3
$psi3.Arguments = "$dbo `"SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%';`""
$psi3.RedirectStandardOutput = $true
$psi3.UseShellExecute = $false
$psi3.CreateNoWindow = $true
$proc3 = [System.Diagnostics.Process]::Start($psi3)
$indexCount = $proc3.StandardOutput.ReadToEnd().Trim()
$proc3.WaitForExit()

# Verify schema version
$psi4 = New-Object System.Diagnostics.ProcessStartInfo
$psi4.FileName = $sqlite3
$psi4.Arguments = "$dbo `"SELECT COALESCE(MAX(version), 0) FROM database_version;`""
$psi4.RedirectStandardOutput = $true
$psi4.UseShellExecute = $false
$psi4.CreateNoWindow = $true
$proc4 = [System.Diagnostics.Process]::Start($psi4)
$currentSchemaVersion = $proc4.StandardOutput.ReadToEnd().Trim()
$proc4.WaitForExit()

if ($currentSchemaVersion -ne "0") {
    throw "Bootstrap SQLite seed must remain unversioned so MigrationRunner applies V1 onward. Got $currentSchemaVersion"
}

$fileSize = (Get-Item $dbPath).Length
$tableList = $tablesRaw.Trim() -split "\s+"

Write-Output "<<< Database created successfully"
Write-Output "    Tables: $($tableList.Count)"
Write-Output "    Indexes: $indexCount"
Write-Output "    Bootstrap version: $currentSchemaVersion"
Write-Output "    Size: $([math]::Round($fileSize / 1KB)) KB"
Write-Output "    Path: $dbPath"
