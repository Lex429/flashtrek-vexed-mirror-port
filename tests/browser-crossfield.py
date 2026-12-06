"""Crossfield unlock, paid commission, command transfer, reload and real weapon pixels."""
import ast,base64,functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'crossfield';OUT.mkdir(parents=True,exist_ok=True)
tree=ast.parse((ROOT/'tests/browser-weapon-mounts.py').read_text(encoding='utf8'))
mount_setup=next(ast.literal_eval(node.value) for node in tree.body if isinstance(node,ast.Assign) and any(isinstance(target,ast.Name) and target.id=='SETUP' for target in node.targets))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge')
  browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(60000)
  page.on('pageerror',lambda error:errors.append(str(error)))
  page.on('response',lambda response:errors.append(f'{response.status} {response.url}') if response.status>=400 else None)
  def observe():
   page.evaluate('''()=>{
    const ensure=nativeShipEquipment.ensure;window.nativeShipEquipment={...nativeShipEquipment,ensure(s,h=s,d){if(s?.captain&&s===h)window.__crossfieldState=s;return ensure(s,h,d);}};
    window.nativeSimulationFrame={...nativeSimulationFrame,run(){}};
   }''')
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  observe();page.evaluate('startNativeDevGame()')
  try:page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length>0',timeout=60000)
  except Exception:
   print(json.dumps({'errors':errors,'startup':page.evaluate('({bootstrap:window.nativeWorldBootstrap?.diagnostics?.(),state:window.nativeNpcDev?.getState?.()&&{dev:nativeNpcDev.getState().devMode,count:nativeNpcDev.getState().civilianTraffic?.ships?.length},body:document.body.innerText.slice(-2400)})')}),flush=True)
   page.screenshot(path=str(OUT/'startup-failure.png'));raise
  dev_start=page.evaluate('''()=>{
   const s=nativeNpcDev.getState(),definition=nativeShipDefinitions.forEntity(s),eq=nativeShipEquipment.ensure(s);
   return {type:s.shipType,name:s.shipName,shipClass:s.shipClass,hull:s.hull,maximumHull:definition.hull,shields:s.shields,maximumShields:definition.shields,bays:eq.slots.repairDrone.length,mining:eq.instances[eq.slots.ability[0]]?.modelId};
  }''')
  assert dev_start['type']==450 and dev_start['name']=='ISS Crossfield' and dev_start['shipClass']=='Crossfield Class'
  assert dev_start['hull']==dev_start['maximumHull'] and dev_start['shields']==dev_start['maximumShields']
  assert dev_start['bays']==2 and dev_start['mining']=='mining-laser-quantum'
  initial=page.evaluate('''()=>{
   const s=nativeNpcDev.getState();window.__crossfieldState=s;
   Object.assign(s,{captain:'Crossfield Test',devMode:false,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,phase:'flight',landed:false,latinum:2000000,antimatter:50,deuranium:0,food:0,dilithium:0,minerals:{},solFreightHold:{},localContracts:[],speed:0,vx:0,vy:0});
   for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit','manualFlightRegion'])delete s[key];
   const fitted=nativeShipEquipment.changeHull(s,7);if(!fitted.ok)throw Error(fitted.error);
   s.shipConstruction={version:1,nextId:1,orders:[],revenue:0,refunded:0,facility:{version:2,level:3,spent:35000,history:[]}};
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   const saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);
   return {money:s.latinum,price:nativeShipDefinitions.get(450).price,crews:s.civilianTraffic.ships.length};
  }''')
  page.locator('#fleet-shipyard-button').click();page.locator('[data-build-search]').fill('Crossfield')
  assert page.locator('[data-build-ship]:visible').count()==1
  page.locator('[data-build-ship="450"]').click();assert page.locator('[data-build-order]').is_disabled()
  page.locator('[data-build-upgrade]').click()
  page.wait_for_function('()=>nativeShipConstructionUI.snapshot().rankSequence?.ids.includes(450)')
  page.wait_for_function('()=>nativeShipConstructionUI.snapshot().rankSequence?.complete')
  assert page.locator('[data-unlock-ship="450"][data-state="unlocked"]').count()==1
  page.screenshot(path=str(OUT/'crossfield-unlock.png'));page.locator('[data-rank-skip]').click()
  page.locator('[data-build-search]').fill('Crossfield');page.locator('[data-build-ship="450"]').click()
  image=page.locator('.build-selected-art img');image.evaluate('image=>image.decode()')
  assert 'replacement-ships/crossfield/intact.png' in image.get_attribute('src')
  assert page.locator('[data-build-order]').is_enabled()
  page.locator('[data-build-name]').fill('ISS Crossfield Trial');page.locator('[data-build-order]').click()
  order=page.evaluate('__crossfieldState.shipConstruction.orders[0]')
  assert order['shipType']==450 and order['price']==initial['price']
  assert page.evaluate('__crossfieldState.latinum')==initial['money']-60000-initial['price']
  page.screenshot(path=str(OUT/'crossfield-shipyard.png'));page.locator('[data-build-close]').click()
  commissioned=page.evaluate('''()=>{
   const s=__crossfieldState,order=s.shipConstruction.orders[0],dt=order.finishAt-nativeSimulation.seconds(s)+.1,original=nativeSimulation;
   window.nativeSimulation={...nativeSimulation,blocked:()=>false};nativeSimulationHost.checkpoint();
   try{nativeSimulation.advance(s,dt);const result=nativeShipConstruction.advance(s,dt,()=>nativeSaveStorage.write(s));if(result.commissioned!==1)throw Error('Crossfield failed to commission');}
   finally{window.nativeSimulation=original;nativeSimulationHost.checkpoint();}
   const ship=nativeShipConstruction.fleet(s).find(e=>e.shipType===450);if(!ship)throw Error('No commissioned Crossfield');
   const transferred=nativeShipConstruction.takeCommand(s,ship.id,()=>nativeSaveStorage.write(s));if(!transferred.ok)throw Error(transferred.error);
   return {type:s.shipType,name:s.shipName,order:s.constructionOrder,crews:s.civilianTraffic.ships.length,money:s.latinum};
  }''')
  assert commissioned['type']==450 and commissioned['order']==order['id']
  assert commissioned['crews']==initial['crews']+1
  page.locator('#inventoryBtn').click();page.wait_for_selector('#ship-inventory canvas.ready')
  assert 'Crossfield' in page.locator('#ship-inventory').inner_text()
  page.screenshot(path=str(OUT/'crossfield-inventory.png'));page.locator('.inventory-close').click()
  page.reload();page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  observe();page.evaluate('resumeNativeGame("normal")')
  page.wait_for_function('()=>window.__crossfieldState?.captain==="Crossfield Test"',timeout=120000)
  resumed=page.evaluate('({type:__crossfieldState.shipType,order:__crossfieldState.constructionOrder,money:__crossfieldState.latinum,status:__crossfieldState.shipConstruction.orders[0].status,crews:__crossfieldState.civilianTraffic.ships.length})')
  assert resumed=={'type':450,'order':order['id'],'money':commissioned['money'],'status':'commissioned','crews':commissioned['crews']}
  stages=page.evaluate('''async()=>{
   const prepared=await nativeShipEffects.prepare(450,'civilian');if(!prepared.optionalReady||prepared.assets.length!==4)throw Error('Incomplete Crossfield preparation');
   if(VexedMirrorDebrisGeometry.ships[450].frameFiles.some(file=>!file.startsWith('replacement-ships/crossfield/')))throw Error('Wrong physical Crossfield frames');
   const sheet=document.createElement('canvas');sheet.width=1120;sheet.height=400;const g=sheet.getContext('2d');g.fillStyle='#06101a';g.fillRect(0,0,1120,400);
   const c=document.createElement('canvas');c.width=227;c.height=512;const ctx=c.getContext('2d',{willReadFrequently:true}),rows=[];
   for(let stage=0;stage<4;stage++){
    const hashes=[];for(const time of [0,350,900]){
     ctx.clearRect(0,0,227,512);vexedFlightAssets.drawShip(ctx,prepared.assets[stage],113.5,256,227,0,time,{height:512,lights:stage<3,damage:stage>0});nativeShipSpriteCache.flush(ctx);
     let hash=2166136261;for(const value of ctx.getImageData(0,0,227,512).data)hash=Math.imul(hash^value,16777619);hashes.push(hash>>>0);
    }
    if(new Set(hashes).size<2)throw Error('Frozen Crossfield stage '+stage);
    g.drawImage(c,stage*280+55,12,227*.6,512*.6);g.fillStyle='#cbe4ee';g.font='16px sans-serif';g.fillText(['Crossfield Class','Light damage','Heavy damage','Severe damage'][stage],stage*280+12,350);
    rows.push({stage,animatedFrames:new Set(hashes).size});
   }
   let severeLamps=0;prepared.assets[3].profile.effects.forEachLamp(3,1000,()=>severeLamps++);if(severeLamps)throw Error('Powered severe Crossfield lamps');
   return {rows,severeLamps,image:sheet.toDataURL().split(',')[1]};
  }''')
  (OUT/'crossfield-damage-stages.png').write_bytes(base64.b64decode(stages.pop('image')))
  page.evaluate(mount_setup);weapons=page.evaluate('()=>__weaponMounts.inspect(450)')
  assert weapons['report']['stages']==[0,1,2,3] and weapons['report']['visibleShots']==weapons['report']['launches']
  (OUT/'crossfield-weapon-alignment.png').write_bytes(base64.b64decode(weapons.pop('png')))
  assert not errors,errors
  report={'passed':True,'ship':450,'rank':4,'price':initial['price'],'devStart':dev_start,'paidCommission':True,'commandTransfer':True,'continue':resumed,'stages':stages,'weapons':weapons['report'],'errors':errors}
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report),flush=True);browser.close()
finally:server.shutdown()
