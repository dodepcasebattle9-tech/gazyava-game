#!/usr/bin/env bash
# Build the standalone NO SIGNAL 03.17 executables.
#
# The .exe is a native Windows PE (x86-64) cross-compiled with Zig: the game
# bundle lives inside it (exe/game.pak via @embedFile), so the player needs no
# python, no node, no browser install and no separate files.
#
#   ./exe/build-exe.sh            # windows + linux builds into exe/dist/
#
# Zig comes from pip (pip install ziglang==0.13.0) so the whole build is
# reproducible inside the repo without a system toolchain.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"
ZIG="${ZIG:-}"
if [ -z "$ZIG" ]; then
  for c in "$ROOT/exe/.zig/venv/bin/python -m ziglang" \
           "$HOME/.local/zigvenv/bin/python -m ziglang" \
           "/home/user/build/zigenv/bin/python -m ziglang" \
           "zig"; do
    if $c version >/dev/null 2>&1; then ZIG="$c"; break; fi
  done
fi
if [ -z "$ZIG" ]; then echo "zig not found — run: python3 -m venv exe/.zig/venv && exe/.zig/venv/bin/pip install ziglang==0.13.0" >&2; exit 1; fi
echo "using: $ZIG ($($ZIG version))"

python3 exe/mkpak.py
mkdir -p exe/dist
rm -f exe/dist/*.o

# --- Windows, console build: banner + URL on screen, dies when the window closes
$ZIG build-exe exe/launcher.zig \
  -O ReleaseFast --subsystem console -target x86_64-windows-gnu \
  -femit-bin=exe/dist/NO-SIGNAL-03.17.exe

# --- Windows, windowed build: no console, retires when the game tab closes
$ZIG build-exe exe/launcher.zig \
  -O ReleaseFast --subsystem windows -target x86_64-windows-gnu \
  -femit-bin=exe/dist/NO-SIGNAL-03.17-windowed.exe

# --- Linux x86-64: same sources, lets CI exercise the serving logic here
$ZIG build-exe exe/launcher.zig -O ReleaseFast -lc -femit-bin=exe/dist/NO-SIGNAL-03.17-linux

ls -la exe/dist/
