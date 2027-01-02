#!/usr/bin/env python3
"""Smoke tests for the standalone launcher (exe/launcher.zig).

Runs the Linux build of the exact same sources that produce the .exe and checks
that the embedded bundle is served correctly: byte-identical files, root
mapping, MIME types, traversal rejection, heartbeat, and self-shutdown.

    python3 exe/build-exe.sh && python3 exe/test-exe.py
"""
import concurrent.futures
import hashlib
import os
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BIN = os.environ.get("NS_BIN", os.path.join(ROOT, "exe", "dist", "NO-SIGNAL-03.17-linux"))
PORT = int(os.environ.get("NS_PORT", "8799"))
BASE = f"http://127.0.0.1:{PORT}"

FILES = [
    "/index.html",
    "/style.css",
    "/js/game.js",
    "/js/models.js",
    "/js/psx.js",
    "/js/audio.js",
    "/js/data.js",
    "/vendor/three.module.js",
    "/vendor/THREE-LICENSE.txt",
    "/docs/STORY.md",
    "/README.md",
]

failures = []


def check(name, cond, detail=""):
    print(("PASS  " if cond else "FAIL  ") + f"{name:<34} {detail}")
    if not cond:
        failures.append(name)


def get(path, method="GET", timeout=8):
    req = urllib.request.Request(BASE + path, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), dict(e.headers)


def wait_port(proc, deadline=15.0):
    end = time.time() + deadline
    while time.time() < end:
        if proc.poll() is not None:
            return False
        with socket.socket() as s:
            s.settimeout(0.4)
            try:
                s.connect(("127.0.0.1", PORT))
                return True
            except OSError:
                time.sleep(0.1)
    return False


def main():
    if not os.path.exists(BIN):
        print(f"missing {BIN} — run: python3 exe/build-exe.sh")
        return 2

    proc = subprocess.Popen([BIN, f"--port={PORT}", "--no-browser"],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not wait_port(proc):
        print("FAIL  launcher never listened on the port")
        proc.kill()
        return 1

    try:
        for f in FILES:
            st, body, hdr = get(f)
            local = open(os.path.join(ROOT, f.lstrip("/")), "rb").read()
            same = st == 200 and hashlib.sha256(body).hexdigest() == hashlib.sha256(local).hexdigest()
            check("serve " + f, same, f"{st} {len(body):,}B {hdr.get('Content-Type', '-')}")

        st, body, _ = get("/")
        check("root -> index.html", st == 200 and b"NO SIGNAL" in body, f"{st} {len(body):,}B")

        st, _, _ = get("/js/game.js?v=3")
        check("query string stripped", st == 200, str(st))

        st, _, _ = get("/%2Findex.html")
        check("percent-decoded path", st in (200, 404), str(st))

        st, _, _ = get("/../exe/game.pak")
        check("traversal blocked", st in (400, 404), str(st))

        st, body, _ = get("/missing.js")
        check("404 page", st == 404 and b"404" in body, str(st))

        st, body, hdr = get("/index.html", method="HEAD")
        check("HEAD has no body", st == 200 and body == b"" and hdr.get("Content-Length"),
              f"{st} len={hdr.get('Content-Length')}")

        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
            codes = [c[0] for c in ex.map(lambda f: get(f), FILES * 3)]
        check("33 parallel requests", all(c == 200 for c in codes), f"{codes.count(200)}/{len(codes)} ok")

        st, body, _ = get("/__beat")
        check("heartbeat", st == 200 and b"ok" in body, str(st))

        check("process alive during play", proc.poll() is None)

        st, body, _ = get("/__beat/bye")
        check("goodbye beat", st == 200, str(st))
        try:
            proc.wait(timeout=10)
            check("launcher retires after tab closes", True, f"rc={proc.returncode}")
        except subprocess.TimeoutExpired:
            check("launcher retires after tab closes", False)
    finally:
        if proc.poll() is None:
            proc.kill()

    print("\nLAUNCHER: " + ("ALL PASS" if not failures else f"{len(failures)} FAILURES -> {failures}"))
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
