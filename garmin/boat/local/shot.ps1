# Builds the face for one watch, runs it in the simulator on this PC and takes a picture of the window.
# The Windows twin of ../shot.sh.
#
#   powershell -File garmin\boat\local\shot.ps1 -Device venu3 -Out C:\path\venu3-day.png
#
# Run it from inside the repository (or a worktree of it), or pass -Garmin with its garmin folder.
# The scene is whatever garmin\source\Debug.mc says. It uses the throwaway key, never the store key.
#
# Only one simulator can run on the PC, so sessions take turns: a lock file holds it while a picture
# is taken. Each picture gets a fresh simulator, as in the sandbox, and it is closed again afterwards;
# its window shows on the screen for the half minute that takes.
param(
    [Parameter(Mandatory)][string]$Device,
    [Parameter(Mandatory)][string]$Out,
    [string]$Garmin,
    [int]$Wait = 90
)
$ErrorActionPreference = 'Stop'

$ciq = "$env:USERPROFILE\ConnectIQ"
$sdk = (Get-ChildItem "$env:APPDATA\Garmin\ConnectIQ\Sdks" -Directory |
        Where-Object Name -like 'connectiq-sdk-win-*' | Sort-Object Name | Select-Object -Last 1).FullName
$env:JAVA_HOME = (Get-ChildItem $ciq -Directory -Filter 'jdk-*' | Select-Object -First 1).FullName
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
$key = "$ciq\throwaway_key.der"
if (-not $Garmin) { $Garmin = Join-Path (git rev-parse --show-toplevel) 'garmin' }
$Out = [IO.Path]::GetFullPath($Out)
$prg = "$env:TEMP\shot-$Device-$PID.prg"

# A warning on stderr is not a failure: only the compiler's exit code says that.
$ErrorActionPreference = 'Continue'
& "$sdk\bin\monkeyc.bat" -f "$Garmin\monkey.jungle" -d $Device -o $prg -y $key -w *> "$env:TEMP\shot-$Device-$PID.build.log"
$ErrorActionPreference = 'Stop'
if ($LASTEXITCODE -ne 0) { Get-Content "$env:TEMP\shot-$Device-$PID.build.log"; exit 1 }

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Runtime.InteropServices;
public static class CiqSnap {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] static extern bool MoveWindow(IntPtr h, int x, int y, int w, int ht, bool paint);
    // The simulator opens at whatever size it last had, which can cut the watch off.
    public static void Fit(IntPtr h, int w, int ht) { RECT r; GetWindowRect(h, out r); MoveWindow(h, r.L, r.T, w, ht, true); }
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    // PrintWindow with PW_RENDERFULLCONTENT: the window as drawn, even under other windows.
    public static Bitmap Take(IntPtr h) {
        RECT r; GetWindowRect(h, out r);
        var b = new Bitmap(Math.Max(1, r.R - r.L), Math.Max(1, r.B - r.T));
        using (var g = Graphics.FromImage(b)) { var dc = g.GetHdc(); PrintWindow(h, dc, 2); g.ReleaseHdc(dc); }
        return b;
    }
    // How much the middle of the window varies: nothing while it is empty, a lot with a watch on it.
    public static double Spread(Bitmap b) {
        int x0 = b.Width / 4, y0 = b.Height / 4, x1 = 3 * b.Width / 4, y1 = 3 * b.Height / 4;
        double s = 0, s2 = 0; int n = 0;
        for (int y = y0; y < y1; y += 3) for (int x = x0; x < x1; x += 3) {
            var c = b.GetPixel(x, y); double l = (0.299 * c.R + 0.587 * c.G + 0.114 * c.B) / 255;
            s += l; s2 += l * l; n++;
        }
        if (n == 0) return 0;
        double m = s / n; return Math.Sqrt(Math.Max(0, s2 / n - m * m));
    }
}
'@
[CiqSnap]::SetProcessDPIAware() | Out-Null

function Stop-Simulator {
    Get-Process simulator -ErrorAction SilentlyContinue | Stop-Process -Force
    Get-CimInstance Win32_Process -Filter "Name='java.exe'" |
        Where-Object CommandLine -like '*MonkeyDoDeux*' |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

# Take turns with other sessions for the one simulator.
$lockPath = "$env:TEMP\ciq-simulator.lock"
$lock = $null
$clock = [Diagnostics.Stopwatch]::StartNew()
while (-not $lock) {
    try { $lock = [IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None') }
    catch {
        if ($clock.Elapsed.TotalMinutes -gt 15) { throw 'The simulator has been busy for 15 minutes.' }
        Start-Sleep 2
    }
}

try {
    # A fresh simulator: a running one swaps faces without a sign that can be waited for.
    Stop-Simulator
    $sim = Start-Process "$sdk\bin\simulator.exe" -PassThru
    # monkeydo reaches it on port 1234, or the next one up if 1234 is still taken.
    for ($i = 0; $i -lt 60; $i++) {
        $port = Get-NetTCPConnection -State Listen -OwningProcess $sim.Id -ErrorAction SilentlyContinue |
                Where-Object { $_.LocalPort -ge 1234 -and $_.LocalPort -le 1239 }
        if ($port) { break }
        Start-Sleep 1
    }
    Start-Sleep 2

    $log = "$env:TEMP\shot-$Device-$PID.run.log"
    Start-Process "$sdk\bin\monkeydo.bat" -ArgumentList "`"$prg`"", $Device -WindowStyle Hidden -RedirectStandardOutput $log | Out-Null

    # Wait for the window to be empty once, then for a watch on it, then a little for the face to draw.
    $cleared = $false; $shown = $false; $sized = $false
    # Room for the whole watch picture, its window's menu and its memory line.
    $devDir = "$env:APPDATA\Garmin\ConnectIQ\Devices\$Device"
    $frame = [Drawing.Image]::FromFile((Join-Path $devDir (Get-Content "$devDir\simulator.json" -Raw | ConvertFrom-Json).image))
    $fitW = $frame.Width + 60; $fitH = $frame.Height + 160
    $frame.Dispose()
    $clock.Restart()
    while ($clock.Elapsed.TotalSeconds -lt $Wait) {
        $sim.Refresh()
        if ($sim.MainWindowHandle -ne [IntPtr]::Zero) {
            if (-not $sized) { [CiqSnap]::Fit($sim.MainWindowHandle, $fitW, $fitH); $sized = $true }
            $b = [CiqSnap]::Take($sim.MainWindowHandle)
            $spread = [CiqSnap]::Spread($b)
            $b.Dispose()
            if (-not $cleared) { if ($spread -lt 0.01) { $cleared = $true } }
            elseif ($spread -gt 0.05) { $shown = $true; break }
        }
        Start-Sleep -Milliseconds 500
    }
    Start-Sleep 3
    $sim.Refresh()
    New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
    $b = [CiqSnap]::Take($sim.MainWindowHandle)
    $b.Save($Out, [Drawing.Imaging.ImageFormat]::Png)
    $b.Dispose()
}
finally {
    Stop-Simulator
    $lock.Dispose()
    Remove-Item $prg -ErrorAction SilentlyContinue
}

if (-not $shown) {
    Write-Error "No new face within $Wait s (window cleared: $cleared). monkeydo said: $(Get-Content $log -Raw)"
    exit 1
}
$Out
