# Builds the store package for every watch in manifest.xml, signed with the developer key, and
# gets everything ready to upload it.
#
#   powershell -File garmin\tools\release.ps1
#
# It stops if the garmin folder has uncommitted changes, so the package is always a commit. It
# writes bin\solvarv-<version>.iq, says how big it is (uploads over about 50 MB are said to fail),
# puts this version's "What's new" from store\listing.md on the clipboard, and shows the package
# in Explorer. The upload itself is done by hand at https://apps.garmin.com/developer.
#
# -Key is for trying the script with another key. A package signed with any key but the store key
# cannot update the face on the store, so it is named solvarv-<version>-test.iq, and nothing is put
# on the clipboard or shown.
param(
    [string]$Key = "$env:USERPROFILE\ConnectIQ\developer_key.der"
)
$ErrorActionPreference = 'Stop'
$garmin = Split-Path -Parent $PSScriptRoot
Set-Location $garmin

function Stop-Release([string]$why) { Write-Host "Not built: $why" -ForegroundColor Red; exit 1 }

if (-not (Test-Path $Key)) { Stop-Release "no key at $Key." }
$dirty = git status --porcelain -- .
if ($dirty) { Stop-Release "the garmin folder has uncommitted changes:`n$($dirty -join "`n")" }

[xml]$manifest = Get-Content manifest.xml
$version = $manifest.manifest.application.version
$watches = @($manifest.manifest.application.products.product).Count
$commit = (git rev-parse --short HEAD).Trim()
$branch = (git branch --show-current).Trim()
Write-Host "solvarv $version for $watches watches, from $branch ($commit)"

$ciq = "$env:USERPROFILE\ConnectIQ"
$sdk = (Get-ChildItem "$env:APPDATA\Garmin\ConnectIQ\Sdks" -Directory |
        Where-Object Name -like 'connectiq-sdk-win-*' | Sort-Object Name | Select-Object -Last 1).FullName
$env:JAVA_HOME = (Get-ChildItem $ciq -Directory -Filter 'jdk-*' | Select-Object -First 1).FullName
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"

New-Item -ItemType Directory -Force bin | Out-Null
$test = $Key -ne "$env:USERPROFILE\ConnectIQ\developer_key.der"
$name = if ($test) { "solvarv-$version-test" } else { "solvarv-$version" }
$iq = "bin\$name.iq"
$log = "bin\$name.log"
Write-Host 'Building every watch, about 3 minutes...'
$clock = [Diagnostics.Stopwatch]::StartNew()
# A warning on stderr is not a failure: only the compiler's exit code says that.
$ErrorActionPreference = 'Continue'
& "$sdk\bin\monkeyc.bat" -f monkey.jungle -e -r -o $iq -y $Key *> $log
$built = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($built -ne 0) { Get-Content $log | Select-Object -Last 20; Stop-Release "the compiler failed, see $garmin\$log." }

$mb = [math]::Round((Get-Item $iq).Length / 1MB, 1)
Write-Host "Built $garmin\$iq in $([math]::Round($clock.Elapsed.TotalMinutes, 1)) min: $mb MB" -ForegroundColor Green
if ($mb -gt 45) { Write-Host "It is near the 50 MB at which uploads are said to fail." -ForegroundColor Yellow }

if ($test) { Write-Host 'Signed with a test key: not for the store.' -ForegroundColor Yellow; exit 0 }

# This version's "What's new", for the store's form.
$listing = Get-Content store\listing.md -Raw -Encoding UTF8
$m = [regex]::Match($listing, "## What's new \($([regex]::Escape($version))\)\s+(.+?)\s*(\r?\n## |$)", 'Singleline')
if ($m.Success) {
    Set-Clipboard $m.Groups[1].Value
    Write-Host "`nWhat's new, now on the clipboard:`n$($m.Groups[1].Value)"
} else {
    Write-Host "store\listing.md has no What's new for $version." -ForegroundColor Yellow
}

Write-Host @"

To upload:
  1. https://apps.garmin.com/developer, sign in, open solvarv and choose to upload a new version.
  2. Upload $garmin\$iq.
  3. Paste the What's new and send it. Garmin reviews it before it shows on the store.
"@
Start-Process explorer.exe "/select,`"$garmin\$iq`""
