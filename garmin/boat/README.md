# Porting the watch face on boat

The face is made for the Venu 3. These files let three Claude Code sessions on [boat](https://boat.dev)
sandboxes bring it to 72 more watches (73 with the Venu 3), each session in its own Linux sandbox, and bring the work
back here as git branches. Nothing in a sandbox can push: the work comes home as git bundles.

| Session | Watches | Branch | Starts from |
| --- | --- | --- | --- |
| 1. [Round AMOLED](briefs/1-amoled-round.md) | 51: 360, 390, 416, 454 and 466 px | `garmin-amoled-round` | `main` |
| 2. [Round MIP](briefs/2-mip-round.md) | 19: 218, 240, 260 and 280 px, 64 colours | `garmin-mip-round` | session 1 |
| 3. [Rectangle](briefs/3-rectangle.md) | 3: Venu Sq 2 (Music) and Venu X1 | `garmin-rectangle` | session 1 |

What every session shares is in [briefs/common.md](briefs/common.md). The watches are listed in
[devices.txt](devices.txt): every watch face device in the SDK with Connect IQ 4.2 or newer, except the
three Instincts with 1-bit semi-octagon screens. Older watches (fenix 6, Venu 1, vivoactive 4) lack
the API the face needs.

Session 1 goes first and alone, because it makes the layout follow the screen's size, which the
others build on. Then sessions 2 and 3 run side by side. That also fits the free trial, which runs two
sandboxes at a time.

## What is in here

- `pack.py` packs what a sandbox cannot download itself: the device files for these watches and the
  fonts their simulator uses for English (both from the SDK Manager on this PC, which needs a Garmin sign-in), and
  Familjen Grotesk. No keys.
- `setup.sh` runs once in the base sandbox: Java 17, the Linux SDK (Garmin serves it without a
  sign-in), the simulator's libraries, the device files, Python for `tools/make_assets.py`, a
  throwaway developer key and a clone of the repository.
- `smoke.sh` builds the Venu 3 face and takes one picture of it in the simulator.
- `shot.sh` is what the sessions use to look at the face on a watch.

## Running it

From the repository's root, in PowerShell. (Git Bash turns `/home/user/...` into a Windows path: set
`MSYS_NO_PATHCONV=1` there first.)

1. **Check that no API key reaches the sandboxes.** The default profile should hold only the Claude
   sign-in, so the sessions run on the subscription:

   ```powershell
   boat ai profiles
   ```

2. **Pack, make the base sandbox and set it up** (about 15 minutes):

   ```powershell
   python garmin/boat/pack.py $env:TEMP\ciq-pack.tar.gz
   $base = (boat new --name garmin-base --label purpose=garmin --ttl 7200 --json | Select-Object -First 1 | ConvertFrom-Json).id
   boat push $base garmin/boat --to /home/user/boat
   boat files put $base $env:TEMP\ciq-pack.tar.gz /home/user/ciq-pack.tar.gz
   boat exec $base --timeout 1800 "bash ~/boat/setup.sh"
   ```

3. **The smoke test.** This decides whether the sessions can see what they make:

   ```powershell
   boat exec $base --timeout 600 "bash ~/boat/smoke.sh"
   boat files get $base /home/user/out/smoke.png $env:TEMP\smoke.png
   boat exec $base "env | grep -cE 'DEEPSEEK|ANTHROPIC_API_KEY|OPENAI'"
   ```

   The picture should show the Venu 3 face, and the last line should print 0. If the simulator does
   not start, read what `setup.sh` said about missing libraries and fix it there. If it cannot be made
   to work, the sessions can still build for every watch, but the looking has to happen on the PC.

4. **Stop the base, fork session 1 from it and start the agent:**

   ```powershell
   boat stop $base
   $s1 = (boat fork $base --wait --label purpose=garmin --json | Select-Object -First 1 | ConvertFrom-Json).id
   boat rename $s1 garmin-amoled-round
   boat prompt $s1 --provider claude --model opus-5-5 "Read ~/boat/briefs/common.md and ~/boat/briefs/1-amoled-round.md, and do the work they describe." *> $env:TEMP\boat-s1.log
   ```

   While an agent works, its sandbox does not stop on its own. `boat events $s1` follows what it does
   from another window, and `boat steer $s1 "..."` tells it something without stopping it.

