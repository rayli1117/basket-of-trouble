"""Exercise the packaged app twice using a disposable profile and Playwright."""
from contextlib import contextmanager
from pathlib import Path
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright


def wait_until(page, expression):
    for _ in range(100):
        if page.evaluate(expression):
            return
        time.sleep(.05)
    raise TimeoutError(expression)


@contextmanager
def launch(chromium, executable, profile):
    port = profile / "DevToolsActivePort"
    port.unlink(missing_ok=True)
    with subprocess.Popen([executable, f"--user-data-dir={profile}",
                           "--remote-debugging-port=0"]) as process:
        try:
            for _ in range(200):
                if process.poll() is not None:
                    raise RuntimeError(f"App exited with {process.returncode}")
                if port.exists() and port.read_text().splitlines():
                    break
                time.sleep(.05)
            endpoint = "http://127.0.0.1:" + port.read_text().splitlines()[0]
            browser = chromium.connect_over_cdp(endpoint, timeout=10000)
            ctx = browser.contexts[0]
            page = ctx.pages[0] if ctx.pages else ctx.wait_for_event("page", timeout=10000)
            page.set_default_timeout(10000)
            page.wait_for_selector("#solo")
            assert page.url == "basket://game/index.html"
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            ctx.set_offline(True)
            page.reload()
            page.wait_for_selector("#solo")
            assert page.evaluate("typeof flightHint === 'function' && !!window.DEBUG")
            yield page
            assert not errors, errors
            page.close()
            assert process.wait(timeout=10) == 0
        finally:
            if process.poll() is None:
                process.terminate()


with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    args = pw.chromium, Path(sys.argv[1]).resolve(), Path(temp)
    with launch(*args) as page:
        assert page.evaluate("typeof require === 'undefined' && typeof process === 'undefined'")
        assert page.evaluate("window.open('https://example.invalid/') === null")
        page.fill("#name", "測試員")
        page.click("#titleLanguage")
        assert page.title() == "Basket of Trouble"
        page.click("#skin2")
        page.click("#lvA1")
        page.click("#solo")
        wait_until(page, "DEBUG.W.ph === 'play' && DEBUG.W.T > .4")
        assert page.evaluate("DEBUG.W.lv === 1 && Object.keys(DEBUG.W.P).length === 2")
        assert page.evaluate("!window.Peer && performance.getEntriesByType('resource').every(r => !/^https?:/.test(r.name))")
        # Exercise the lazy protocol entry without contacting a signalling server.
        page.add_script_tag(url="basket://game/vendor/peerjs.min.js")
        assert page.evaluate("typeof Peer === 'function'")
        page.click("#snd2")
        assert page.evaluate("!Sfx.on")
        page.keyboard.down("d")
        wait_until(page, "DEBUG.body.x > 115")
        page.keyboard.up("d")
        # Reach the existing end-of-level save path without a full-length playthrough.
        page.evaluate("Object.assign(DEBUG.W, {ph: 'win', stars: 2})")
        wait_until(page, "JSON.parse(localStorage.getItem('basket.stars') || '[]')[1] === 2")
        page.evaluate("location.href = 'https://example.invalid/'")
        page.wait_for_timeout(300)
        assert page.evaluate("document.querySelector('#solo') !== null")
        assert page.url == "basket://game/index.html"
    with launch(*args) as page:
        assert page.title() == "Basket of Trouble"
        assert page.inner_text("#solo") == "Play solo"
        assert page.input_value("#name") == "測試員"
        assert page.evaluate("JSON.parse(localStorage.getItem('basket.stars'))[1] === 2")
        for selector in ("#skin2", "#lvA1"):
            assert page.get_attribute(selector, "aria-pressed") == "true"
        assert page.evaluate("!Sfx.on")
    print("Offline solo, input, navigation restrictions and settings across relaunch passed")
