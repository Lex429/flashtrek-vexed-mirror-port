"""Unknown ore, actual player discovery, durable reload and legacy knowledge."""
import functools
import http.server
import json
import os
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'asteroid-identification'
OUT.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


server = None
if len(sys.argv) > 1:
    base = sys.argv[1].rstrip('/')
else:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
errors = []
try:
    with sync_playwright() as p:
        channel = os.environ.get('BROWSER_CHANNEL', 'msedge')
        browser = p.chromium.launch(headless=True, **({'channel': channel} if channel else {}))
        page = browser.new_page(viewport={'width': 1280, 'height': 850})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(path=str(ROOT / "tests" / "ore-discovery-ack.js"))
        page.add_init_script('''(()=>{
          window.__asteroidLabels=[];
          const paint=CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText=function(text,...args){
            if(this.canvas.id==='space'&&String(text).endsWith(' asteroid')){
              __asteroidLabels.push(String(text));if(__asteroidLabels.length>100)__asteroidLabels.shift();
            }
            return paint.call(this,text,...args);
          };
        })();''')
        page.goto(base + '/html-games/broken-mirror-port/index.html?devFleet=off')
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=90000)
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>nativeNpcDev.getState()&&nativeSolAsteroids.placements.length')
        page.evaluate('''()=>{
          window.__identityState=nativeNpcDev.getState();
          Object.assign(__identityState,{devMode:false,latinum:500,deuranium:120,antimatter:80,dilithium:25});
        }''')
        assert page.evaluate('__identityState.asteroidKnowledge.knownTypes.length') == 0
        page.evaluate('''()=>{
          window.__identityPoint=rock=>{
            const s=__identityState;
            Object.assign(s,{system:1,x:rock.x-120,y:rock.y,angle:0,speed:0,landed:false,localCruise:null,arrivalApproach:null});
            nativeShipMotion.stop(s);nativeAsteroidCombat.deselect();nativeSolEconomy.clearTarget();nativeCivilianTraffic.clearTarget();
            nativeShipSystems.invalidate(s);window.__identityRock=rock;window.__asteroidLabels=[];
            const view=nativeView.measure(document.querySelector('#space'));
            return {id:rock.slotId,x:view.w/2+120,y:view.h/2,w:view.w,h:view.h};
          };
        }''')

        def click_rock(point, expected):
            page.wait_for_timeout(250)
            page.evaluate('window.__asteroidLabels=[]')
            bounds = page.locator('#space').bounding_box()
            page.mouse.click(bounds['x'] + point['x']/point['w']*bounds['width'], bounds['y'] + point['y']/point['h']*bounds['height'])
            page.wait_for_function('(id)=>nativeAsteroidCombat.target?.slotId===id', arg=point['id'])
            page.wait_for_function('(label)=>__asteroidLabels.includes(label)', arg=expected)

        def resume_normal():
            page.evaluate('''()=>{
              const owner=nativeShipRepairs,initialize=owner.initialize;
              window.nativeShipRepairs={...owner,initialize(s){window.__identityState=s;return initialize(s);}};
              try{resumeNativeGame('normal');}finally{window.nativeShipRepairs=owner;}
            }''')

        assert page.locator('#oreScannerBtn, #ore-scanner, .map-ore-detail').count() == 0
        assert page.evaluate('()=>!!window.nativeAsteroidSurvey&&!!window.nativeMapAsteroids')
        assert page.evaluate('()=>![...document.scripts].some(s=>s.src.includes("ore-scanner"))')
        labels = {}
        for ore in ['trellium', 'tritanium', 'dilithium', 'gallicite', 'benamite', 'deuranium']:
            point = page.evaluate('''ore=>{
              const s=__identityState,rock=nativeSolAsteroids.forSystem(1).find(r=>r.oreType===ore&&!r.guaranteedOre&&!r.demo&&!s.minedAsteroids?.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
              return __identityPoint(rock);
            }''', ore)
            click_rock(point, 'Unknown asteroid')
            assert 'Unknown asteroid' in page.locator('#asteroid-mine-action').get_attribute('aria-label')
            assert page.evaluate('__asteroidLabels.every(label=>label==="Unknown asteroid")')
            labels[ore] = 'Unknown asteroid'
            if ore == 'dilithium':
                page.screenshot(path=str(OUT / 'unknown-highlight.png'))
        # Preview and Shift locking cannot reveal ore before it has been mined.
        page.evaluate('''()=>{
          nativeTargetingActions.clear();window.__asteroidLabels=[];
        }''')
        page.wait_for_function('()=>nativeTargetingActions.snapshot().preview?.key==="asteroid:"+__identityRock.slotId')
        page.wait_for_function('()=>__asteroidLabels.includes("Unknown asteroid")')
        assert page.evaluate('nativeAsteroidCombat.target===null')
        page.screenshot(path=str(OUT / 'preview-highlight.png'))
        page.keyboard.press('Shift')
        page.wait_for_function('()=>nativeAsteroidCombat.target?.slotId===__identityRock.slotId')
        page.wait_for_function('()=>__asteroidLabels.includes("Unknown asteroid")')
        assert 'Unknown asteroid' in page.locator('#connection').inner_text()
        page.screenshot(path=str(OUT / 'shift-highlight.png'))
        # Perform a real normal-mode cut and reload while it is still unfinished.
        point = page.evaluate('''()=>{
          const s=__identityState,rock=nativeSolAsteroids.forSystem(1).find(r=>r.oreType==='dilithium'&&!r.guaranteedOre&&!r.demo&&!s.minedAsteroids?.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
          nativeShipEquipment.grant(s,'mining-laser-focused',{location:'slot',slot:0});
          return __identityPoint(rock);
        }''')
        click_rock(point, 'Unknown asteroid')
        page.locator('#asteroid-mine-action').click()
        page.wait_for_function('()=>__identityState.miningOperation&&nativeSimulation.now(__identityState)-__identityState.miningOperation.born>=1000')
        assert page.evaluate('__identityState.asteroidKnowledge.knownTypes.length') == 0
        assert page.evaluate('nativeSaveStorage.write(__identityState).ok')
        resume_normal()
        assert page.evaluate('__identityState.asteroidKnowledge.knownTypes.length') == 0
        page.wait_for_function('(id)=>__identityState.minedAsteroids?.includes(id)&&__identityState.asteroidKnowledge.knownTypes.includes("dilithium")', arg=point['id'], timeout=60000)
        assert page.evaluate('nativeSaveStorage.read("normal").asteroidKnowledge.knownTypes.includes("dilithium")')
        assert 'Discovered Dilithium' in page.locator('#connection').inner_text()
        point = page.evaluate('''()=>{
          const s=__identityState,rock=nativeSolAsteroids.forSystem(1).find(r=>r.oreType==='dilithium'&&!r.guaranteedOre&&!r.demo&&!s.minedAsteroids?.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
          return __identityPoint(rock);
        }''')
        click_rock(point, 'Dilithium asteroid')
        page.screenshot(path=str(OUT / 'dilithium-highlight.png'))
        assert page.evaluate('nativeAsteroidCombat.targetLabel(nativeSolAsteroids.forSystem(1).find(r=>r.oreType==="trellium"),__identityState)') == 'Unknown asteroid'
        # The actual page reload reads the discovery from the normal save slot.
        page.reload()
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=90000)
        resume_normal()
        assert page.evaluate('__identityState.asteroidKnowledge.knownTypes') == ['dilithium']
        assert page.evaluate('nativeAsteroidCombat.targetLabel(nativeSolAsteroids.forSystem(43).find(r=>r.oreType==="dilithium"),__identityState)') == 'Dilithium asteroid'
        page.locator('#mapBtn').click()
        assert page.locator('[data-ore-deposit], .map-ore-detail').count() == 0
        page.locator('#galaxy-map [data-action="close"]').click()
        # Legacy migration must not be masked by the fresh-game defaults.
        migration = page.evaluate('''()=>{
          const saved=JSON.parse(JSON.stringify(__identityState)),rock=nativeSolAsteroids.find(0);
          delete saved.asteroidKnowledge;saved.minedAsteroids=[0];delete saved.miningOperation;
          if(!nativeSaveStorage.write(saved).ok)throw Error('Legacy fixture save failed');
          return rock.oreType;
        }''')
        resume_normal()
        page.wait_for_function('(ore)=>__identityState.asteroidKnowledge.knownTypes.includes(ore)', arg=migration)
        assert page.evaluate('__identityState.asteroidKnowledge.knownTypes') == [migration]
        assert page.evaluate('startNativeFactionGame(1,{captain:"Knowledge trial",ship:"Fresh start",government:"United Earth"})')
        assert page.evaluate('nativeSaveStorage.read("normal").asteroidKnowledge.knownTypes') == []
        assert not errors, errors
        (OUT / 'report.json').write_text(json.dumps({'initialLabels': labels, 'mouseSelection': True, 'previewAndShiftUnknown': True, 'realPlayerDiscovery': 'dilithium', 'midCutReloadUnknown': True, 'discoverySavedAtCompletion': True, 'pageReloadRemembers': True, 'legacyImport': migration, 'newGameStartsUnknown': True, 'scannerRemoved': True, 'errors': errors}, indent=2))
        browser.close()
        print('Unknown highlights, real mining discovery, mid-cut reload, immediate durable completion, page reload, legacy import and fresh-game knowledge passed; no browser errors.')
finally:
    if server:
        server.shutdown()
