"""Fleet selection, mission assignments, saved orders and usable responsive layouts."""
import functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'fleet-assignments';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce')
  page.on('pageerror',lambda error:errors.append(str(error)))
  page.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const frame=nativeSimulationFrame;window.nativeSimulationFrame={...frame,run(){}};}')
  page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
  def observe():
   page.evaluate("""()=>{const ensure=nativeShipEquipment.ensure;window.nativeShipEquipment={...nativeShipEquipment,ensure(s,h=s,d){if(s?.captain&&s===h)window.__fleetState=s;return ensure(s,h,d);}};}""")
  observe()
  page.evaluate("""()=>{
   const s=nativeNpcDev.getState();window.__fleetState=s;
   Object.assign(s,{devMode:false,captain:'Fleet Test',shipName:'ISS Original',shipType:7,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,phase:'flight',landed:false,latinum:10000000,antimatter:0,dilithium:0,deuranium:0,food:0,minerals:{},solFreightHold:{},localContracts:[],vx:0,vy:0,speed:0});
   for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit','manualFlightRegion'])delete s[key];
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   nativeShipEquipment.ensure(s);
   while(nativeShipConstruction.facility(s).level<5){const r=nativeShipConstruction.upgradeFacility(s,{},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
   for(const [i,type]of [7,6,4,1,37,58].entries()){const r=nativeShipConstruction.order(s,{shipType:type,name:['ISS Aster','ISS Meridian','ISS Horizon','ISS Talon','ISS Atlas','ISS Haven'][i]},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
   const duration=s.shipConstruction.orders.at(-1).finishAt-nativeSimulation.seconds(s)+.1;nativeSimulation.advance(s,duration);
   if(nativeShipConstruction.advance(s,duration,()=>nativeSaveStorage.write(s)).commissioned!==6)throw Error('Commission failed');
   window.__fleetIds=nativeShipConstruction.fleet(s).map(h=>h.id);
   const miner=nativeShipConstruction.fleet(s)[2];if(!nativeShipEquipment.grant(s,'mining-laser',{holder:miner,location:'slot',slot:0}).ok)throw Error('Mining tool fit failed');
   const first=nativeShipConstruction.fleet(s)[0],bank=nativeShipEquipment.ensure(s,first);for(let i=0;i<bank.slots.ability.length;i++)if(bank.instances[bank.slots.ability[i]]?.modelId==='mining-laser')nativeShipEquipment.move(s,{holder:first,category:'ability',fromType:'slot',fromIndex:i,toType:'locker',toIndex:bank.locker.length});
  }""")
  page.locator('#inventoryBtn').click();page.locator('.inventory-right-tabs [data-right-page="fleet"]').click()
  assert page.locator('#ship-inventory .inventory-loadout').is_hidden()
  assert page.evaluate('nativeShipConstruction.fleet(__fleetState).length')==6
  assert 1<=page.locator('[data-fleet-select]').count()<=6
  assert page.locator('[data-fleet-destination]').input_value()==''
  assert page.locator('[data-fleet-assign]').is_disabled()
  ids=page.evaluate('__fleetIds')
  def select(index):
   page.locator('[data-fleet-stage="ships"]').click()
   target=page.locator(f'[data-fleet-select="{ids[index]}"]')
   while not target.count():
    previous=page.locator('[data-fleet-roster-page="-1"]')
    if previous.is_disabled():break
    previous.click()
   while not target.count():
    following=page.locator('[data-fleet-roster-page="1"]')
    assert following.is_enabled(),f'Owned ship {ids[index]} missing from roster'
    following.click()
   target.click()
   page.locator('[data-fleet-stage="orders"]').click()
  def mode(key):
   page.locator('[data-fleet-stage="orders"]').click()
   back=page.locator('[data-fleet-order-step="job"]')
   if back.is_visible():back.click()
   page.locator(f'[data-fleet-mission="{key}"]').click()
  def assign(success=True):
   before=page.evaluate('nativeGameSounds.snapshot().played.confirm||0')
   page.locator('[data-fleet-assign]').click()
   if success:
    assert page.locator('#ship-inventory').is_hidden()
    page.wait_for_function('(before)=>(nativeGameSounds.snapshot().played.confirm||0)===before+1',arg=before)
    page.locator('#inventoryBtn').click()
    page.locator('.inventory-right-tabs [data-right-page="fleet"]').click()
   else:
    assert page.locator('#ship-inventory').is_visible()
    assert page.evaluate('nativeGameSounds.snapshot().played.confirm||0')==before
  def clear():
   page.locator('[data-fleet-stage="ships"]').click()
   if page.locator('[data-fleet-clear]').is_enabled():page.locator('[data-fleet-clear]').click()
  def order(index):return page.evaluate('(i)=>nativeShipConstruction.fleet(__fleetState)[i].fleetOrder',index)
  select(0);select(1);page.locator('[data-fleet-destination]').select_option('2');assign()
  assert order(0)['mode']==order(1)['mode']=='protect' and order(0)['system']==2
  assert order(2)['mode']=='park'
  page.wait_for_function('()=>Array.from(document.querySelectorAll("[data-fleet-art]")).every(i=>i.dataset.ready==="true")')
  page.screenshot(path=str(OUT/'fleet-protection-desktop.png'))
  clear();select(2);mode('mine');assert not page.locator('[data-fleet-destination]').count();assert page.locator('[data-fleet-assign]').is_enabled();page.screenshot(path=str(OUT/'autonomous-mining-orders.png'));assign();assert order(2)['mode']=='mine'
  clear();select(3);mode('raid');page.locator('[data-fleet-destination]').select_option('2');assert 'retaliate' in page.locator('.fleet-mission-explain').inner_text();assign();assert order(3)['mode']=='raid'
  clear();select(0);select(4);mode('follow');assert not page.locator('[data-fleet-destination]').count();assign()
  assert order(0)['mode']==order(4)['mode']=='follow' and order(1)['mode']=='protect' and order(2)['mode']=='mine'
  before=page.evaluate('JSON.stringify(nativeShipConstruction.fleet(__fleetState).map(s=>s.fleetOrder))')
  page.evaluate('()=>{window.__fleetStorage=nativeSaveStorage;window.nativeSaveStorage={...__fleetStorage,write:()=>({ok:false,error:"Fleet save test failed"})};}')
  select(0);mode('hold');assign(success=False);assert 'Fleet save test failed' in page.locator('.fleet-command-note').inner_text()
  assert page.evaluate('JSON.stringify(nativeShipConstruction.fleet(__fleetState).map(s=>s.fleetOrder))')==before
  page.evaluate('window.nativeSaveStorage=__fleetStorage')
  clear();page.locator('[data-fleet-search]').click();page.keyboard.type('Horizon',delay=20);assert page.locator('[data-fleet-search]').input_value()=='Horizon';page.locator('[data-fleet-select-all]').click();mode('hold');assign();assert order(2)['mode']=='hold'
  clear();page.locator('[data-fleet-search]').fill('');select(2);mode('mine');assert not page.locator('[data-fleet-destination]').count();assign()
  clear();select(0);mode('mine');assert page.locator('[data-fleet-assign]').is_disabled();assert 'mining laser' in page.locator('.fleet-order-preview').inner_text()
  clear();select(1);mode('protect');page.locator('[data-fleet-destination]').select_option('2')
  layouts=[]
  for width,height in [(1440,1000),(1050,740),(768,900),(640,800),(390,844),(360,640)]:
   page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(150)
   orders_tab=page.locator('[data-fleet-stage="orders"]')
   if orders_tab.is_visible():orders_tab.click()
   button=page.locator('[data-fleet-assign]');button.scroll_into_view_if_needed();box=button.bounding_box()
   assert box and box['x']>=0 and box['x']+box['width']<=width and box['y']>=0 and box['y']+box['height']<=height,(width,height,box)
   assert page.locator('.fleet-workspace').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
   assert page.locator('.inventory-right-tabs').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
   page.screenshot(path=str(OUT/f'fleet-{width}x{height}.png'));layouts.append([width,height])
  page.set_viewport_size({'width':1440,'height':1000});page.locator('.inventory-close').click();page.reload()
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const frame=nativeSimulationFrame;window.nativeSimulationFrame={...frame,run(){}};}');observe();page.evaluate('resumeNativeGame("normal")')
  page.wait_for_function('()=>window.__fleetState?.shipName==="ISS Original"',timeout=120000);page.evaluate('nativeShipInventory.open({page:"fleet"})')
  assert order(1)['mode']=='protect' and order(2)['mode']=='mine' and order(3)['mode']=='raid' and order(4)['mode']=='follow'
  select(1);page.locator('[data-fleet-stage="ships"]').click();page.locator('[data-fleet-take]').click();assert page.evaluate('__fleetState.shipName')=='ISS Meridian'
  assert not errors,errors
  report={'passed':True,'ships':6,'assignments':['protect','mine','raid','follow','hold'],'autonomousMining':True,'assignmentClosesMenu':True,'assignmentConfirmationSound':True,'bulkSelection':True,'savedOrders':True,'saveRollback':True,'commandTransfer':True,'layouts':layouts,'errors':errors}
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report),flush=True);browser.close()
finally:
 server.shutdown()
