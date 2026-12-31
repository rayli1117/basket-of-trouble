"""Use disposable fixtures, never change the game or a built package."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from release import check


class Audit(unittest.TestCase):
    def test_inventory(self):
        html, files, hashes = check.inventory()
        self.assertNotIn("fonts.googleapis.com", html)
        self.assertEqual(files, ["index.html", *check.build.SCRIPTS, *check.build.LAZY])
        self.assertTrue({"hints.js", "input.js", "vendor/peerjs.LICENSE"} <= hashes.keys())

    def test_approved_extensions_and_page_order(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            (root / "vendor").mkdir()
            scripts = [*check.build.SCRIPTS[:-1], "new-ui.js", "main.js"]
            for name in scripts + list(check.build.LAZY):
                (root / name).touch()

            def page(names):
                tags = "".join(f'<script src="{n}"></script>' for n in names)
                (root / "index.html").write_text(check.build.FONT + tags, encoding="utf8")

            page(scripts)
            with self.assertRaises(SystemExit):  # Present on disk, not approved.
                check.game_resources(root)
            with patch.object(check.build, "SCRIPTS", scripts):
                self.assertIn("new-ui.js", check.game_resources(root)[1])
                for bad in (scripts[:-2] + ["main.js"], scripts[::-1], scripts + ["new-ui.js"]):
                    page(bad)
                    with self.assertRaises(SystemExit):
                        check.game_resources(root)
                page(scripts)
                (root / "new-ui.js").unlink()
                with self.assertRaisesRegex(SystemExit, "new-ui.js"):
                    check.game_resources(root)
                (root / "new-ui.js").touch()
                (root / "input.js").unlink()
                page([s for s in scripts if s != "input.js"])
                with self.assertRaisesRegex(SystemExit, "input.js"):
                    check.game_resources(root)

    def test_paths_rejected_before_read(self):
        for name in ("../outside.js", "/a.js", "vendor/../a.js", "https://example.invalid/a.js",
                     "a.js?x", "a.js#x", r"vendor\a.js", "a%2fb.js", "MAIN.js"):
            with self.subTest(name=name), patch.object(check.build, "LAZY", [*check.build.LAZY, name]):
                with patch.object(check.build, "game_files") as load:
                    with self.assertRaisesRegex(SystemExit, "path|Duplicate"):
                        check.game_resources(check.ROOT)
                    load.assert_not_called()

    def test_rewritten_protocol_map_and_manifest(self):
        _, files, _ = check.inventory()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            name = check.APP + "resources.json"
            resource = root / name
            resource.parent.mkdir(parents=True)
            expected = {name: check.sha((json.dumps(files, indent=2) + "\n").encode())}
            for changed in (files[:-1], files[::-1], files + ["../extra.js"]):
                resource.write_bytes((json.dumps(changed, indent=2) + "\n").encode())
                manifest = dict(runtime="url", sha256="pin", files={name: check.build.digest(resource)})
                (root / "manifest.json").write_text(json.dumps(manifest))
                with self.assertRaisesRegex(SystemExit, "Content mismatch"):
                    check.verify_tree(root, expected, "url", "pin")

    def test_package(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            entry = root / "main.js"
            entry.write_bytes(b"ok")
            manifest = root / "manifest.json"
            expected = {"main.js": check.sha(b"ok")}

            def write(files):
                manifest.write_text(json.dumps(dict(runtime="url", sha256="pin", files=files)))

            def verify():
                return check.verify_tree(root, expected, "url", "pin")

            write(expected)
            self.assertEqual(verify()["files"], 1)
            write({})
            with self.assertRaises(SystemExit):
                verify()
            write({"main.js": check.sha(b"wrong")})
            entry.write_bytes(b"wrong")
            with self.assertRaises(SystemExit):
                verify()
            write(expected)
            entry.unlink()
            with self.assertRaises(SystemExit):
                verify()
            entry.write_bytes(b"ok")
            (root / "unexpected").touch()
            with self.assertRaises(SystemExit):
                verify()
