function Wrap-Base64($b64, $width) {
    $sb = New-Object System.Text.StringBuilder
    for ($i = 0; $i -lt $b64.Length; $i += $width) {
        $len = [Math]::Min($width, $b64.Length - $i)
        $null = $sb.AppendLine($b64.Substring($i, $len))
    }
    return $sb.ToString()
}

$rsa = [System.Security.Cryptography.RSA]::Create(2048)

$privateKeyBytes = $rsa.ExportPkcs8PrivateKey()
$privateKeyB64 = [Convert]::ToBase64String($privateKeyBytes)
$privateKeyPem = "-----BEGIN PRIVATE KEY-----`r`n" + (Wrap-Base64 $privateKeyB64 64) + "-----END PRIVATE KEY-----`r`n"
Set-Content -Path "tools\smp-license-manager\private.pem" -Value $privateKeyPem -Encoding ASCII

$publicKeyBytes = $rsa.ExportSubjectPublicKeyInfo()
$publicKeyB64 = [Convert]::ToBase64String($publicKeyBytes)
$publicKeyPem = "-----BEGIN PUBLIC KEY-----`r`n" + (Wrap-Base64 $publicKeyB64 64) + "-----END PUBLIC KEY-----`r`n"
Set-Content -Path "tools\smp-license-manager\public.pem" -Value $publicKeyPem -Encoding ASCII

Write-Host "=== Keptane public key (single line) ==="
Write-Host $publicKeyB64
Write-Host ""
Write-Host "=== Java constant (64-char lines) ==="
for ($i = 0; $i -lt $publicKeyB64.Length; $i += 64) {
    $chunk = $publicKeyB64.Substring($i, [Math]::Min(64, $publicKeyB64.Length - $i))
    Write-Host "            `"$chunk`" +"
}