5. **Bring session 1 home and look at it:**

   ```powershell
   boat exec $s1 "cd ~ && tar -czf out.tar.gz out"
   boat files get $s1 /home/user/out.tar.gz $env:TEMP\boat-s1.tar.gz
   New-Item -ItemType Directory -Force $env:TEMP\boat-s1 | Out-Null
   tar -xzf $env:TEMP\boat-s1.tar.gz -C $env:TEMP\boat-s1
   git fetch $env:TEMP\boat-s1\out\garmin-amoled-round.bundle garmin-amoled-round:garmin-amoled-round
   ```

   Read `REPORT.md`, look at the pictures and the branch, and build it on the PC for the Venu 3 before
   going on. If something should change, prompt the same sandbox again with `--resume` and the
   conversation id from `boat conversations $s1`.

6. **Stop session 1, fork sessions 2 and 3 from it and start both:**

   ```powershell
   boat stop $s1
   $s2 = (boat fork $s1 --wait --label purpose=garmin --json | Select-Object -First 1 | ConvertFrom-Json).id
   boat rename $s2 garmin-mip-round
   $s3 = (boat fork $s1 --wait --label purpose=garmin --json | Select-Object -First 1 | ConvertFrom-Json).id
   boat rename $s3 garmin-rectangle
   ```

   Then prompt each as in step 4, with `2-mip-round.md` and `3-rectangle.md`, in two windows. Bring
   them home as in step 5.

7. **Afterwards.** Stop every sandbox. A stopped sandbox keeps its disk for 14 days, so a session can
   be resumed for changes. Delete them once their branches are merged.

## Checking a change afterwards

`compare.sh` (in a sandbox) and `local/compare.ps1` (on the PC) take the same scenes before and
after a change and compare them pixel by pixel, with `compare_shots.py`. `scene.sh` takes one scene
on one watch. The README in `garmin/` says which checks each kind of change needs.

## Running sessions 2 and 3 on the PC instead

To compare a boat sandbox with this PC (a Ryzen 5 7600X, 12 threads, against the sandbox's 4 vCPUs),
sessions 2 and 3 can run as Claude Code sessions here, each in its own worktree.
[briefs/common-pc.md](briefs/common-pc.md) is what they read in place of the sandbox parts, and
`local/shot.ps1` is the Windows twin of `shot.sh`.

- Each picture opens the simulator on the screen for 15 to 30 seconds. There is one simulator on the
  PC, so the two sessions take turns with it through a lock in `shot.ps1`, and a simulator of your own
  is closed while they run.
- The sessions build with `C:\Users\9914k\ConnectIQ\throwaway_key.der`. The store key next to it is
  never used.

Once session 1 is home (step 5 above):

1. Session 1's branch `garmin-amoled-round` is in the repository, and its report and pictures are in
   `C:\Users\9914k\ConnectIQ\out\garmin-amoled-round`.
2. Copy this folder to `C:\Users\9914k\ConnectIQ\boat`, so the sessions read the same briefs whatever
   their worktree holds.
3. Start two Claude Code sessions, each in a new worktree from `garmin-amoled-round`, on
   `garmin-mip-round` and `garmin-rectangle`, with: "Read `C:\Users\9914k\ConnectIQ\boat\briefs\common-pc.md`,
   then `common.md` and `2-mip-round.md` (or `3-rectangle.md`) in the same folder, and do the work they
   describe."

To compare: how long each session took from start to finish, how many pictures it took and how long
one took, how long a build took, and how good the result is. Session 1 on boat did different work
from sessions 2 and 3, so the times say most about the machines when set against the work done.

## What it costs

On the free trial: two sandboxes at a time, 25 hours of machine time, ending 26 December 2026, after
which the $20 plan starts unless it is cancelled. The machines cost $0.036 an hour, so the whole port
(about 15 to 25 hours) is covered by the trial. The agents run on the Claude subscription, so their
work counts against its usage limits, more quickly while two run at once, and costs no extra money.
