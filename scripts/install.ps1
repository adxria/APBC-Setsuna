# Installs the panel for the current user.
$ErrorActionPreference = 'Stop'

$source = Join-Path $PSScriptRoot '..\extension'
$target = Join-Path $env:APPDATA 'Adobe\CEP\extensions\com.apbc.setsuna'

# After Effects 2026 and 2027 read these keys.
$keys = 'HKCU:\Software\Adobe\CSXS.12', 'HKCU:\Software\Adobe\CSXS.13'
$off = $keys | Where-Object { (Get-ItemProperty $_ -ErrorAction SilentlyContinue).PlayerDebugMode -ne '1' }

if ($off) {
    Write-Host 'Setsuna is not signed by Adobe, so your Adobe apps must be allowed to load unsigned extensions.'
    Write-Host 'This applies to every Adobe app you use on this computer, not only to Setsuna.'
    if ((Read-Host 'Allow unsigned extensions and install? (y/n)') -notmatch '^\s*y') {
        Write-Host 'Nothing was changed.'
        exit 1
    }
    foreach ($key in $off) {
        if (-not (Test-Path $key)) { New-Item $key -Force | Out-Null }
        Set-ItemProperty $key -Name PlayerDebugMode -Value '1' -Type String
    }
}

if (Test-Path $target) { Remove-Item $target -Recurse -Force }
New-Item (Split-Path $target) -ItemType Directory -Force | Out-Null
Copy-Item $source $target -Recurse

Write-Host 'Installed. Restart After Effects, then open Window > Extensions > APBC Setsuna.'
