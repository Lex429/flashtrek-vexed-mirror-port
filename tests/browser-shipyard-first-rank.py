"""The initial shipyard view exposes every rank-one ship without any scrolling."""
from browser_fixture_support import use_legacy_dev_fixture
import argparse, functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--baseline',action='store_true');args=parser.parse_args()
OUT=ROOT/'test-results'/'shipyard-first-rank';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[];layouts=[];failures=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}));use_legacy_dev_fixture(browser)
  page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
  page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const frame=nativeSimulationFrame;window.nativeSimulationFrame={...frame,run(){}};}')
  page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
  page.evaluate('''()=>{const s=nativeNpcDev.getState(),yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);Object.assign(s,{system:1,localBody:3,localBodySystem:1,localSystemVersion:2,phase:'flight',landed:false,vx:0,vy:0,speed:0,x:yard.x-earth.x,y:yard.y-earth.y});for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit','manualFlightRegion'])delete s[key];}''')
  for width,height in [(1920,1080),(1440,1000),(1366,768),(1366,600),(1280,720),(1200,700),(1101,700),(1024,768),(960,540),(768,900),(600,800),(390,844),(375,667),(360,640)]:
   page.set_viewport_size({'width':width,'height':height});page.evaluate('window.scrollTo(0,0)')
   page.locator('#fleet-shipyard-button').click()
   page.locator('[data-build-ship="7"] img').evaluate('e=>e.decode()')
   result=page.evaluate('''()=>{
    const root=document.querySelector('#ship-construction'),tree=root.querySelector('[data-build-tree]'),tier=root.querySelector('[data-build-tier="1"]'),r=root.getBoundingClientRect(),t=tree.getBoundingClientRect();
    const clip={left:Math.max(0,r.left,t.left),right:Math.min(innerWidth,r.right,t.right),top:Math.max(0,r.top,t.top),bottom:Math.min(innerHeight,r.bottom,t.bottom)};
    const bounds=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom};};
    const inside=b=>b.left>=clip.left-1&&b.right<=clip.right+1&&b.top>=clip.top-1&&b.bottom<=clip.bottom+1;
    return {clip,rootScroll:root.scrollTop,treeScroll:tree.scrollTop,horizontalOverflow:root.scrollWidth>root.clientWidth+1||tree.scrollWidth>tree.clientWidth+1,
     cards:[...tier.querySelectorAll('[data-build-ship]')].map(e=>({id:Number(e.dataset.buildShip),bounds:bounds(e),fullyVisible:inside(bounds(e))})),roles:[...tier.querySelectorAll('h3')].map(e=>({name:e.textContent,fullyVisible:inside(bounds(e))}))};
   }''')
   result.update(width=width,height=height);layouts.append(result)
   good=result['rootScroll']==result['treeScroll']==0 and not result['horizontalOverflow'] and len(result['cards'])==4 and all(c['fullyVisible'] for c in result['cards']+result['roles'])
   if not good:failures.append(result)
   page.screenshot(path=str(OUT/f'{"before" if args.baseline else "after"}-{width}x{height}.png'))
   if not args.baseline:
    assert not page.locator('.build-upgrade-details').evaluate('e=>e.open')
    page.locator('.build-upgrade-details>summary').click();assert page.locator('[data-next-unlocks]').is_visible()
    page.locator('.build-upgrade-details>summary').click()
    page.locator('[data-build-ship="436"]').click()
    assert page.evaluate('nativeShipConstructionUI.snapshot().selected')==436
    assert page.locator('.build-detail').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
    assert page.locator('[data-build-ship-name]').inner_text()=='Class 9 Shuttle'
    page.locator('[data-build-dialog="design"]').focus();page.keyboard.press('Enter')
    assert page.locator('.build-lineage').is_visible()
   page.evaluate('nativeShipConstructionUI.close()')
  report={'baseline':args.baseline,'passed':not failures and not errors,'viewports':len(layouts),'failures':failures,'layouts':layouts,'errors':errors}
  (OUT/('before.json' if args.baseline else 'after.json')).write_text(json.dumps(report,indent=2),encoding='utf8')
  print(json.dumps({'baseline':args.baseline,'viewports':len(layouts),'failedSizes':[[r['width'],r['height']] for r in failures],'errors':errors}),flush=True)
  if not args.baseline:assert not failures and not errors,report
  browser.close()
finally:
 server.shutdown()
