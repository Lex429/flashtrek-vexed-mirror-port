"""Follow a Star Jelly encounter in the normal flight canvas, including pause and save/restore."""
import functools
import http.server
import os
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


root = Path(__file__).resolve().parents[1]
handler = functools.partial(Quiet, directory=str(root))
with http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL', 'msedge') or None)
    page = browser.new_page(viewport={'width': 1366, 'height': 850}, reduced_motion='no-preference')
    page.add_init_script("""(() => {
        const draw = CanvasRenderingContext2D.prototype.drawImage;
        window.jellyTiles = new Set();
        CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
            if (this.canvas.id === 'space' && image.src?.endsWith('/farpoint-star-jelly.webp')) {
                window.jellyTiles.add(args[0] / 136 + 15 * args[1] / 136);
            }
            return draw.call(this, image, ...args);
        };
    })()""")
    def wait_for(expression):
        deadline = time.monotonic() + 120
        while time.monotonic() < deadline:
            if page.evaluate(expression):
                return
            page.wait_for_timeout(80)
        raise AssertionError(f'Timed out waiting for {expression}')

    page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
    wait_for("window.nativeCombatShots?.isReady() && document.querySelector('#startup').hidden")
    page.evaluate("""() => {
        const init = nativeCivilianTraffic.initialize;
        window.nativeCivilianTraffic = {...nativeCivilianTraffic, initialize(s, ...args) {
            window.testShip = s; return init(s, ...args);
        }};
        window.moveNearEarth = (x, y) => {
            nativeShipMotion.stop(testShip);
            Object.assign(testShip, {localBody:3, x, y, localCruise:null, arrivalApproach:null});
            nativeManualFlight.initializeRegion(testShip);
            nativeShipSystems.invalidate(testShip);
        };
        const faction = VexedMirrorWorld.factionStarts.find(s => s.myplanet === 1);
        if (!startNativeFactionGame(faction.selectionId, {captain:'Farpoint',ship:'ISS Observer',government:'United Earth'})) throw Error('Normal start failed');
        moveNearEarth(80, -25);
    }""")
    wait_for("testShip.farpointJelly?.phase === 'jelly' && jellyTiles.size >= 2")
    page.evaluate("moveNearEarth(270, -70)")
    wait_for("testShip.farpointJelly.phase === 'changing' && [...jellyTiles].some(t => t > 103 && t < 195)")
    page.evaluate("nativePause.open()")
    wait_for("nativePause.active")
    paused = page.evaluate("testShip.farpointJelly.seconds")
    page.wait_for_timeout(180)
    assert page.evaluate("testShip.farpointJelly.seconds") == paused
    page.evaluate("""() => {
        nativePause.close();
        const saved = nativeSaveStorage.write(testShip);
        if (!saved.ok) throw Error(saved.error);
        const restored = nativeSaveStorage.read('normal');
        if (restored.farpointJelly.phase !== 'changing') throw Error('Save lost the transformation');
        resumeNativeGame('normal', restored);
    }""")
    wait_for("testShip.farpointJelly?.phase === 'saucer' && jellyTiles.has(201)")
    page.evaluate("moveNearEarth(1800, -100)")
    wait_for("!testShip.farpointJelly")
    page.evaluate("moveNearEarth(80, -25)")
    wait_for("testShip.farpointJelly?.phase === 'jelly'")
    print('Normal flight displayed the pulsing jelly, the transformation, and the held saucer. Pause, save/restore, and a return visit passed.')
    browser.close()
