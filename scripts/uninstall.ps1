# Removes the panel for the current user.
$ErrorActionPreference = 'Stop'

$target = Join-Path $env:APPDATA 'Adobe\CEP\extensions\com.apbc.setsuna'
if (Test-Path -LiteralPath $target) {
    Remove-Item -LiteralPath $target -Recurse -Force
    Write-Host 'Removed. Rooms and parallax scenes you built keep working.'
} else {
    Write-Host 'Setsuna is not installed.'
}

# The AI models that Parallax downloaded.
$data = Join-Path $env:LOCALAPPDATA 'APBC Setsuna'
if (Test-Path -LiteralPath $data) { Remove-Item -LiteralPath $data -Recurse -Force }

Write-Host 'Unsigned extensions are still allowed, because other extensions may need it.'
Write-Host 'To turn that off, delete PlayerDebugMode under HKEY_CURRENT_USER\Software\Adobe\CSXS.12 and CSXS.13.'
