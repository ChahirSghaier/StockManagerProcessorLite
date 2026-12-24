
# Aggressively remove BOM from all Java files

$UTF8NoBOM = New-Object System.Text.UTF8Encoding($false)
$filesWithBOM = 0

Write-Host "Removing BOM from all Java files..."

Get-ChildItem -Path 'src' -Filter '*.java' -Recurse -File | ForEach-Object {
  try {
    $content = [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
    
    # Check if content starts with BOM
    if ($content[0] -eq 0xFEFF -or $content.StartsWith([char]0xFEFF)) {
      # Remove BOM
      $content = $content.Substring(1)
      $filesWithBOM++
    }
    
    # Always rewrite to ensure proper encoding without BOM
    [System.IO.File]::WriteAllText($_.FullName, $content, $UTF8NoBOM)
  }
  catch {
    Write-Host "Error processing $($_.Name): $_"
  }
}

Write-Host "Processed files with BOM: $filesWithBOM"
Write-Host "All Java files have been normalized to UTF-8 without BOM"
