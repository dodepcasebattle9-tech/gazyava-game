#!/usr/bin/env python3
"""Build the two deliverable archives.

  NO-SIGNAL-03.17-WINDOWS.zip  native .exe (the one the player wants) + web fallback
  NO-SIGNAL-03.17.zip          browser build only (source layout)

Both are deterministic single-top-folder zips, deflated, no timestamps needed
beyond what zipfile stores.
"""
import os
import time
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "exe", "dist")

WEB_FILES = [
    "index.html",
    "style.css",
    "README.md",
    ".gitignore",
    "js/game.js",
    "js/models.js",
    "js/psx.js",
    "js/audio.js",
    "js/data.js",
    "vendor/three.module.js",
    "vendor/THREE-LICENSE.txt",
    "docs/STORY.md",
    "tests/run-tests.sh",
    "tests/play.mjs",
    "tests/horror.mjs",
    "tests/dom.stub.mjs",
    "tests/three.stub.mjs",
]
EXES = ["NO-SIGNAL-03.17.exe", "NO-SIGNAL-03.17-windowed.exe"]
NOTES = "exe/pkg/ИГРАЙ-ЗДЕСЬ.txt"


def stamp(zf, name, data, when):
    info = zipfile.ZipInfo(name, date_time=when)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    zf.writestr(info, data)


def now_tuple():
    return time.gmtime(int(time.time()))[:6]


def build_windows(when):
    out = os.path.join(ROOT, "NO-SIGNAL-03.17-WINDOWS.zip")
    top = "NO-SIGNAL-03.17-WINDOWS"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for e in EXES:
            p = os.path.join(DIST, e)
            if not os.path.exists(p):
                raise SystemExit(f"missing {p} — run: bash exe/build-exe.sh")
            stamp(zf, f"{top}/{e}", open(p, "rb").read(), when)
        stamp(zf, f"{top}/ИГРАЙ-ЗДЕСЬ.txt", open(os.path.join(ROOT, NOTES), "rb").read(), when)
        for f in WEB_FILES:
            src = os.path.join(ROOT, f)
            if os.path.exists(src):
                stamp(zf, f"{top}/web/{f}", open(src, "rb").read(), when)
    return out


def build_web(when):
    out = os.path.join(ROOT, "NO-SIGNAL-03.17.zip")
    top = "NO-SIGNAL-03.17"
    extra = ["exe/launcher.zig", "exe/net_win.zig", "exe/net_posix.zig",
             "exe/mkpak.py", "exe/build-exe.sh", "exe/test-exe.py", NOTES]
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for f in WEB_FILES + extra:
            src = os.path.join(ROOT, f)
            if os.path.exists(src):
                stamp(zf, f"{top}/{f}", open(src, "rb").read(), when)
    return out


def report(path):
    size = os.path.getsize(path)
    with zipfile.ZipFile(path) as zf:
        n = len(zf.namelist())
        raw = sum(i.file_size for i in zf.infolist())
        bad = zf.testzip()
        assert bad is None, f"corrupt entry: {bad}"
    print(f"{os.path.basename(path):<34} {size:>10,} B  ({size/1048576:.2f} MB)  {n:>3} entries  raw {raw:,} B")


if __name__ == "__main__":
    when = now_tuple()
    report(build_windows(when))
    report(build_web(when))
