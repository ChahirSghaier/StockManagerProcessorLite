# Frontend Architecture Guard
param([switch]$Quiet)

$violations = 0
$root = Join-Path $PSScriptRoot ".." | Resolve-Path

if (-not $Quiet) { Write-Host "=== Frontend Architecture Guard ===" -ForegroundColor Cyan }

# Rule 1: No page imports HttpClient
$pages = Get-ChildItem -LiteralPath $root -Filter "*.page.ts" -Recurse -File
$httpInPages = $pages | Where-Object { $_ | Select-String -Pattern "import.*HttpClient" -Quiet }
foreach ($f in $httpInPages) {
    $rel = [System.IO.Path]::GetRelativePath($root, $f.FullName)
    if (-not $Quiet) { Write-Host "  VIOLATION: $rel imports HttpClient" -ForegroundColor Red }
    $violations++
}
if ($httpInPages.Count -eq 0 -and -not $Quiet) { Write-Host "  [1] OK: No pages import HttpClient" -ForegroundColor Green }

# Rule 2: No component imports HttpClient
$comps = Get-ChildItem -LiteralPath (Join-Path $root "src\app\features") -Filter "*.component.ts" -Recurse -File
$httpInComps = $comps | Where-Object { $_ | Select-String -Pattern "import.*HttpClient" -Quiet }
foreach ($f in $httpInComps) {
    # Skip known repositories in data/ subdirectories
    if ($f.FullName -match "\\data\\.*\.") { continue }
    $rel = [System.IO.Path]::GetRelativePath($root, $f.FullName)
    if (-not $Quiet) { Write-Host "  VIOLATION: $rel imports HttpClient" -ForegroundColor Red }
    $violations++
}
if ($httpInComps.Count -eq 0 -and -not $Quiet) { Write-Host "  [2] OK: No components import HttpClient" -ForegroundColor Green }

if (-not $Quiet) { Write-Host "`n=== Result ===" -ForegroundColor Cyan }
if ($violations -eq 0) {
    if (-not $Quiet) { Write-Host "PASS: 0 violations" -ForegroundColor Green }
    exit 0
} else {
    if (-not $Quiet) { Write-Host "FAIL: $violations violation(s)" -ForegroundColor Red }
    exit 1
}
