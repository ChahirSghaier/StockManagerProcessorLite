<#
.SYNOPSIS
    MyStocky ERR_CONNECTION_REFUSED Diagnostic
    S19.1-D â€” Purement diagnostique, aucune modification.

.DESCRIPTION
    Scanne les logs backend pour distinguer trois familles de causes :
      [1] HTTP/business failure (normal, interceptÃ© par GlobalExceptionHandler)
      [2] JVM/application termination (crash rÃ©el)
      [3] Infrastructure/process failure (SQLite lock, Hikari, etc.)

.NOTES
    Usage: .\diagnose-err-connection-refused.ps1 [-LogDir <path>]
    Default LogDir: MyStocky_backend\logs
#>

param(
    [string]$LogDir = (Join-Path $PSScriptRoot "..\MyStocky_backend\logs")
)

$ErrorActionPreference = "Continue"

# --- Resolve log directory ---
$resolvedLogDir = Resolve-Path $LogDir -ErrorAction SilentlyContinue
if (-not $resolvedLogDir) {
    Write-Host "ERROR: Log directory not found: $LogDir" -ForegroundColor Red
    exit 1
}

# --- Collect log files ---
$logFiles = Get-ChildItem -Path $resolvedLogDir -Filter "mystocky.log*" -File |
    Where-Object { $_.Extension -ne ".gz" } |
    Sort-Object LastWriteTime -Descending

$gzFiles = Get-ChildItem -Path $resolvedLogDir -Filter "mystocky.log*.gz" -File

Write-Host ""
Write-Host "=== MyStocky ERR_CONNECTION_REFUSED DIAGNOSTIC ===" -ForegroundColor Cyan
Write-Host "    Log directory : $resolvedLogDir"
Write-Host "    Text log files: $($logFiles.Count)"
Write-Host "    Gzipped files : $($gzFiles.Count) (not scanned)"
Write-Host "    Scan time     : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Write-Host ""

if ($logFiles.Count -eq 0) {
    Write-Host "WARNING: No readable log files found. Only .gz files present." -ForegroundColor Yellow
    Write-Host "    Decompress .gz files first, or check if the backend has been started." -ForegroundColor Yellow
    exit 0
}

# --- Helper: count occurrences across all log files ---
function Count-Pattern {
    param([string]$Pattern)
    $total = 0
    foreach ($f in $logFiles) {
        $matches = Select-String -Path $f.FullName -Pattern $Pattern -AllMatches -ErrorAction SilentlyContinue
        if ($matches) {
            $total += ($matches | Measure-Object).Count
        }
    }
    return $total
}

# --- Helper: find last occurrence with context ---
function Find-LastOccurrence {
    param([string]$Pattern, [int]$ContextLines = 2)
    foreach ($f in $logFiles) {
        $matches = Select-String -Path $f.FullName -Pattern $Pattern -Context 0,$ContextLines -ErrorAction SilentlyContinue
        if ($matches -and $matches.Count -gt 0) {
            $last = $matches[-1]
            return @{
                File = $f.Name
                Line = $last.LineNumber
                Text = $last.Line
            }
        }
    }
    return $null
}

# =====================================================
# [1] Backend process
# =====================================================
Write-Host "[1] Backend process" -ForegroundColor Yellow

$backendProcess = Get-Process -Name "java" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match "mystocky" -or $_.MainWindowTitle -match "mystocky" } |
    Select-Object -First 1

if (-not $backendProcess) {
    # Fallback: any java process
    $backendProcess = Get-Process -Name "java" -ErrorAction SilentlyContinue | Select-Object -First 1
}

if ($backendProcess) {
    Write-Host "    Status         : RUNNING (PID $($backendProcess.Id))" -ForegroundColor Green
    Write-Host "    Working set    : $([math]::Round($backendProcess.WorkingSet64 / 1MB, 1)) MB"
    Write-Host "    Start time     : $($backendProcess.StartTime)"
} else {
    Write-Host "    Status         : NO JAVA PROCESS FOUND" -ForegroundColor Red
}

Write-Host ""

# =====================================================
# [2] JVM crash indicators
# =====================================================
Write-Host "[2] JVM crash indicators" -ForegroundColor Yellow

$oomCount = Count-Pattern "OutOfMemoryError"
$stackOverflow = Count-Pattern "StackOverflowError"
$fatalJvm = Count-Pattern "Fatal error|A fatal exception|hs_err_pid"
$appRunFailed = Count-Pattern "Application run failed"
$processExited = Count-Pattern "Process exited|Shutting down|JVM is shutting down"

Write-Host "    OutOfMemoryError   : $oomCount" -ForegroundColor $(if ($oomCount -gt 0) {"Red"} else {"Green"})
Write-Host "    StackOverflowError : $stackOverflow" -ForegroundColor $(if ($stackOverflow -gt 0) {"Red"} else {"Green"})
Write-Host "    Fatal JVM error    : $fatalJvm" -ForegroundColor $(if ($fatalJvm -gt 0) {"Red"} else {"Green"})
Write-Host "    Application run failed : $appRunFailed" -ForegroundColor $(if ($appRunFailed -gt 0) {"Red"} else {"Green"})
Write-Host "    Process exit/shutdown  : $processExited" -ForegroundColor $(if ($processExited -gt 0) {"Yellow"} else {"Green"})

