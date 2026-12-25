# Takes the same scenes of the face before and after a change, on this PC, and compares them pixel
# by pixel, so that only the pictures that changed need looking at.
#
#   powershell -File garmin\boat\local\compare.ps1                       # origin/main against this checkout
#   powershell -File garmin\boat\local\compare.ps1 -Base origin/main -Head my-branch
#   powershell -File garmin\boat\local\compare.ps1 -Devices venu3 -Scenes day,aod
#
# Run it from inside the repository or a worktree of it. -Base is a commit or branch; -Head is one
# too, or left out for this checkout's garmin folder as it is now, uncommitted changes included.
# Neither checkout is touched: each side is copied to a folder in TEMP, and Debug.mc is set there.
#
# Every scene is held at the same moment, on 19 December 2026 in Stockholm, so two pictures of the
# same code are the same to the pixel. Pictures of a commit are kept in %USERPROFILE%\ConnectIQ\
# compare\cache and taken only once. A watch the base does not list is "new": its picture is taken
# but there is nothing to compare it with.
#
# The result goes to -Out (a new folder under %USERPROFILE%\ConnectIQ\compare by default): REPORT.md
# and, for each scene that differs, a picture of before, after and the changes. Exits 0 when every
# picture is the same and always-on stays under 10 % lit, 1 otherwise.
#
# Each picture takes 15 to 30 s with its own simulator, whose window shows meanwhile. The whole set
# (5 watches, 6 scenes) is 30 pictures a side, about 12 minutes; use -Devices and -Scenes for less.
param(
    [string]$Base = 'origin/main',
    [string]$Head,
    [string[]]$Devices = @('fr265s', 'vivoactive5', 'venu2', 'venu3', 'fenix9pro51mm'),
    [string[]]$Scenes = @('day', 'dusk', 'night', 'rain', 'aod', 'aod-night'),
    [string]$Out
)
$ErrorActionPreference = 'Stop'
# With -File a list arrives as one string: "venu3,fr265s".
$Devices = @($Devices -split ',' | Where-Object { $_ })
$Scenes = @($Scenes -split ',' | Where-Object { $_ })

$ciq = "$env:USERPROFILE\ConnectIQ"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$shot = Join-Path $here 'shot.ps1'
$compare = Join-Path (Split-Path $here) 'compare_shots.py'
$repo = (git rev-parse --show-toplevel).Trim()
$sdk = (Get-ChildItem "$env:APPDATA\Garmin\ConnectIQ\Sdks" -Directory |
        Where-Object Name -like 'connectiq-sdk-win-*' | Sort-Object Name | Select-Object -Last 1).Name
if (-not $Out) { $Out = "$ciq\compare\$(Get-Date -Format 'yyyy-MM-dd-HHmmss')" }

# What each scene is: minutes past midnight, the weather, and whether the watch is asleep.
$table = @{
    'day'       = @(720, ':clear', 'false')
    'dusk'      = @(870, ':clear', 'false')
    'dawn'      = @(420, ':clear', 'false')
    'night'     = @(1320, ':clear', 'false')
    'rain'      = @(720, ':rain', 'false')
    'snow'      = @(720, ':snow', 'false')
    'fog'       = @(720, ':fog', 'false')
    'overcast'  = @(720, ':cloudy', 'false')
    'aod'       = @(720, ':clear', 'true')
    'aod-night' = @(1320, ':clear', 'true')
}
foreach ($s in $Scenes) { if (-not $table.ContainsKey($s)) { throw "Unknown scene $s. Known: $($table.Keys -join ', ')" } }

$work = Join-Path $env:TEMP "ciq-compare-$PID"
New-Item -ItemType Directory -Force $work | Out-Null

# A copy of one side's garmin folder: from git for a commit, or from this checkout as it is.
function Get-Side([string]$name, [string]$ref) {
    $dir = Join-Path $work $name
    New-Item -ItemType Directory -Force $dir | Out-Null
    if ($ref) {
        git -C $repo archive --format=tar -o "$work\$name.tar" $ref garmin
        if ($LASTEXITCODE -ne 0) { throw "git archive $ref failed" }
        tar -xf "$work\$name.tar" -C $dir
        Remove-Item "$work\$name.tar"
    } else {
        Copy-Item -Recurse (Join-Path $repo 'garmin') $dir
    }
    return Join-Path $dir 'garmin'
}

