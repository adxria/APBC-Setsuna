# Removes the panel for the current user.
$ErrorActionPreference = 'Stop'

$target = Join-Path $env:APPDATA 'Adobe\CEP\extensions\com.apbc.setsuna'
if (Test-Path -LiteralPath $target) {
    Remove-Item -LiteralPath $target -Recurse -Force
    Write-Host 'Removed. Rooms you built keep working.'
} else {
    Write-Host 'Setsuna is not installed.'
}
Write-Host 'Unsigned extensions are still allowed, because other extensions may need it.'
Write-Host 'To turn that off, delete PlayerDebugMode under HKEY_CURRENT_USER\Software\Adobe\CSXS.12 and CSXS.13.'