if ($oomCount -gt 0) {
    $lastOom = Find-LastOccurrence "OutOfMemoryError"
    if ($lastOom) {
        Write-Host "    Last OOM in: $($lastOom.File):$($lastOom.Line)" -ForegroundColor Red
        Write-Host "      $($lastOom.Text)" -ForegroundColor DarkRed
    }
}

Write-Host ""

# =====================================================
# [3] Database
# =====================================================
Write-Host "[3] Database" -ForegroundColor Yellow

$sqliteBusy = Count-Pattern "SQLITE_BUSY"
$dbLocked = Count-Pattern "database is locked"
$sqliteError = Count-Pattern "SQLiteException|org\.sqlite"

Write-Host "    SQLITE_BUSY        : $sqliteBusy" -ForegroundColor $(if ($sqliteBusy -gt 0) {"Red"} else {"Green"})
Write-Host "    database is locked : $dbLocked" -ForegroundColor $(if ($dbLocked -gt 0) {"Red"} else {"Green"})
Write-Host "    SQLite exceptions  : $sqliteError" -ForegroundColor $(if ($sqliteError -gt 0) {"Yellow"} else {"Green"})

Write-Host ""

# =====================================================
# [4] Connection pool
# =====================================================
Write-Host "[4] Connection pool" -ForegroundColor Yellow

$hikariTimeout = Count-Pattern "HikariPool.*timeout|Connection is not available.*waited"
$hikariFull = Count-Pattern "HikariPool.*full|active=\d+.*waiting=\d+"

Write-Host "    Hikari timeout     : $hikariTimeout" -ForegroundColor $(if ($hikariTimeout -gt 0) {"Red"} else {"Green"})
Write-Host "    Hikari pool full   : $hikariFull" -ForegroundColor $(if ($hikariFull -gt 0) {"Yellow"} else {"Green"})

Write-Host ""

# =====================================================
# [5] Spring fatal errors
# =====================================================
Write-Host "[5] Spring fatal errors" -ForegroundColor Yellow

$causedBy = Count-Pattern "^Caused by:"
$errorLevel = Count-Pattern "^.*\sERROR\s"
$uncaughtException = Count-Pattern "Exception in thread|UncaughtExceptionHandler"

Write-Host "    ERROR log entries       : $errorLevel"
Write-Host "    'Caused by:' chains     : $causedBy"
Write-Host "    Uncaught thread except. : $uncaughtException" -ForegroundColor $(if ($uncaughtException -gt 0) {"Red"} else {"Green"})

# Look for the most recent ERROR entry
$lastError = Find-LastOccurrence "^\d{4}-\d{2}-\d{2}.*\sERROR\s" 3
if ($lastError) {
    Write-Host "    Last ERROR in: $($lastError.File):$($lastError.Line)" -ForegroundColor DarkYellow
    Write-Host "      $($lastError.Text.Substring(0, [Math]::Min(120, $lastError.Text.Length)))" -ForegroundColor DarkYellow
}

Write-Host ""

# =====================================================
# [6] Conclusion
# =====================================================
Write-Host "[6] Conclusion" -ForegroundColor Yellow

$jvmCrash = ($oomCount + $stackOverflow + $fatalJvm + $appRunFailed) -gt 0
$infraFailure = ($sqliteBusy + $dbLocked + $hikariTimeout) -gt 0
$threadCrash = $uncaughtException -gt 0

if ($jvmCrash) {
    Write-Host "    [RESULT] PROCESS TERMINATED - JVM crash indicators found" -ForegroundColor Red
    Write-Host "    Action: Check JVM heap settings, review hs_err_pid files if present" -ForegroundColor Red
} elseif ($infraFailure) {
    Write-Host "    [RESULT] INFRASTRUCTURE FAILURE - Database or pool issues detected" -ForegroundColor Red
    Write-Host "    Action: Check SQLite file locks, Hikari pool sizing, concurrent access" -ForegroundColor Red
} elseif ($threadCrash) {
    Write-Host "    [RESULT] UNCAUGHT EXCEPTION - Thread-level crash detected" -ForegroundColor Red
    Write-Host "    Action: Review uncaught exception logs for root cause" -ForegroundColor Red
} elseif (-not $backendProcess) {
    Write-Host "    [RESULT] PROCESS NOT RUNNING - No java process found" -ForegroundColor Red
    Write-Host "    Action: Check if backend was started, review Electron process management" -ForegroundColor Red
} else {
    Write-Host "    [RESULT] INDETERMINATE - No crash indicators in logs, process is running" -ForegroundColor Yellow
    Write-Host "    The ERR_CONNECTION_REFUSED may be transient (port not yet bound," -ForegroundColor Yellow
    Write-Host "    Electron/backend startup race, or network-level issue)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== END DIAGNOSTIC ===" -ForegroundColor Cyan
Write-Host ""