# Takes every scene on every watch for one side, into $pics\<device>\<scene>.png.
function Get-Pictures([string]$garmin, [string]$pics) {
    [xml]$manifest = Get-Content (Join-Path $garmin 'manifest.xml')
    $listed = @($manifest.manifest.application.products.product | ForEach-Object { $_.id })
    $debug = Join-Path $garmin 'source\Debug.mc'
    $kept = Get-Content $debug -Raw
    # The date held: 19 December 2026, as days from today.
    $days = ([datetime]'2026-12-19' - [datetime]::Today).Days
    foreach ($dev in $Devices) {
        if ($listed -notcontains $dev) { continue }
        foreach ($scene in $Scenes) {
            $png = Join-Path $pics "$dev\$scene.png"
            if (Test-Path $png) { continue }
            $at, $sky, $dim = $table[$scene]
            $text = $kept -replace 'const AT = [^;]*;', "const AT = $at;" `
                          -replace 'const SKY = [^;]*;', "const SKY = $sky;" `
                          -replace 'const DIM = [^;]*;', "const DIM = $dim;" `
                          -replace 'const DAYS = [^;]*;', "const DAYS = $days;" `
                          -replace 'const STOCKHOLM = [^;]*;', 'const STOCKHOLM = true;' `
                          -replace 'const HEADING = [^;]*;', 'const HEADING = null;'
            [IO.File]::WriteAllText($debug, $text)
            Write-Host "  $dev $scene"
            & powershell -NoProfile -ExecutionPolicy Bypass -File $shot -Device $dev -Out "$png.part" -Garmin $garmin | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "No picture of $dev $scene." }
            Move-Item "$png.part" $png
        }
    }
}

try {
    $baseSha = (git -C $repo rev-parse $Base).Trim()
    $baseShots = "$ciq\compare\cache\$sdk\$baseSha"
    Write-Host "Before: $Base ($($baseSha.Substring(0, 7)))"
    Get-Pictures (Get-Side 'base' $baseSha) $baseShots

    if ($Head) {
        $headSha = (git -C $repo rev-parse $Head).Trim()
        $headShots = "$ciq\compare\cache\$sdk\$headSha"
        Write-Host "After: $Head ($($headSha.Substring(0, 7)))"
        Get-Pictures (Get-Side 'head' $headSha) $headShots
    } else {
        $headShots = Join-Path $Out 'after'
        Write-Host "After: this checkout, $repo"
        Get-Pictures (Get-Side 'head' $null) $headShots
    }

    # Only the scenes asked for this time, whatever else the cache holds.
    $pick = Join-Path $work 'pick'
    foreach ($side in @(@('before', $baseShots), @('after', $headShots))) {
        foreach ($dev in $Devices) { foreach ($scene in $Scenes) {
            $png = Join-Path $side[1] "$dev\$scene.png"
            if (Test-Path $png) {
                New-Item -ItemType Directory -Force "$pick\$($side[0])\$dev" | Out-Null
                Copy-Item $png "$pick\$($side[0])\$dev\$scene.png"
            }
        } }
    }
    New-Item -ItemType Directory -Force "$pick\before" | Out-Null
    python $compare "$pick\before" "$pick\after" $Out "$env:APPDATA\Garmin\ConnectIQ\Devices"
    $result = $LASTEXITCODE
    Write-Host "Report: $Out\REPORT.md"
}
finally {
    # Only plain files and folders were made here; make sure before deleting them.
    if (Test-Path $work) {
        if (Get-ChildItem $work -Recurse -Force -Attributes ReparsePoint -ErrorAction SilentlyContinue) {
            Write-Warning "Left $work in place: it holds a link."
        } else {
            Remove-Item -Recurse -Force $work
        }
    }
}
exit $result
