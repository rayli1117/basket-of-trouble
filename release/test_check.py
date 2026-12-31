"""Use disposable fixtures, never change the game or a built package."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from release import check


class Audit(unittest.TestCase):
    def test_inventory(self):
        html, hashes = check.inventory()
        self.assertNotIn("fonts.googleapis.com", html)
        self.assertTrue({"hints.js", "input.js", "vendor/peerjs.LICENSE"} <= hashes.keys())
        # A legacy build might accept losing both the script tag and its file.
        old = [s for s in check.GAME if s != "input.js"]
        with patch.object(check.build, "game_files", return_value=(html, old)):
            with self.assertRaises(SystemExit):
                check.inventory()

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
