"""Unmarked Galaxy shop artwork, all damage stages, lamps and physical mounts."""
import ast, base64, functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'galaxy-replacement';OUT.mkdir(parents=True,exist_ok=True)
# Reuse the full weapon pixel/launch regression for this changed hull only.
mount_tree=ast.parse((ROOT/'tests/browser-weapon-mounts.py').read_text(encoding='utf8'))
mount_setup=next(ast.literal_eval(node.value) for node in mount_tree.body if isinstance(node,ast.Assign) and any(isinstance(target,ast.Name) and target.id=='SETUP' for target in node.targets))
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
  page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(60000)
  page.on('pageerror',lambda error:errors.append(str(error)))
  page.on('response',lambda response:errors.append(f'{response.status} {response.url}') if response.status>=400 else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('startNativeDevGame()')
  page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
  report=page.evaluate('''async()=>{
   const check=(value,message)=>{if(!value)throw Error(message)},s=nativeNpcDev.getState(),definition=nativeShipDefinitions.get(35);
   window.__galaxyState=s;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
   const money=s.latinum,owned=Object.keys(nativeShipEquipment.ensure(s).instances).sort();
   const changed=nativeShipEquipment.changeHull(s,35);check(changed.ok,changed.error);
   check(JSON.stringify(Object.keys(s.shipEquipment.instances).sort())===JSON.stringify(owned),'Artwork change lost owned equipment');
   check(s.latinum===money,'Artwork change spent money');
   const prepared=await nativeShipEffects.prepare(35,'civilian'),profile=prepared.assets[0].profile;
   check(prepared.optionalReady&&prepared.assets.length===4,'Galaxy damage preparation incomplete');
   check(profile.width===451&&profile.height===512,'Old Galaxy profile is still loaded');
   check(Math.abs(definition.dimensions.width/definition.dimensions.height-451/512)<1e-10,'Galaxy artwork is stretched');
   check(definition.dimensions.height===175,'Galaxy frame height changed');
   for(const category of ['player','civilian','tug']){
    const d=nativeShipDefinitions.get(35,category);check(JSON.stringify(d.dimensions)===JSON.stringify(definition.dimensions),'Role-specific Galaxy dimensions');
   }
   const expected=['intact','light','heavy','severe'].map(stage=>'replacement-ships/galaxy/'+stage+'.png');
   check(JSON.stringify(VexedMirrorDebrisGeometry.ships[35].frameFiles)===JSON.stringify(expected),'Galaxy debris uses old artwork');
   const c=document.createElement('canvas');c.width=451;c.height=512;const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(prepared.assets[0].art,0,0,451,512);const pixels=ctx.getImageData(0,0,451,512).data;
   let mounts=0;for(const bank of ['beamBanks','cannonBanks','torpedoBanks','turretBanks'])for(const point of definition.emitters[bank]){
    const x=Math.round((point.x+.5)*451),y=Math.round((point.y+.5)*512);check(pixels[(y*451+x)*4+3]>100,'Galaxy '+bank+' is outside its hull');mounts++;
   }
   const sheet=document.createElement('canvas');sheet.width=1120;sheet.height=400;const g=sheet.getContext('2d');g.fillStyle='#06101a';g.fillRect(0,0,1120,400);
   const stages=[];for(let stage=0;stage<4;stage++){
    const hashes=[];for(const time of [0,350,900]){
     ctx.clearRect(0,0,451,512);vexedFlightAssets.drawShip(ctx,prepared.assets[stage],225.5,256,451,0,time,{height:512,lights:stage<3,damage:stage>0});nativeShipSpriteCache.flush(ctx);
     let hash=2166136261;for(const value of ctx.getImageData(0,0,451,512).data)hash=Math.imul(hash^value,16777619);hashes.push(hash>>>0);
    }
    check(new Set(hashes).size>1,'Frozen Galaxy lamps or damage stage '+stage);
    g.drawImage(c,stage*280+12,16,256*451/512,256);g.fillStyle='#cae5f2';g.font='16px sans-serif';g.fillText(['Unmarked Galaxy','Light damage','Heavy damage','Severe damage'][stage],stage*280+12,310);
    stages.push({stage,animatedFrames:new Set(hashes).size});
   }
   let severeLamps=0;profile.effects.forEachLamp(3,1000,()=>severeLamps++);check(severeLamps===0,'Severe Galaxy still has powered lamps');
   s.shipConstruction={version:1,nextId:1,orders:[],revenue:0,refunded:0,facility:{version:2,level:5,spent:215000,history:[]}};
   s.system=1;s.localBody=3;s.localBodySystem=1;s.localSystemVersion=2;s.phase='flight';s.landed=false;
   for(const key of ['localCruise','arrivalApproach','pendingTransit','manualFlightRegion'])delete s[key];
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   return {stages,mounts,severeLamps,height:definition.dimensions.height,price:definition.price,mass:definition.mass,ownedEquipmentPreserved:true,image:sheet.toDataURL().split(',')[1]};
  }''')
  (OUT/'galaxy-damage-stages.png').write_bytes(base64.b64decode(report.pop('image')))
  page.locator('#fleet-shipyard-button').click();page.locator('[data-build-search]').fill('Galaxy')
  page.locator('[data-build-ship="35"]').click()
  art=page.locator('.build-selected-art img');art.evaluate('image=>image.decode()')
  assert 'replacement-ships/galaxy/intact.png' in art.get_attribute('src')
  assert page.locator('[data-build-ship="440"]').count()==0
  assert not page.locator('[data-build-order]').is_disabled()
  page.screenshot(path=str(OUT/'galaxy-shipyard.png'))
  page.evaluate(mount_setup)
  weapons=page.evaluate('()=>__weaponMounts.inspect(35)')
  assert weapons['report']['stages']==[0,1,2,3]
  assert weapons['report']['launches']>0 and weapons['report']['launches']==weapons['report']['visibleShots']
  (OUT/'galaxy-weapon-alignment.png').write_bytes(base64.b64decode(weapons.pop('png')))
  report['weaponAlignment']=weapons['report']
  assert not errors,errors
  report.update(passed=True,ship=35,namedEnterpriseExcluded=True,errors=errors)
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report),flush=True)
  browser.close()
finally:server.shutdown()
