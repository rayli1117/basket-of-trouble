"""Build a clean portable x64 directory from a verified Electron release."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
VERSION = "45.8.3"
SHA256 = {
    "linux": "274b637d90afc70e027efac2423161769b4ccc953c3af248d0287af6e6fe5d4c",
    "win32": "ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600",
}
PEER = "7604d8c31bec4f134b0d15c2d80b1d095ea18af005354f439f14291fcd7b4168"
FONT = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=LXGW+Marker+Gothic&display=swap">'


# Reviewed classic scripts, in load order. input.js joins the sequence with
# couch co-op. PeerJS is requested lazily by net.js, never at offline startup.
SCRIPTS = ("sim.js", "commands.js", "net.js", "audio.js", "language.js", "hints.js", "render.js",
           "local-ui.js", "input.js", "main.js")
LAZY = ("vendor/peerjs.min.js",)


class GameHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.in_script = False

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            if len(attrs) != 1 or attrs[0][0] != "src" or not attrs[0][1]:
                raise SystemExit("Expected a local classic script with only src")
            self.scripts.append(attrs[0][1])
            self.in_script = True
        elif tag == "base" or (tag == "link" and dict(attrs).get("href") != "data:,"):
            raise SystemExit(f"Unexpected desktop resource: {tag}")

    def handle_startendtag(self, tag, attrs):
        if tag == "script":
            raise SystemExit("Script tags require an explicit closing tag")
        super().handle_startendtag(tag, attrs)

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_script = False

    def handle_data(self, data):
        if self.in_script and data.strip():
            raise SystemExit("Inline scripts are not allowed")


def game_files(root):
    html = (root / "index.html").read_text(encoding="utf8")
    if html.count(FONT) != 1:
        raise SystemExit("Recheck external font dependencies in index.html")
    html = html.replace(FONT, "")
    page = GameHTML()
    page.feed(html)
    page.close()
    expected = [s for s in SCRIPTS if s != "input.js" or (root / s).exists()]
    if page.in_script or page.scripts != expected:
        raise SystemExit(f"Review desktop scripts and order: expected {expected}, got {page.scripts}")
    files = ["index.html", *page.scripts, *LAZY]
    for name in files:
        path = root / name
        if not path.is_file() or path.resolve() != root.resolve() / name:
            raise SystemExit(f"Missing or linked game resource: {name}")
    return html, files


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def runtime(target, offline):
    name = f"electron-v{VERSION}-{target}-x64.zip"
    url = f"https://github.com/electron/electron/releases/download/v{VERSION}/{name}"
    cache = HERE / ".cache" / name
    if not cache.exists() and not offline:
        cache.parent.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=cache.parent) as temp:
            download = Path(temp) / name
            subprocess.run(["curl", "--disable", "--proto", "=https", "-fSL", "--retry", "2",
                            "--output", str(download), url], check=True)
            if digest(download) != SHA256[target]:
                raise SystemExit("Electron download checksum mismatch")
            download.replace(cache)
    if not cache.is_file() or digest(cache) != SHA256[target]:
        raise SystemExit(f"Missing or invalid runtime: {cache}")
    return cache, url


def build(target, offline):
    html, files = game_files(ROOT)
    archive, url = runtime(target, offline)
    if digest(ROOT / "vendor/peerjs.min.js") != PEER:
        raise SystemExit("Review PeerJS version and licenses before changing the pin")
    out = HERE / "dist" / f"BasketOfTrouble-{target}-x64"
    if out.exists():
        raise SystemExit(f"Move the previous build before rebuilding: {out}")
    out.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp) / out.name
        with ZipFile(archive) as bundle:
            for entry in bundle.infolist():
                if entry.filename == "resources/default_app.asar":
                    continue
                file = Path(bundle.extract(entry, stage))
                if target == "linux" and not entry.is_dir():
                    file.chmod(0o755 if entry.external_attr >> 16 & 0o111 else 0o644)

        suffix = ".exe" if target == "win32" else ""
        (stage / ("electron" + suffix)).rename(stage / ("BasketOfTrouble" + suffix))
        app = stage / "resources/app"
        game = app / "game"
        (game / "vendor").mkdir(parents=True)
        for name in ("desktop.cjs", "package.json"):
            shutil.copyfile(HERE / name, app / name)
        # Generate the protocol map from exactly the resources we stage.
        (game / "index.html").write_text(html, encoding="utf8", newline="\n")
        for name in files:
            if name != "index.html":
                shutil.copyfile(ROOT / name, game / name)
        shutil.copyfile(ROOT / "vendor/peerjs.LICENSE", game / "vendor/peerjs.LICENSE")
        (app / "resources.json").write_text(json.dumps(files, indent=2) + "\n",
                                            encoding="utf8", newline="\n")

        shutil.copytree(HERE / "notices", stage / "notices")
        shutil.copyfile(HERE / "SOURCES.md", stage / "SOURCES.md")
        for name in ("LICENSE", "LICENSES.chromium.html"):
            if not (stage / name).is_file():
                raise SystemExit(f"Missing runtime notice: {name}")
        manifest = {"runtime": url, "sha256": SHA256[target], "files": {
            file.relative_to(stage).as_posix(): digest(file)
            for file in sorted(stage.rglob("*")) if file.is_file()
        }}
        (stage / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n",
                                              encoding="utf8", newline="\n")
        stage.rename(out)
    print(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=SHA256)
    parser.add_argument("--offline", action="store_true", help="only use the local cache")
    args = parser.parse_args()
    build(args.target, args.offline)
