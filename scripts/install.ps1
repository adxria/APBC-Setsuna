# Installs the panel for the current user.
$ErrorActionPreference = 'Stop'

$source = Join-Path $PSScriptRoot '..\extension'
$target = Join-Path $env:APPDATA 'Adobe\CEP\extensions\com.apbc.setsuna'

# Paths are passed as -LiteralPath, because square brackets are wildcards otherwise.
if (-not (Test-Path -LiteralPath (Join-Path $source 'index.html'))) {
    throw 'The extension folder is missing. Extract the whole zip, then run install.cmd again.'
}

# After Effects 2026 and 2027 read these keys.
$keys = 'HKCU:\Software\Adobe\CSXS.12', 'HKCU:\Software\Adobe\CSXS.13'

# Adobe apps accept only the text "1", not a number.
function Test-UnsignedAllowed($key) {
    $item = Get-Item $key -ErrorAction SilentlyContinue
    $item -and $item.GetValue('PlayerDebugMode') -eq '1' -and $item.GetValueKind('PlayerDebugMode') -eq 'String'
}
$off = $keys | Where-Object { -not (Test-UnsignedAllowed $_) }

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

if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
New-Item (Split-Path $target) -ItemType Directory -Force | Out-Null
Copy-Item -LiteralPath $source -Destination $target -Recurse
if (-not (Test-Path -LiteralPath (Join-Path $target 'index.html'))) { throw "Could not copy the panel to $target." }

Write-Host 'Installed. Restart After Effects, then open Window > Extensions > APBC Setsuna.'
