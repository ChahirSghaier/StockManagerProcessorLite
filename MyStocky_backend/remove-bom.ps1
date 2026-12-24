
# Remove BOM from all Java files

Write-Host "Removing BOM from Java files..."

Get-ChildItem -Path 'src' -Filter '*.java' -Recurse -File | ForEach-Object {
  $content = Get-Content $_.FullName -Raw
  
  # Remove BOM if present
  if ($content -match '^\ufeff') {
    $content = $content.Substring(1)
    
    # Write back without BOM using a different method
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($content)
    [System.IO.File]::WriteAllBytes($_.FullName, $bytes)
    Write-Host "Removed BOM from: $($_.Name)"
  }
}

Write-Host "BOM removal completed!"
