"""Measure real RAF delivery and reveal work using the same saved fleet and viewport."""
import argparse
import functools
import http.server
import json
import os
from pathlib import Path
import statistics
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results/shipyard-pacing'
OUT.mkdir(parents=True, exist_ok=True)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--label', default='after')
args = parser.parse_args()


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
errors = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
        page = browser.new_page(viewport={'width': 1366, 'height': 768}, device_scale_factor=1)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.add_init_script(path=str(ROOT / 'tests/player-art-ready.js'))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=120000)
        fixture = OUT / 'fleet-fixture.json'
        if not fixture.exists():
            page.evaluate('startNativeDevGame()')
            page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total', timeout=120000)
            page.locator('#fleet-shipyard-button').click()
            state = page.evaluate('''()=>{
             const s=nativeNpcDev.getState();Object.assign(s,{devMode:false,captain:'Unlock pacing',latinum:2000000,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,phase:'flight',landed:false,vx:0,vy:0,speed:0});
             for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit','manualFlightRegion','shipConstruction'])delete s[key];
             const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
             nativeShipConstruction.initialize(s);nativeShipConstruction.upgradeFacility(s,{level:2},()=>({ok:true}));return JSON.stringify(s);
            }''')
            fixture.write_text(state, encoding='utf-8')
        page.evaluate('state=>{nativeShipConstructionUI.close();nativeSaveStorage.write(state);resumeNativeGame("normal");}', json.loads(fixture.read_text(encoding='utf-8')))
        page.wait_for_function('()=>{nativeShipEffects.request(7,"player",{stage:0,prefetch:true});return nativeShipEffects.stageReady(7,0)&&document.body.classList.contains("playing");}', timeout=120000)
        page.locator('#fleet-shipyard-button').click()
        page.wait_for_function('()=>Array.from(document.querySelectorAll("[data-build-art]")).every(e=>e.getAttribute("src"))')
        page.evaluate('''async()=>{
         await Promise.all(Array.from(document.querySelectorAll('[data-build-art]'),e=>{e.loading='eager';return e.decode().catch(()=>{});}));
         window.__pace={raf:[],advance:[],longTasks:[],recording:false};
         const owner=nativeShipyardUnlocks;
         window.nativeShipyardUnlocks={...owner,start(options){
          const sequence=owner.start(options);return {...sequence,advance(...args){const at=performance.now(),value=sequence.advance(...args);if(__pace.recording)__pace.advance.push({at,ms:performance.now()-at,elapsed:value});return value;}};
         }};
         new PerformanceObserver(list=>{if(__pace.recording)__pace.longTasks.push(...list.getEntries().map(e=>({at:e.startTime,ms:e.duration})));}).observe({type:'longtask'});
         const tick=t=>{if(__pace.recording)__pace.raf.push(t);requestAnimationFrame(tick);};requestAnimationFrame(tick);
        }''')
        page.wait_for_timeout(800)
        page.evaluate('__pace.recording=true')
        page.locator('[data-build-upgrade]').click()
        page.wait_for_function('()=>nativeShipConstructionUI.snapshot().rankSequence?.complete', timeout=30000)
        raw = page.evaluate('''()=>{__pace.recording=false;return {...__pace,sequence:nativeShipConstructionUI.snapshot().rankSequence,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}};}''')
        intervals = [b-a for a, b in zip(raw['raf'], raw['raf'][1:])]
        advance_intervals = [b['at']-a['at'] for a, b in zip(raw['advance'], raw['advance'][1:])]

        def summary(values):
            ordered = sorted(values)
            return {'samples': len(values), 'medianMs': statistics.median(values), 'p95Ms': ordered[int((len(ordered)-1)*.95)], 'maxMs': max(values)}

        report = {'label': args.label, 'raf': summary(intervals), 'revealUpdates': summary(advance_intervals),
                  'revealWork': summary([r['ms'] for r in raw['advance']]), 'framesOver34ms': sum(v > 34 for v in intervals),
                  'longTasks': raw['longTasks'], 'duration': raw['sequence']['duration'], 'viewport': raw['viewport'],
                  'fleetFixture': str(fixture), 'errors': errors}
        (OUT / f'{args.label}-raw.json').write_text(json.dumps(raw), encoding='utf-8')
        (OUT / f'{args.label}.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        assert not errors, errors
        print(json.dumps(report), flush=True)
        browser.close()
finally:
    server.shutdown()
