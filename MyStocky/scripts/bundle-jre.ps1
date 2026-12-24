param(
  [string]$JdkHome = $env:JAVA_HOME,
  [string]$OutputDir = "$PSScriptRoot\..\resources\jre"
)

if (-not $JdkHome -or -not (Test-Path -LiteralPath "$JdkHome\bin\jlink.exe")) {
  Write-Error "JDK introuvable. Definissez JAVA_HOME ou passez -JdkHome <chemin>"
  exit 1
}

$modules = @(
  'java.base'
  'java.compiler'
  'java.datatransfer'
  'java.desktop'
  'java.instrument'
  'java.logging'
  'java.management'
  'java.management.rmi'
  'java.naming'
  'java.net.http'
  'java.prefs'
  'java.rmi'
  'java.scripting'
  'java.se'
  'java.security.jgss'
  'java.security.sasl'
  'java.smartcardio'
  'java.sql'
  'java.sql.rowset'
  'java.transaction.xa'
  'java.xml'
  'java.xml.crypto'
  'jdk.charsets'
  'jdk.crypto.cryptoki'
  'jdk.crypto.ec'
  'jdk.crypto.mscapi'
  'jdk.dynalink'
  'jdk.httpserver'
  'jdk.management'
  'jdk.management.agent'
  'jdk.net'
  'jdk.nio.mapmode'
  'jdk.sctp'
  'jdk.unsupported'
  'jdk.xml.dom'
)

Write-Host ">>> jlink : creation d'un JRE minimal dans $OutputDir"

if (Test-Path -LiteralPath $OutputDir) {
  Remove-Item -Recurse -Force -LiteralPath $OutputDir
}

# Supprimer le repertoire jre du cache electron-builder s'il existe
$builderCache = "$PSScriptRoot\..\release\win-unpacked\resources\jre"
if (Test-Path -LiteralPath $builderCache) {
  Remove-Item -Recurse -Force -LiteralPath $builderCache
}

& "$JdkHome\bin\jlink.exe" `
  --module-path "$JdkHome\jmods" `
  --add-modules ($modules -join ',') `
  --output "$OutputDir" `
  --strip-debug `
  --compress 2 `
  --no-header-files `
  --no-man-pages

if ($LASTEXITCODE -eq 0) {
  $size = (Get-ChildItem -Recurse -LiteralPath $OutputDir | Measure-Object -Property Length -Sum).Sum
  Write-Host "<<< JRE cree : $([math]::Round($size / 1MB, 1)) MB"
} else {
  Write-Error "jlink a echoue"
  exit 1
}
