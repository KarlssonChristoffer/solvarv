"""Packs what a boat sandbox needs from this PC to build the watch face, and that it cannot fetch itself.

    python garmin/boat/pack.py <out.tar.gz>          pack it
    python garmin/boat/pack.py <out.tar.gz> --list   only say what would go in, and how big it is

The Linux SDK is downloaded in the sandbox (Garmin serves it without a sign-in), but the device files
are not: the SDK Manager needs a Garmin account for them. So they come from this PC's SDK Manager
folder, only for the watches in devices.txt, with the system fonts those watches use in the simulator
and Familjen Grotesk for tools/make_assets.py. Nothing here is a key or a password.

Inside the archive, paths are relative to the sandbox's home folder:
    .Garmin/ConnectIQ/Devices/<id>/...   .Garmin/ConnectIQ/Fonts/...   ciq/familjen-grotesk.woff2
"""

import json
import os
import sys
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
CIQ = Path(os.path.expandvars(r"%APPDATA%\Garmin\ConnectIQ"))
FONT_NAME = "familjen-grotesk-latin-wght-normal.woff2"


def devices() -> list[str]:
    lines = (HERE / "devices.txt").read_text(encoding="utf-8").splitlines()
    return [line.split()[2] for line in lines if line.strip() and not line.startswith("#")]


def familjen() -> Path:
    # The worktree may have no node_modules of its own; the main checkout has.
    for root in [REPO, *REPO.parents]:
        p = root / "node_modules" / "@fontsource-variable" / "familjen-grotesk" / "files" / FONT_NAME
        if p.exists():
            return p
    sys.exit(f"{FONT_NAME} not found: run npm install in the repository first")


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1])
    only_list = "--list" in sys.argv

    files: list[tuple[Path, str]] = []
    fonts: set[str] = set()
    missing = []
    for d in devices():
        folder = CIQ / "Devices" / d
        if not folder.exists():
            missing.append(d)
            continue
        for p in folder.rglob("*"):
            if p.is_file():
                files.append((p, f".Garmin/ConnectIQ/Devices/{d}/{p.relative_to(folder).as_posix()}"))
        sim = json.loads((folder / "simulator.json").read_text(encoding="utf-8"))
        for font_set in sim.get("fonts", []):
            # The face is in English only: the "ww" set. The others are for other scripts (CJK and so on).
            if font_set.get("fontSet") != "ww":
                continue
            for f in font_set.get("fonts", []):
                fonts.add(f["filename"])
    if missing:
        sys.exit("No device files on this PC for: " + " ".join(missing) + ". Get them with the SDK Manager first.")

    font_dir = CIQ / "Fonts"
    for p in sorted(font_dir.iterdir()):
        if p.is_file() and p.name.rsplit(".", 1)[0] in fonts:
            files.append((p, f".Garmin/ConnectIQ/Fonts/{p.name}"))
    files.append((familjen(), "ciq/familjen-grotesk.woff2"))

    size = sum(p.stat().st_size for p, _ in files)
    print(f"{len(devices())} watches, {len(fonts)} system fonts, {len(files)} files, {size / 2**20:.0f} MB")
    if only_list:
        return
    with tarfile.open(out, "w:gz") as tar:
        for p, name in files:
            tar.add(p, arcname=name)
    print(f"wrote {out} ({out.stat().st_size / 2**20:.0f} MB)")


if __name__ == "__main__":
    main()
