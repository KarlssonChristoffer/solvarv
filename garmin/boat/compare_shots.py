"""Compares two sets of simulator pictures of the face, taken by compare.sh or compare.ps1.

    python compare_shots.py <base dir> <head dir> <out dir> <devices dir>

Each set holds <device>/<scene>.png: the whole simulator window. Each picture is cut down to the
watch's screen (found by where the watch's own picture sits in the window, so the window's frame,
menu and memory line are left out), and the two screens are compared pixel by pixel.

For every scene that differs it writes <out dir>/<device>-<scene>.png: before, after, and the after
picture dimmed with the changed pixels in red: dark red for faint changes, bright red for clear ones. Always-on scenes also get their share of lit pixels,
against Garmin's limit of 10 %. The summary goes to <out dir>/REPORT.md and to the screen.
Exits 0 when nothing differs and no limit is broken, 1 otherwise.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

AOD_LIMIT = 0.10
CLEAR = 16  # a change larger than this, of 255, is one that can be seen


def screen_box(window: np.ndarray, dev_dir: Path):
    """Where the watch's screen is in a window picture, (x, y, w, h), and which of its pixels show
    (the watch's picture can cover the screen's edge)."""
    sim = json.loads((dev_dir / "simulator.json").read_text(encoding="utf-8"))
    loc = sim["display"]["location"]
    frame = np.asarray(Image.open(dev_dir / sim["image"]).convert("RGBA")).astype(np.int16)
    fh, fw = frame.shape[:2]
    # Compare only the watch's picture round the screen, where it is solid.
    mask = frame[:, :, 3] == 255
    mask[loc["y"]:loc["y"] + loc["height"], loc["x"]:loc["x"] + loc["width"]] = False
    ys, xs = np.nonzero(mask)
    pick = np.linspace(0, len(ys) - 1, min(len(ys), 4000)).astype(int)
    ys, xs = ys[pick], xs[pick]
    want = frame[ys, xs, :3]
    wh, ww = window.shape[:2]
    best = None
    for oy in range(0, max(1, wh - fh + 1)):
        for ox in range(0, max(1, ww - fw + 1)):
            got = window[ys + oy, xs + ox, :3]
            err = np.abs(got - want).mean()
            if best is None or err < best[0]:
                best = (err, ox, oy)
    err, ox, oy = best
    if err > 12:
        raise RuntimeError(f"the watch's picture was not found in the window (error {err:.1f})")
    x, y, w, h = loc["x"], loc["y"], loc["width"], loc["height"]
    shows = frame[y:y + h, x:x + w, 3] == 0
    return (ox + x, oy + y, w, h), shows


def load_screen(path: Path, dev_dir: Path):
    window = np.asarray(Image.open(path).convert("RGB")).astype(np.int16)
    (x, y, w, h), shows = screen_box(window, dev_dir)
    return window[y:y + h, x:x + w], shows


def lit_share(screen: np.ndarray, shows: np.ndarray) -> float:
    """The share of the round screen's pixels that are not black, leaving out any the watch's
    picture covers."""
    h, w = screen.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    inside = ((xx - (w - 1) / 2) ** 2 + (yy - (h - 1) / 2) ** 2 <= (w / 2) ** 2) & shows
    lit = screen.max(axis=2) > 0
    return float((lit & inside).sum() / inside.sum())


def marked(before: np.ndarray, after: np.ndarray, diff: np.ndarray) -> Image.Image:
    """Before, after, and the after picture dimmed: faint changes dark red, clear ones bright red."""
    dim = (after * 0.3).astype(np.uint8)
    dim[(diff > 0) & (diff <= CLEAR)] = [120, 24, 24]
    dim[diff > CLEAR] = [255, 40, 40]
    gap = np.full((before.shape[0], 8, 3), 64, np.uint8)
    row = np.concatenate([before.astype(np.uint8), gap, after.astype(np.uint8), gap, dim], axis=1)
    return Image.fromarray(row)


def main() -> int:
    base, head, out, devices = (Path(a) for a in sys.argv[1:5])
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    bad = False
    for pic in sorted(head.glob("*/*.png")):
        dev, scene = pic.parent.name, pic.stem
        after, shows = load_screen(pic, devices / dev)
        row = {"device": dev, "scene": scene}
        if scene.startswith("aod"):
            row["lit"] = lit_share(after, shows)
            if row["lit"] > AOD_LIMIT:
                bad = True
        old = base / dev / f"{scene}.png"
        if not old.exists():
            row["result"] = "new"
        else:
            before, _ = load_screen(old, devices / dev)
            diff = np.abs(before - after).max(axis=2)
            changed = diff > 0
            n = int(changed.sum())
            if n == 0:
                row["result"] = "same"
            else:
                bad = True
                ys, xs = np.nonzero(changed)
                row["result"] = "differs"
                row["pixels"] = n
                row["visible"] = int((diff > CLEAR).sum())
                row["max"] = int(diff.max())
                row["box"] = f"{xs.min()},{ys.min()} to {xs.max()},{ys.max()}"
                marked(before, after, diff).save(out / f"{dev}-{scene}.png")
        rows.append(row)

    lines = ["| Watch | Scene | Result | Changed pixels | Of them clearly (>16/255) | Largest change | Where | Lit (always-on) |",
             "|---|---|---|---|---|---|---|---|"]
    for r in rows:
        lit = f"{r['lit'] * 100:.1f} %" + (" (over 10 %!)" if r["lit"] > AOD_LIMIT else "") if "lit" in r else ""
        lines.append(f"| {r['device']} | {r['scene']} | {r['result']} | {r.get('pixels', '')} | "
                     f"{r.get('visible', '')} | {r.get('max', '')} | {r.get('box', '')} | {lit} |")
    differ = [r for r in rows if r["result"] == "differs"]
    new = [r for r in rows if r["result"] == "new"]
    summary = (f"{len(rows)} pictures: {len(rows) - len(differ) - len(new)} the same, {len(differ)} differ, "
               f"{len(new)} new (no picture to compare with).")
    if differ:
        summary += " Look at the pictures named <watch>-<scene>.png next to this report: before, after, and faint changes in dark red, clear ones in bright red."
    text = "# Pictures compared\n\n" + summary + "\n\n" + "\n".join(lines) + "\n"
    (out / "REPORT.md").write_text(text, encoding="utf-8")
    print(text)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
