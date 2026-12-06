"""Facility-owned unlocks, paid transactions, saved progression and the real ship tree."""
import functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'shipyard-progression';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1440,'height':1000})
  page.set_default_timeout(30000)
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  def observe():
   page.evaluate('''()=>{
    const ensure=nativeShipEquipment.ensure;window.nativeShipEquipment={...nativeShipEquipment,ensure(s,h=s,d){if(s?.captain&&s===h)window.__yardState=s;return ensure(s,h,d);}};
    const frame=nativeSimulationFrame;window.nativeSimulationFrame={...frame,run(){}};
   }''')
  observe();page.evaluate('startNativeDevGame()')
  page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===1200',timeout=120000)
  initial=page.evaluate('''()=>{
   const s=nativeNpcDev.getState();window.__yardState=s;
   Object.assign(s,{devMode:false,captain:'Facility Test',shipName:'ISS Original',shipType:7,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,phase:'flight',landed:false,latinum:2000000,vx:0,vy:0,speed:0});
   for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit','manualFlightRegion','shipConstruction'])delete s[key];
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   nativeShipEquipment.ensure(s);nativeSaveStorage.write(s);
   return {money:s.latinum,ships:nativeShipConstruction.catalog(s).length};
  }''')
  page.locator('#fleet-shipyard-button').click()
  assert page.locator('[data-build-ship]').count()==initial['ships']
  assert page.evaluate('''()=>{const allowed=new Set(nativeFederationShips.ids),actual=nativeShipConstruction.catalog(__yardState);return actual.every(h=>allowed.has(h.id))&&[16,17,18,26].every(id=>!document.querySelector(`[data-build-ship="${id}"]`));}''')
  assert page.locator('[data-build-tier]').count()==6
  assert page.locator('[data-build-class]').count()==0
  assert 'Level 1' in page.locator('[data-facility-current]').inner_text()
  def canvas_hash(selector):
   return page.locator(selector).evaluate('c=>{const d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let sum=0;for(let i=0;i<d.length;i+=16)sum=(sum+d[i]+d[i+1]*3+d[i+2]*7)>>>0;return sum;}')
  assert page.locator('[data-build-branch="cargo"] [data-build-ship="7"]').count()==1
  assert page.locator('[data-build-branch="combat"] [data-build-ship="6"]').count()==1
  assert page.locator('[data-build-branch="support"] [data-build-ship="58"]').count()==1
  page.locator('[data-branch-filter="cargo"]').click()
  assert page.locator('[data-build-ship]:visible').count()==11
  page.locator('[data-branch-filter="all"]').click()
  assert page.locator('.build-hero,.build-visual,[data-ship-preview]').count()==0
  page.screenshot(path=str(OUT/'fixed-order-panel.png'))
  assert '\u00b7' in page.locator('[data-facility-current]').inner_text()
  def check_selected_layout():
   image=page.locator('.build-selected-art img');image.evaluate('e=>e.decode()')
   geometry=image.evaluate('''e=>{
    const bounds=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    return {ship:e.dataset.buildArt,image:bounds(e),art:bounds(e.parentElement),copy:bounds(e.closest('.build-selected-heading').querySelector('div')),heading:bounds(e.closest('.build-selected-heading')),requirement:bounds(document.querySelector('[data-build-requirement]'))};
   }''')
   icon,art,copy,heading,requirement=[geometry[k] for k in ['image','art','copy','heading','requirement']]
   good=(icon['x']>=art['x']-1 and icon['y']>=art['y']-1 and icon['right']<=art['right']+1 and icon['bottom']<=art['bottom']+1 and icon['right']<copy['x'] and icon['bottom']<requirement['y'] and heading['bottom']<=requirement['y'])
   if not good:page.screenshot(path=str(OUT/'selection-overlap-failure.png'))
   assert good,geometry
  # Inspect every selectable hull, including long tugs and named capital ships.
  selection_checks=[]
  for ship in page.evaluate('nativeShipConstruction.catalog(__yardState).map(h=>h.id)'):
   page.locator(f'[data-build-ship="{ship}"]').click();check_selected_layout();selection_checks.append(ship)
   assert page.locator('[data-build-ship-name]').inner_text()==page.evaluate('(id)=>nativeShipDefinitions.get(id).name',ship)
   if ship in [7,57]:page.screenshot(path=str(OUT/f'selected-hull-{ship}.png'))
  # Higher hulls can be inspected, but both UI and authoritative purchase reject them.
  page.locator('[data-build-search]').fill('Galaxy')
  assert page.locator('[data-build-ship="35"]').is_visible()
  page.locator('[data-build-ship="35"]').focus();page.keyboard.press('Enter')
  assert page.locator('.build-visual,[data-build-mode]').count()==0
  assert page.locator('[data-build-order]').is_disabled()
  assert 'level 5' in page.locator('[data-build-requirement]').inner_text()
  assert page.locator('.build-selected-art img').evaluate('e=>e.complete&&e.naturalWidth>0')
  assert page.evaluate('''()=>{const s=__yardState,before=JSON.stringify(s);const r=nativeShipConstruction.order(s,{shipType:35},()=>nativeSaveStorage.write(s));return !r.ok&&JSON.stringify(s)===before;}''')
  page.screenshot(path=str(OUT/'locked-galaxy.png'))
  # Save failures roll back the real UI transaction without spending or unlocking.
  page.evaluate('()=>{window.__yardStorage=nativeSaveStorage;window.nativeSaveStorage={...__yardStorage,write:()=>({ok:false,error:"Facility save test failed"})};}')
  page.locator('[data-build-upgrade]').click()
  assert 'Facility save test failed' in page.locator('[data-build-notice]').inner_text()
  assert page.evaluate('()=>nativeShipConstruction.facility(__yardState).level')==1
  assert page.evaluate('__yardState.latinum')==initial['money']
  assert page.evaluate('nativeShipConstructionUI.snapshot().rankSequence') is None
  page.evaluate('window.nativeSaveStorage=__yardStorage')
  page.locator('[data-build-search]').fill('')
  # Scroll each row into view: every card uses a real original hull image.
  art=[]
  for level in range(1,7):
   page.locator(f'[data-facility-level="{level}"]').click()
   tier=page.locator(f'[data-build-tier="{level}"]')
   for image in tier.locator('img').all():
    image.scroll_into_view_if_needed()
    image.evaluate('e=>e.loading="eager"')
    image.evaluate('e=>e.decode()')
    assert image.evaluate('e=>e.naturalWidth>0')
    assert image.evaluate('''e=>{const image=e.getBoundingClientRect(),art=e.parentElement.getBoundingClientRect(),name=e.closest('button').querySelector('strong').getBoundingClientRect();return image.height<=art.height+1&&image.width<=art.width+1&&(image.right<=name.left+1||image.bottom<=name.top+1);}'''),'Ship icon overlaps its name'
    art.append(image.get_attribute('data-build-art'))
  assert len(art)==initial['ships']
  page.locator('[data-facility-level="1"]').click()
  page.screenshot(path=str(OUT/'facility-tree-desktop.png'))
  # A double click buys exactly one level, and each later level is explicitly bought.
  page.locator('[data-build-upgrade]').dblclick()
  assert page.evaluate('()=>nativeShipConstruction.facility(__yardState).level')==2
  spent=10000
  assert page.evaluate('__yardState.latinum')==initial['money']-spent
  page.wait_for_function('()=>nativeShipConstructionUI.snapshot().rankSequence?.elapsed>.3')
  page.screenshot(path=str(OUT/'rank-up-assembly.png'))
  rank_early=canvas_hash('[data-rank-canvas]')
  page.wait_for_function('()=>nativeShipConstructionUI.snapshot().rankSequence?.elapsed>3.1')
  page.screenshot(path=str(OUT/'rank-up-unlocks.png'))
  assert canvas_hash('[data-rank-canvas]')!=rank_early
  assert page.locator('.build-rank-cinematic').is_visible()
  assert page.evaluate('__yardState.latinum')==initial['money']-spent
  page.wait_for_function('()=>!nativeShipConstructionUI.snapshot().rankSequence',timeout=30000)
  for level,cost in [(3,25000),(4,60000),(5,120000),(6,300000)]:
   if level==3:page.set_viewport_size({'width':390,'height':844})
   if level==6:page.emulate_media(reduced_motion='reduce')
   back=page.locator('[data-build-back]')
   if back.is_visible():back.click()
   page.locator('[data-build-upgrade]').click()
   spent+=cost
   assert page.evaluate('()=>nativeShipConstruction.facility(__yardState).level')==level
   assert page.evaluate('__yardState.latinum')==initial['money']-spent
   assert page.locator('.build-rank-cinematic').is_visible()
   if level==3:
    page.wait_for_function('()=>nativeShipConstructionUI.snapshot().rankSequence?.elapsed>2.8')
    assert page.locator('.build-rank-cinematic').evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1')
    page.screenshot(path=str(OUT/'rank-up-phone.png'))
   if level==6:
    page.wait_for_function('()=>document.querySelector("[data-rank-phase]").textContent==="NEW STATION RANK ONLINE"')
    page.screenshot(path=str(OUT/'rank-six-reduced-motion.png'))
   page.locator('[data-rank-skip]').click()
   assert page.evaluate('nativeShipConstructionUI.snapshot().rankSequence') is None
   if level==3:page.set_viewport_size({'width':1440,'height':1000})
  page.emulate_media(reduced_motion='no-preference')
  assert page.locator('[data-build-upgrade]').is_disabled()
  assert not page.locator('.build-ship-card.is-locked').count()
  assert page.evaluate('''()=>{const s=__yardState,before=JSON.stringify(s);return [16,17,18,26].every(shipType=>!nativeShipConstruction.order(s,{shipType},()=>nativeSaveStorage.write(s)).ok)&&JSON.stringify(s)===before;}''')
  # Real controller polling can inspect a card, move focus and close the modal.
  page.evaluate('''()=>{window.__yardPad={id:'Standard Gamepad',index:1,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:18},()=>({pressed:false,value:0}))};window.__yardPadSamples=[];window.__yardPadConnected=true;
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{if(__yardPadSamples.length<2000)__yardPadSamples.push({at:performance.now(),buttons:__yardPad.buttons.flatMap((b,i)=>b.pressed?[i]:[])});return __yardPadConnected?[null,__yardPad]:[];}});
  }''')
  def press_pad(index):
   started=page.evaluate('i=>{__yardPad.buttons[i]={pressed:true,value:1};return performance.now();}',index)
   page.wait_for_function('([i,at])=>__yardPadSamples.some(s=>s.at>=at&&s.buttons.includes(i))',arg=[index,started],timeout=10000)
   released=page.evaluate('i=>{__yardPad.buttons[i]={pressed:false,value:0};return performance.now();}',index)
   page.wait_for_function('([i,at])=>__yardPadSamples.some(s=>s.at>=at&&!s.buttons.includes(i))',arg=[index,released],timeout=10000)
  page.wait_for_function('()=>document.querySelector("#controller-status").dataset.state==="connected"&&document.hasFocus()')
  page.locator('[data-build-ship="6"]').focus();press_pad(0)
  assert 'Saber' in page.locator('[data-build-ship-name]').inner_text()
  press_pad(15)
  assert page.evaluate('document.activeElement.matches("[data-build-ship]")')
  press_pad(0)
  assert page.evaluate('document.querySelector("[data-build-ship].is-selected")===document.activeElement')
  press_pad(1);assert not page.evaluate('nativeShipConstructionUI.active||nativePause.active')
  page.evaluate('__yardPadConnected=false');page.locator('#fleet-shipyard-button').click()
  # Buy a newly unlocked Galaxy through the existing real construction queue.
  page.locator('[data-build-search]').fill('Galaxy')
  page.locator('[data-build-ship="35"]').click()
  assert page.locator('[data-build-order]').is_enabled()
  page.locator('[data-build-name]').fill('ISS Facility Commission')
  page.locator('[data-build-order]').click()
  order=page.evaluate('__yardState.shipConstruction.orders[0]')
  assert order['shipType']==35 and order['price']>0
  assert page.evaluate('__yardState.latinum')==initial['money']-spent-order['price']
  assert page.evaluate('__yardState.shipType')==7
  page.wait_for_selector('[data-build-summary-progress]')
  assert 's remaining' in page.locator('[data-build-summary-time]').inner_text()
  # UI refreshes retain controls and keyboard focus while searching and inspecting.
  page.locator('[data-build-search]').fill('no such hull')
  assert page.locator('.build-tree-empty').is_visible()
  page.locator('[data-facility-level="5"]').click()
  assert page.locator('[data-build-search]').input_value()==''
  page.locator('[data-build-ship="35"]').focus()
  page.evaluate('()=>{window.__yardFocused=document.activeElement;nativeShipConstructionUI.update(true);}')
  assert page.evaluate('document.activeElement===__yardFocused')
  page.locator('[data-build-dialog="design"]').click()
  page.locator('[data-build-related="36"]').focus();page.evaluate('nativeShipConstructionUI.update(true)')
  assert page.evaluate('document.activeElement.dataset.buildRelated==="36"')
  page.locator('[data-build-extra-close]').click()
  layouts=[]
  for width,height in [(1440,1000),(1366,768),(1280,720),(960,540),(768,900),(390,844),(375,667)]:
   page.set_viewport_size({'width':width,'height':height})
   for ship in [7,57,440,433]:
    back=page.locator('[data-build-back]')
    if back.is_visible():back.click()
    page.locator(f'[data-build-ship="{ship}"]').click();check_selected_layout()
    assert page.evaluate('nativeShipConstructionUI.snapshot().selected')==ship
    assert page.locator('.build-detail').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
   back=page.locator('[data-build-back]')
   if back.is_visible():back.click()
   page.locator('[data-build-ship="35"]').click()
   assert page.locator('#ship-construction').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,height)
   assert page.locator('.build-tree').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,height)
   box=page.locator('[data-build-order]').bounding_box()
   assert box and box['x']>=0 and box['x']+box['width']<=width and box['y']>=0 and box['y']+box['height']<=height,(width,height,box)
   page.screenshot(path=str(OUT/f'facility-{width}x{height}.png'));layouts.append([width,height])
   page.locator('[data-build-close]').scroll_into_view_if_needed()
   assert page.locator('[data-build-close]').is_visible()
   if width==375:page.screenshot(path=str(OUT/'facility-phone-top.png'))
  page.set_viewport_size({'width':1440,'height':1000})
  page.locator('[data-build-close]').click()
  page.reload();page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  observe();page.evaluate('resumeNativeGame("normal")')
  page.wait_for_function('()=>window.__yardState?.captain==="Facility Test"',timeout=120000)
  assert page.evaluate('()=>nativeShipConstruction.facility(__yardState).level')==6
  assert page.evaluate('__yardState.latinum')==initial['money']-spent-order['price']
  assert page.evaluate('__yardState.shipConstruction.orders[0].finishAt')==order['finishAt']
  page.locator('#fleet-shipyard-button').click()
  assert 'Level 6' in page.locator('[data-facility-current]').inner_text()
  assert page.locator('[data-build-upgrade]').is_disabled()
  assert not page.locator('.build-ship-card.is-locked').count()
  assert page.evaluate('nativeShipConstructionUI.snapshot().rankSequence') is None
  # A foreign hull paid for in an older save remains inspectable with matching text.
  legacy=page.evaluate('''()=>{
   const s=__yardState,value=s.shipConstruction,h=nativeShipDefinitions.get(17),duration=shipConstruction.profile(h).seconds,startAt=Math.max(nativeSimulation.seconds(s),...value.orders.map(o=>o.finishAt));
   value.orders.push({id:value.nextId++,shipType:17,name:'Legacy paid Marauder',status:'ordered',orderedAt:nativeSimulation.seconds(s),startAt,finishAt:startAt+duration,duration,price:h.price,station:nativeShipConstruction.station.id,system:1});value.revenue+=h.price;s.latinum-=h.price;nativeSaveStorage.write(s);nativeShipConstructionUI.update(true);
   return {money:s.latinum,orders:JSON.stringify(value.orders)};
  }''')
  page.locator('[data-build-dialog="queue"]').click()
  page.locator('[data-build-watch="17"]').click();check_selected_layout()
  assert page.locator('[data-build-ship-name]').inner_text()==page.evaluate('nativeShipDefinitions.get(17).name')
  assert 'Existing order' in page.locator('[data-build-requirement]').inner_text()
  assert page.locator('[data-build-order]').is_disabled()
  assert page.evaluate('__yardState.latinum')==legacy['money']
  assert page.evaluate('JSON.stringify(__yardState.shipConstruction.orders)')==legacy['orders']
  assert not errors,errors
  report={'passed':True,'shipCards':len(art),'roleBranches':3,'facilityLevels':6,'upgradeCost':spent,'lockedPurchaseRejected':True,'saveRollback':True,'doubleClickSafe':True,'cinematicRankPixels':True,'fixedOrderPanel':True,'separateDetails':True,'buildAnimationPreviewRemoved':True,'queueProgressVisible':True,'reducedMotion':True,'controller':True,'continued':True,'paidOrder':order['id'],'selectionBounds':selection_checks,'layouts':layouts,'errors':errors}
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report),flush=True);browser.close()
finally:
 server.shutdown()
