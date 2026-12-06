"""Original hull artwork, reveal stages and every rank in compact and desktop layouts."""
import functools
import http.server
import json
import hashlib
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results/shipyard-unlocks'
OUT.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
errors, cases, palettes, emblem_hashes = [], [], {}, {}
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>window.nativeShipyardUnlocks&&window.nativeShipDefinitions')
        for width, height in [(1440, 1000), (1366, 768), (960, 540), (390, 844), (375, 667), (360, 640)]:
            page.set_viewport_size({'width': width, 'height': height})
            for level in range(1, 7):
                initial = page.evaluate('''async level=>{
                 window.__reveal?.close();const owner=nativeShipConstruction,root=document.querySelector('#ship-construction');root.hidden=false;
                 root.innerHTML='<section class="build-rank-cinematic"><canvas data-rank-canvas></canvas><div data-rank-content></div></section>';
                 const catalog=await fetch('../flashtrek-broken-mirror/showcase-assets/catalog.json').then(r=>r.json());
                 await nativeShipyardRanks.prepare();
                 const ships=owner.branches.flatMap(b=>owner.catalog({}).filter(h=>owner.requiredLevel(h)===level&&owner.blueprint(h).branch===b.id).map(h=>({id:h.id,name:h.name,price:h.price,role:owner.blueprint(h).role,branch:b.name,color:b.color,artwork:'../flashtrek-broken-mirror/showcase-assets/'+(h.artwork.frames[0]||catalog.ships.find(s=>s.id===h.id).frames[0])})));
                 window.__unlockShips=ships;window.__reveal=nativeShipyardUnlocks.start({root:root.firstElementChild,from:level-1,rank:owner.facilities[level-1],ships});return __reveal.snapshot();
                }''', level)
                assert all(s == 'locked' for s in initial['states'])
                assert initial['rank']==level
                assert page.locator('[data-rank-logo]').count()==2
                assert page.locator('[data-rank-logo]').first.get_attribute('href').endswith('/startup/menu-skull.png')
                assert page.locator('[data-rank-wordmark]').count()==4
                palettes[level]=page.locator('.build-rank-cinematic').evaluate('e=>getComputedStyle(e).getPropertyValue("--rank-accent").trim()')
                if width in [1440,375]:
                    page.evaluate('__reveal.advance(.9)')
                    page.screenshot(path=str(OUT / f'prestige-{level}-{width}.png'))
                    if width==1440:emblem_hashes[level]=hashlib.sha256(page.locator('.prestige-emblem').screenshot()).hexdigest()
                    page.evaluate('__reveal.advance(1.22)')
                else:
                    page.evaluate('__reveal.advance(2.12)')
                assert page.locator('[data-unlock-ship][data-state="scanning"]').count() == 1
                hero = page.locator('[data-unlock-hero-art]').get_attribute('src')
                page.evaluate('__reveal.advance(.32)')
                assert page.locator('[data-unlock-ship][data-state="unlocked"]').count() == 1
                assert page.locator('[data-unlock-hero-art]').get_attribute('src') == hero
                assert page.evaluate('''()=>document.querySelector('.build-rank-cinematic').getAnimations({subtree:true}).every(a=>Math.abs(a.currentTime-__reveal.snapshot().elapsed*1000)<.1)''')
                page.evaluate('__reveal.advance(20)')
                page.wait_for_timeout(80)
                assert page.evaluate('__reveal.snapshot().complete')
                assert page.locator('[data-unlock-hero-art]').get_attribute('src') == hero
                assert page.locator('[data-unlock-ship][data-state="unlocked"]').count() == len(initial['ids'])
                for image in page.locator('[data-unlock-ship] img').all():
                    image.evaluate('e=>e.decode()')
                    assert image.evaluate('e=>e.naturalWidth>0')
                    assert image.evaluate('''e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;}'''), 'Hull artwork extends outside its reveal card'
                layout = page.locator('[data-rank-content]').evaluate('''e=>{
                 const r=e.getBoundingClientRect(),button=e.querySelector('button').getBoundingClientRect();return {width:e.clientWidth,height:e.clientHeight,scrollWidth:e.scrollWidth,scrollHeight:e.scrollHeight,buttonBottom:button.bottom,bottom:r.bottom};
                }''')
                if layout['scrollHeight'] > layout['height'] + 1 or layout['scrollWidth'] > layout['width'] + 1:
                    page.screenshot(path=str(OUT / 'overflow.png'))
                    raise AssertionError((width, height, level, layout))
                assert layout['buttonBottom'] <= layout['bottom'] + 1
                page.screenshot(path=str(OUT / f'rank-{level}-{width}x{height}.png'))
                cases.append([width, height, level, len(initial['ids'])])
        page.emulate_media(reduced_motion='reduce')
        page.evaluate('''()=>{__reveal.close();window.__reveal=nativeShipyardUnlocks.start({root:document.querySelector('.build-rank-cinematic'),from:5,rank:nativeShipConstruction.facilities[5],ships:__unlockShips,reducedMotion:true});}''')
        assert page.evaluate('__reveal.snapshot().complete')
        assert page.locator('[data-unlock-ship][data-state="unlocked"]').count() == 2
        assert page.locator('[data-unlock-ship]').first.evaluate('e=>getComputedStyle(e).animationName==="none"')
        # Cold artwork cannot consume the reveal; cancelling preparation cannot restart it.
        page.evaluate('''()=>{__reveal.close();window.__reveal=nativeShipyardUnlocks.start({root:document.querySelector('.build-rank-cinematic'),from:5,rank:nativeShipConstruction.facilities[5],ships:__unlockShips,prepare:new Promise(resolve=>window.__resolveReveal=resolve)});__reveal.advance(20);}''')
        assert page.evaluate('__reveal.snapshot().preparing&&__reveal.snapshot().elapsed===0')
        page.evaluate('__resolveReveal()')
        page.wait_for_function('()=>!__reveal.snapshot().preparing')
        page.evaluate('__reveal.advance(2.44)')
        assert page.evaluate('__reveal.snapshot().unlocked') == 1
        page.evaluate('''()=>{__reveal.close();window.__reveal=nativeShipyardUnlocks.start({root:document.querySelector('.build-rank-cinematic'),from:5,rank:nativeShipConstruction.facilities[5],ships:__unlockShips,prepare:new Promise(resolve=>window.__resolveReveal=resolve)});__reveal.close();__resolveReveal();}''')
        page.wait_for_timeout(100)
        page.evaluate('__reveal.advance(20)')
        assert page.evaluate('__reveal.snapshot().elapsed') == 0
        page.evaluate('''()=>{window.__reveal=nativeShipyardUnlocks.start({root:document.querySelector('.build-rank-cinematic'),from:5,rank:nativeShipConstruction.facilities[5],ships:[]});__reveal.advance(5);}''')
        assert page.evaluate('__reveal.snapshot().complete&&__reveal.snapshot().unlocked===0')
        assert page.locator('.unlock-retained').is_visible()
        assert len(set(palettes.values()))==6,palettes
        assert len(set(emblem_hashes.values()))==6,emblem_hashes
        assert not errors, errors
        report = {'passed': True, 'rankLayouts': cases, 'rankPalettes':palettes,'distinctEmblemPixels':True,'originalSkullAndWordmarks':True,'singleAnimationClock': True, 'featuredShipStaysFixed': True, 'reducedMotionImmediate': True, 'coldArtworkWaits': True, 'cancelledPreparationStaysClosed': True, 'retainedBlueprints': True, 'errors': errors}
        (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(json.dumps(report), flush=True)
        browser.close()
finally:
    server.shutdown()
