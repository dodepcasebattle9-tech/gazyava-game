#!/usr/bin/env python3
"""Pack the game files into exe/game.pak — a flat container the native
launcher embeds with @embedFile and serves from memory.

Format (all little-endian):
  "NSPK" | u32 entry_count
  entry: u16 path_len | path bytes (utf-8, leading '/') | u32 data_len | data bytes
"""
import glob
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "exe", "game.pak")

GLOBS = [
    "index.html",
    "style.css",
    "js/*.js",
    "vendor/three.module.js",
    "vendor/*.txt",
    "docs/*.md",
    "README.md",
]


def collect():
    seen, paths = set(), []
    for pattern in GLOBS:
        for p in sorted(glob.glob(os.path.join(ROOT, pattern))):
            if not os.path.isfile(p):
                continue
            rel = "/" + os.path.relpath(p, ROOT).replace(os.sep, "/")
            if rel in seen:
                continue
            seen.add(rel)
            paths.append((rel, p))
    return sorted(paths)


def main():
    blobs = []
    total = 0
    for web_path, fs_path in collect():
        with open(fs_path, "rb") as fh:
            data = fh.read()
        pb = web_path.encode("utf-8")
        if len(pb) > 0xFFFF or len(data) > 0xFFFFFFFF:
            sys.exit("entry too large: %s" % web_path)
        blobs.append(struct.pack("<H", len(pb)) + pb + struct.pack("<I", len(data)) + data)
        total += len(data)
        print("  + %-34s %9d B" % (web_path, len(data)))

    pak = b"NSPK" + struct.pack("<I", len(blobs)) + b"".join(blobs)
    with open(OUT, "wb") as fh:
        fh.write(pak)
    print("packed %d files, %d B raw -> %d B %s"
          % (len(blobs), total, len(pak), OUT))


if __name__ == "__main__":
    main()
