"""Offline tests for the desktop page and protocol resource contract."""
from pathlib import Path
import tempfile
import unittest

import build


class Resources(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "vendor").mkdir()
        self.index = self.root / "index.html"
        for name in (*build.SCRIPTS, *build.LAZY):
            (self.root / name).touch()
        self.html = build.FONT + "".join(f'<script src="{s}"></script>' for s in build.SCRIPTS)
        self.index.write_text(self.html)

    def test_current_checkout(self):
        html, files = build.game_files(build.ROOT)
        self.assertNotIn(build.FONT, html)
        self.assertIn("hints.js", files)
        self.assertLess(files.index("language.js"), files.index("hints.js"))
        self.assertIn("vendor/peerjs.min.js", files)
        self.assertNotIn("vendor/peerjs.LICENSE", files)

    def test_with_and_without_input(self):
        self.assertIn("input.js", build.game_files(self.root)[1])
        (self.root / "input.js").unlink()
        with self.assertRaises(SystemExit):
            build.game_files(self.root)
        self.index.write_text(self.html.replace('<script src="input.js"></script>', ""))
        self.assertNotIn("input.js", build.game_files(self.root)[1])

    def test_missing_files_fail_before_runtime_download(self):
        for name in ("hints.js", "local-ui.js", "vendor/peerjs.min.js"):
            with self.subTest(name=name):
                path = self.root / name
                path.unlink()
                with self.assertRaisesRegex(SystemExit, name):
                    build.game_files(self.root)
                path.touch()

    def test_local_ui_load_order(self):
        render = '<script src="render.js"></script>'
        local_ui = '<script src="local-ui.js"></script>'
        controls = '<script src="input.js"></script>'
        for sequence in (local_ui + render + controls, render + controls + local_ui):
            with self.subTest(sequence=sequence):
                self.index.write_text(self.html.replace(render + local_ui + controls, sequence))
                with self.assertRaisesRegex(SystemExit, "scripts and order"):
                    build.game_files(self.root)

    def test_unapproved_scripts(self):
        for src in ("../main.js", "https://example.invalid/main.js", "extra.js", "main.js"):
            with self.subTest(src=src):
                self.index.write_text(self.html + f'<script src="{src}"></script>')
                with self.assertRaises(SystemExit):
                    build.game_files(self.root)
