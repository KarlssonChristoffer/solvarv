# Porting the solvarv watch face on the PC: what the sessions here share

This is `common.md` for a session that runs on the owner's Windows PC instead of a boat sandbox.
Read `common.md` too, in the same folder as this file: its "Rules" and "When you finish" hold here as
well, except where this page says otherwise. Your own brief (`2-mip-round.md` or `3-rectangle.md`)
was written for a sandbox. Where it speaks of the sandbox, `~/out`, or the `git switch` commands, do
what this page says instead.

The same work also runs on boat sandboxes, and the owner compares the two, so note when you start and
when you finish, in the report.

## This PC

- You are in your own git worktree of the repository, already on your branch, which starts from
  session 1's branch `garmin-amoled-round`. Check that with `git log --oneline -3` first. Stay in your
  worktree: do not edit files in other worktrees or in the main checkout.
- Session 1's report and pictures are in `%USERPROFILE%\ConnectIQ\out\garmin-amoled-round`. Read
  `REPORT.md` there before you start. Leave that folder as it is.
- Your own output goes in `%USERPROFILE%\ConnectIQ\out\<your branch>`: `REPORT.md` and `shots\`.
  That is the `~/out` of `common.md`.
- The briefs and scripts are in `%USERPROFILE%\ConnectIQ\boat`. `devices.txt` there lists the watches.
- The Connect IQ SDK 9.3.1 is in `%APPDATA%\Garmin\ConnectIQ\Sdks`, and the device files for every
  watch are in `%APPDATA%\Garmin\ConnectIQ\Devices`. Java is not on the PATH. Set it in each shell:

  ```powershell
  $ciq = "$env:USERPROFILE\ConnectIQ"
  $env:JAVA_HOME = (Get-ChildItem $ciq -Directory -Filter 'jdk-*' | Select-Object -First 1).FullName
  $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
  $sdk = (Get-ChildItem "$env:APPDATA\Garmin\ConnectIQ\Sdks" -Directory -Filter 'connectiq-sdk-win-*' | Select-Object -Last 1).FullName
  $key = "$ciq\throwaway_key.der"
  ```

- Build, in your worktree's `garmin` folder:
  `& "$sdk\bin\monkeyc.bat" -f monkey.jungle -d <device> -o $env:TEMP\<device>.prg -y $key`.
  Add `-r` for a release build. `-e -o $env:TEMP\solvarv-<your branch>.iq -r` builds every watch in
  the manifest at once: it must pass before you finish.
- **The key is `throwaway_key.der`.** `developer_key.der` in the same folder is the store key: never
  use it, copy it or read it.
- `tools/make_assets.py` runs with the `python` on the PATH, which has its packages. The font is
  `D:\Dev\solvarv\node_modules\@fontsource-variable\familjen-grotesk\files\familjen-grotesk-latin-wght-normal.woff2`.
- Look: `powershell -NoProfile -ExecutionPolicy Bypass -File $env:USERPROFILE\ConnectIQ\boat\local\shot.ps1 -Device <device> -Out <png>`
  from inside your worktree. It builds, runs the face in the simulator and saves a picture of its
  window, with the memory the face uses in the status bar. The scene comes from `source/Debug.mc`.
  Look at each picture yourself before you call anything done.
- **There is one simulator on the PC**, and another session may be using it. `shot.ps1` takes turns
  through a lock, so a picture may wait. Never start or close the simulator yourself, only through
  `shot.ps1`. Its window shows on the owner's screen while a picture is taken, so take the pictures
  you need, not every scene each time.

## When you finish

As in `common.md`, but there is no bundle: commit your work on your branch in your worktree, and
leave it there. Never push. `REPORT.md` also says when you started and finished, and how many
pictures you took.
