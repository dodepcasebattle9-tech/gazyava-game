#!/usr/bin/env python3
"""Prove a built binary really carries the current game bundle.

Scans an executable (or the raw exe/dist artefact) for the NSPK container the
launcher embeds, then checks every entry byte-for-byte against the working tree.
This is how the Windows .exe gets verified without a Windows machine: the .pak
payload and the serving logic are shared, and the PE structure is checked too.

    python3 exe/verify-bundle.py exe/dist/NO-SIGNAL-03.17.exe
"""
import hashlib
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def find_pak(blob):
    off = blob.find(b"NSPK")
    while off != -1:
        try:
            count, = struct.unpack_from("<I", blob, off + 4)
        except struct.error:
            return None
        if 1 <= count <= 512:
            i, entries = off + 8, []
            ok = True
            for _ in range(count):
                try:
                    plen, = struct.unpack_from("<H", blob, i)
                except struct.error:
                    ok = False
                    break
                i += 2
                path = blob[i:i + plen]
                i += plen
                dlen, = struct.unpack_from("<I", blob, i)
                i += 4
                data = blob[i:i + dlen]
                i += dlen
                if len(path) != plen or len(data) != dlen or not path.startswith(b"/"):
                    ok = False
                    break
                entries.append((path.decode("utf-8", "replace"), data))
            if ok and entries:
                return entries
        off = blob.find(b"NSPK", off + 1)
    return None


def check_pe(path, blob):
    problems = []
    if blob[:2] != b"MZ":
        problems.append("no MZ header")
        return problems
    pe = struct.unpack("<I", blob[0x3C:0x40])[0]
    if blob[pe:pe + 4] != b"PE\x00\x00":
        problems.append("no PE signature")
        return problems
    mach, = struct.unpack("<H", blob[pe + 4:pe + 6])
    magic, = struct.unpack("<H", blob[pe + 24:pe + 26])
    subsys, = struct.unpack("<H", blob[pe + 24 + 68:pe + 24 + 70])
    if mach != 0x8664:
        problems.append(f"machine 0x{mach:04x} is not x86-64")
    if magic != 0x20B:
        problems.append(f"optional header 0x{magic:04x} is not PE32+")
    if subsys not in (2, 3):
        problems.append(f"subsystem {subsys} is not GUI/CUI")
    low = blob.lower()
    for need in (b"ws2_32.dll", b"kernel32.dll", b"shell32.dll", b"user32.dll"):
        if need not in low:
            problems.append(f"missing import {need.decode()}")
    for api in (b"WSAStartup", b"WSAPoll", b"getsockname", b"ShellExecuteW",
                b"MessageBoxW", b"GetConsoleWindow", b"CreateProcessW"):
        if api not in blob:
            problems.append(f"win32 API never referenced: {api.decode()}")
    print("  PE32+ x86-64, subsystem=%d (%s), imports: %s"
          % (subsys, "GUI" if subsys == 2 else "console",
             ", ".join(d for d in ("ws2_32", "kernel32", "shell32", "user32")
                       if d.encode() in blob.lower())))
    return problems


def main():
    targets = sys.argv[1:] or [os.path.join(ROOT, "exe", "dist", "NO-SIGNAL-03.17.exe")]
    bad = False
    for t in targets:
        blob = open(t, "rb").read()
        print(f"\n### {t}  ({len(blob):,} B)")
        if t.endswith(".exe"):
            probs = check_pe(t, blob)
            for p in probs:
                print("  FAIL", p)
            bad |= bool(probs)
        entries = find_pak(blob)
        if not entries:
            print("  FAIL no NSPK bundle found inside the binary")
            bad = True
            continue
        print(f"  bundle: {len(entries)} files, {sum(len(d) for _, d in entries):,} B")
        for path, data in entries:
            local = os.path.join(ROOT, path.lstrip("/"))
            if not os.path.exists(local):
                print(f"  FAIL {path:<32} not in working tree")
                bad = True
                continue
            want = hashlib.sha256(open(local, "rb").read()).hexdigest()[:16]
            got = hashlib.sha256(data).hexdigest()[:16]
            flag = "ok  " if want == got else "FAIL"
            if want != got:
                bad = True
            print(f"  {flag} {path:<32} {len(data):>9,} B  {got}")
    print("\nVERIFY:", "ALL PASS" if not bad else "FAILURES")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
