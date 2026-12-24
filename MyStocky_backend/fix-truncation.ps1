
# Fix truncated package declarations and imports

$fixCount = 0

Write-Host "Fixing truncated package and import declarations..."

Get-ChildItem -Path 'src' -Filter '*.java' -Recurse -File | ForEach-Object {
  try {
    $content = [System.IO.File]::ReadAllText($_.FullName, [System.Text.Encoding]::UTF8)
    $updated = $false
    
    # Fix truncated package declaration (ackage -> package)
    if ($content -match '^ackage ') {
      $content = $content -replace '^ackage ', 'package '
      $updated = $true
      $fixCount++
    }
    
    # Fix truncated import statements (mport -> import)
    if ($content -match 'mport ') {
      $content = $content -replace 'mport ', 'import '
      $updated = $true
    }
    
    # Fix other common truncations at file start
    if ($content -match '^public ' -and -not ($content -match '^(package|import|public) ')) {
      # Check if missing "p" at start
      if ($content[0] -ne 'p') {
        if ($content.Substring(0,10) -match 'ublic') {
          $content = 'p' + $content
          $updated = $true
        }
      }
    }
    
    if ($updated) {
      $UTF8NoBOM = New-Object System.Text.UTF8Encoding($false)
      [System.IO.File]::WriteAllText($_.FullName, $content, $UTF8NoBOM)
      Write-Host "Fixed: $($_.Name)"
    }
  }
  catch {
    Write-Host "Error processing $($_.Name): $_"
  }
}

Write-Host "Total files fixed: $fixCount"
