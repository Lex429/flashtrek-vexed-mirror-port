"""Fixed Earth ship ordering, separate information/queue windows and paid orders."""
import functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'shipyard-order-panel';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();errors=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.set_default_timeout(30000)
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('''()=>{
   const ensure=nativeShipEquipment.ensure;window.nativeShipEquipment={...nativeShipEquipment,ensure(s,h=s,d){if(s?.captain&&s===h)window.__panelState=s;return ensure(s,h,d);}};
   window.nativeSimulationFrame={...nativeSimulationFrame,run(){}};startNativeDevGame();
  }''')
  page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
  page.evaluate('''()=>{
   const s=nativeNpcDev.getState();window.__panelState=s;
   Object.assign(s,{devMode:false,captain:'Order Panel Test',shipName:'ISS Original',shipType:7,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,phase:'flight',landed:false,latinum:2000000,vx:0,vy:0,speed:0});
   for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit','manualFlightRegion','shipConstruction'])delete s[key];
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   nativeShipEquipment.ensure(s);for(let level=2;level<=6;level++){const r=nativeShipConstruction.upgradeFacility(s,{level},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
  }''')
  page.locator('#fleet-shipyard-button').click()
  assert page.locator('.build-hero,.build-visual,[data-ship-preview]').count()==0
  def select(ship):
   back=page.locator('[data-build-back]')
   if back.is_visible():back.click()
   node=page.locator(f'[data-build-ship="{ship}"]');node.scroll_into_view_if_needed();node.click()
   page.locator('.build-selected-art img').evaluate('e=>e.decode()')
  def fits():
   return page.locator('.build-detail').evaluate('''panel=>{
    const b=panel.getBoundingClientRect(),failures=[];
    for(const node of panel.querySelectorAll('.build-selected-heading,.build-requirement,.build-specs,label,[data-build-order],[data-build-notice],.build-queue-summary')){
     const r=node.getBoundingClientRect();if(!node.getClientRects().length||r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1||node.scrollWidth>node.clientWidth+1)failures.push(node.className||node.textContent);
    }
    return {failures,scroll:panel.scrollHeight-panel.clientHeight,orderScroll:panel.querySelector('.build-order').scrollHeight-panel.querySelector('.build-order').clientHeight,top:b.top,bottom:b.bottom};
   }''')
  select(7);assert not fits()['failures'] and fits()['scroll']<=1 and fits()['orderScroll']<=1,fits()
  page.locator('[data-build-dialog="design"]').click()
  assert page.locator('.build-extra-design').is_visible() and page.locator('.build-tech-workspace').evaluate('e=>e.inert')
  page.keyboard.press('Escape');assert page.locator('.build-extra-modal').is_hidden() and page.evaluate('nativeShipConstructionUI.active')
  page.locator('[data-build-dialog="queue"]').click();assert 'No ships ordered' in page.locator('[data-build-queue]').inner_text()
  page.locator('[data-build-extra-close]').click()
  money=page.evaluate('__panelState.latinum');price=page.evaluate('nativeShipConstruction.quote(__panelState,7).price')
  page.locator('[data-build-name]').fill('');page.locator('[data-build-name]').press_sequentially('ISS First Construction',delay=10)
  assert page.evaluate('nativeShipConstructionUI.active&&!nativeShipInventory.active&&!nativePause.active')
  page.locator('[data-build-order]').click()
  assert page.evaluate('__panelState.latinum')==money-price
  first=page.evaluate('JSON.parse(JSON.stringify(__panelState.shipConstruction.orders[0]))')
  page.locator('[data-build-name]').fill('Long vessel name '+('X'*43))
  for _ in range(19):page.locator('[data-build-order]').click()
  assert page.evaluate('__panelState.shipConstruction.orders.length')==20
  assert page.locator('[data-build-queued-count]').inner_text()=='19 queued'
  assert page.locator('[data-build-queue-count]').inner_text()=='20'
  assert not fits()['failures'] and fits()['scroll']<=1 and fits()['orderScroll']<=1,fits()
  page.evaluate('''()=>{
   const clock=nativeSimulation;window.nativeSimulation={...clock,blocked:()=>false};
   nativeSimulation.advance(__panelState,__panelState.shipConstruction.orders[0].duration*.5);
   nativeShipConstruction.advance(__panelState,0,()=>nativeSaveStorage.write(__panelState));window.nativeSimulation=clock;nativeShipConstructionUI.update(true);
  }''')
  assert abs(page.locator('[data-build-summary-progress]').evaluate('e=>e.value')-.5)<.01
  assert 's remaining' in page.locator('[data-build-summary-time]').inner_text()
  page.locator('[data-build-dialog="queue"]').click()
  assert page.locator('[data-build-order-id]').count()==20
  cancel=page.locator('[data-build-status="queued"] [data-build-cancel]').last
  cancel.scroll_into_view_if_needed();before=page.evaluate('__panelState.latinum');cancel.click()
  assert page.evaluate('__panelState.latinum')==before+price
  assert page.locator('[data-build-order-id]').count()==19
  page.locator('[data-build-extra-close]').click();assert page.locator('[data-build-queued-count]').inner_text()=='18 queued'
  before=page.evaluate('JSON.stringify({money:__panelState.latinum,orders:__panelState.shipConstruction.orders})')
  page.evaluate('()=>{window.__panelStorage=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Order save rejected"})};}')
  page.locator('[data-build-order]').click()
  assert 'Order save rejected' in page.locator('[data-build-notice]').inner_text()
  assert page.evaluate('JSON.stringify({money:__panelState.latinum,orders:__panelState.shipConstruction.orders})')==before
  page.evaluate('window.nativeSaveStorage=__panelStorage')
  layouts=[]
  for width,height in [(1920,1080),(1440,1000),(1366,768),(1366,600),(1280,720),(1200,700),(1101,700),(1024,768),(960,540),(768,900),(600,800),(390,844),(375,667),(360,640),(320,568)]:
   page.set_viewport_size({'width':width,'height':height})
   for ship in [7,57,440,433]:
    select(ship);geometry=fits()
    if geometry['failures'] or geometry['scroll']>1 or geometry['orderScroll']>1:page.screenshot(path=str(OUT/'clipping-failure.png'))
    assert not geometry['failures'] and geometry['scroll']<=1 and geometry['orderScroll']<=1,(width,height,ship,geometry)
    assert geometry['top']>=0 and geometry['bottom']<=height,(width,height,geometry)
   panel=page.locator('.build-detail');before=panel.bounding_box();panel.hover();page.mouse.wheel(0,1200);page.wait_for_timeout(80)
   assert panel.bounding_box()==before and panel.evaluate('e=>e.scrollTop')==0
   page.screenshot(path=str(OUT/f'fixed-order-{width}x{height}.png'))
   page.locator('[data-build-dialog="design"]').click();assert page.locator('.build-extra-design').is_visible();page.keyboard.press('Escape')
   page.locator('[data-build-dialog="queue"]').click();assert page.locator('[data-build-order-id]').count()==19
   assert page.locator('[data-build-extra-close]').is_visible();page.locator('[data-build-extra-close]').click()
   back=page.locator('[data-build-back]')
   if back.is_visible():back.click();assert page.locator('.build-catalog').is_visible() and panel.is_hidden()
   layouts.append([width,height])
  page.evaluate('()=>{if(!nativeSaveStorage.write(__panelState).ok)throw Error("Save failed");resumeNativeGame("normal");}')
  page.wait_for_function('()=>window.__panelState?.captain==="Order Panel Test"',timeout=120000)
  page.locator('#fleet-shipyard-button').click();select(7)
  assert page.locator('[data-build-queued-count]').inner_text()=='18 queued'
  assert page.evaluate('__panelState.shipConstruction.orders[0].finishAt')==first['finishAt']
  page.locator('[data-build-close]').click();page.keyboard.press('Escape');assert page.evaluate('nativePause.active')
  page.keyboard.press('Escape');assert not page.evaluate('nativePause.active')
  assert not errors,errors
  report={'passed':True,'fixedPanel':True,'separateDesignAndQueue':True,'maximumQueue':20,'queuedCancelRefund':True,'saveRollback':True,'midwayProgress':True,'continued':True,'layouts':layouts,'errors':errors}
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report),flush=True)
  browser.close()
finally:server.shutdown()
