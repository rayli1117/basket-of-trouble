"""Offline evidence for an unsigned portable build. No network or app launch."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "desktop"
sys.path.insert(0, str(DESKTOP))
import build

# Independent inventory. Review rights and update this list on asset changes.
GAME = ["index.html", "sim.js", "net.js", "audio.js", "hints.js", "render.js",
        "input.js", "main.js", "vendor/peerjs.min.js"]
NOTICES = ["notices/" + name + ".txt" for name in
           ("eventemitter3", "peerjs-js-binarypack", "sdp", "webrtc-adapter")]
APP = "resources/app/"


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inventory():
    html, files = build.game_files(ROOT)
    require(files == GAME, "Reconcile the reviewed game list, including input.js")
    require("fonts.googleapis.com" not in html and "fonts.gstatic.com" not in html,
            "Remote Google font reference in desktop HTML")
    sources = GAME + ["vendor/peerjs.LICENSE"] + [
        "desktop/" + s for s in NOTICES + ["SOURCES.md", "package.json", "desktop.cjs", "build.py"]]
    hashes = {}
    for name in sources:
        p = ROOT / name
        require(p.resolve() == p and p.is_file() and p.stat().st_size, f"Check source {name}")
        hashes[name] = build.digest(p)
    require(hashes["vendor/peerjs.min.js"] == build.PEER, "PeerJS pin changed")
    require(json.loads((DESKTOP / "package.json").read_bytes())["main"] == "desktop.cjs",
            "Unexpected Electron entry")
    return html, hashes


def verify_tree(folder, expected, url, pin):
    require(folder.is_dir() and not folder.is_symlink(), "Missing or linked package")
    actual = set()
    for p in folder.rglob("*"):
        require(not p.is_symlink() and (p.is_dir() or p.is_file()), "Unexpected link or special file")
        if p.is_file():
            actual.add(p.relative_to(folder).as_posix())
    # Never log unreviewed filenames or read paths supplied by a manifest.
    require(actual == set(expected) | {"manifest.json"}, "Package file set changed")
    for name, digest in expected.items():
        require(build.digest(folder / name) == digest, f"Content mismatch in {name}")
    manifest = folder / "manifest.json"
    require(json.loads(manifest.read_bytes()) == dict(runtime=url, sha256=pin, files=expected),
            "Manifest differs from reviewed inputs")
    return {"files": len(expected), "manifest_sha256": build.digest(manifest)}


def verify(target, html, hashes):
    archive, url = build.runtime(target, offline=True)
    exe = "BasketOfTrouble" + (".exe" if target == "win32" else "")
    expected = {}
    with ZipFile(archive) as bundle:
        for item in bundle.infolist():
            if item.is_dir() or item.filename == "resources/default_app.asar":
                continue
            name = exe if item.filename in ("electron", "electron.exe") else item.filename
            with bundle.open(item) as stream:
                expected[name] = hashlib.file_digest(stream, "sha256").hexdigest()
    require({exe, "LICENSE", "LICENSES.chromium.html"} <= expected.keys(), "Incomplete runtime")
    for name in [*NOTICES, "SOURCES.md"]:
        expected[name] = hashes["desktop/" + name]
    for name in ("desktop.cjs", "package.json"):
        expected[APP + name] = hashes["desktop/" + name]
    for name in GAME + ["vendor/peerjs.LICENSE"]:
        expected[APP + "game/" + name] = hashes[name] if name != "index.html" else sha(html.encode())
    expected[APP + "resources.json"] = sha((json.dumps(GAME, indent=2) + "\n").encode())
    folder = DESKTOP / "dist" / f"BasketOfTrouble-{target}-x64"
    report = verify_tree(folder, expected, url, build.SHA256[target])
    if target == "linux":
        require((folder / exe).stat().st_mode & 0o111, "Linux executable bit missing")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=["linux", "win32"], action="append", default=[])
    args = parser.parse_args()
    html, hashes = inventory()
    print(json.dumps({"source_sha256": hashes, "electron": build.VERSION,
                      "packages": {t: verify(t, html, hashes) for t in args.target}},
                     indent=2, sort_keys=True))
