
# Batch replace ch.sghaier.mystocky.sqlite with ch.sghaier.mystocky.domain in all Java files

# Update main source files
Write-Host "Updating src/main/java files..."
Get-ChildItem -Path 'src\main\java' -Filter '*.java' -Recurse -File | ForEach-Object {
  $content = Get-Content $_.FullName -Raw
  if ($content -match 'import ch\.sghaier\.mystocky\.sqlite') {
    $updated = $content -replace 'import ch\.sghaier\.mystocky\.sqlite', 'import ch.sghaier.mystocky.domain'
    Set-Content -Path $_.FullName -Value $updated -Encoding UTF8 -NoNewline
    Write-Host "Updated: $($_.Name)"
  }
}

# Update test files
Write-Host "Updating src/test/java files..."
Get-ChildItem -Path 'src\test\java' -Filter '*.java' -Recurse -File | ForEach-Object {
  $content = Get-Content $_.FullName -Raw
  if ($content -match 'import ch\.sghaier\.mystocky\.sqlite') {
    $updated = $content -replace 'import ch\.sghaier\.mystocky\.sqlite', 'import ch.sghaier.mystocky.domain'
    Set-Content -Path $_.FullName -Value $updated -Encoding UTF8 -NoNewline
    Write-Host "Updated: $($_.Name)"
  }
}

# Update package declarations in entity and repository files
Write-Host "Updating package declarations..."
Get-ChildItem -Path 'src' -Filter '*.java' -Recurse -File | ForEach-Object {
  $content = Get-Content $_.FullName -Raw
  $updated = $false
  
  # Update package declarations
  if ($content -match 'package ch\.sghaier\.mystocky\.sqlite') {
    $content = $content -replace 'package ch\.sghaier\.mystocky\.sqlite', 'package ch.sghaier.mystocky.domain'
    $updated = $true
  }
  
  if ($updated) {
    Set-Content -Path $_.FullName -Value $content -Encoding UTF8 -NoNewline
    Write-Host "Updated package in: $($_.Name)"
  }
}

Write-Host "All replacements completed!"
