
# Fix all double-character truncation issues

$fixCount = 0
$UTF8NoBOM = New-Object System.Text.UTF8Encoding($false)

Write-Host "Fixing double-character import/package issues..."

Get-ChildItem -Path 'src' -Filter '*.java' -Recurse -File | ForEach-Object {
  try {
    $content = [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
    $original = $content
    
    # Fix double imports and packages
    $content = $content -replace '^iimport ', 'import '
    $content = $content -replace '^ppublic ', 'public '
    $content = $content -replace '^ppackage ', 'package '
    
    # Fix all occurrences (not just at start)
    $content = $content -replace '([\n;])iimport ', "`$1import "
    $content = $content -replace '([\n;])ppublic ', "`$1public "
    
    if ($content -ne $original) {
      [System.IO.File]::WriteAllText($_.FullName, $content, $UTF8NoBOM)
      $fixCount++
      Write-Host "Fixed: $($_.Name)"
    }
  }
  catch {
    Write-Host "Error processing $($_.Name): $_"
  }
}

Write-Host "Total files fixed: $fixCount"
