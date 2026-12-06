"""Actual NPC MVAM combat, visibility, target selection and saved recall."""
from browser_fixture_support import use_legacy_dev_fixture
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/npc-prometheus';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'passed':False,'errors':[]}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
  use_legacy_dev_fixture(browser)
  page=browser.new_page(viewport={'width':1440,'height':1000})
  page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.on('response',lambda r:report['errors'].append(f'{r.status} {r.url}') if r.status>=400 else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const frame=nativeSimulationFrame;window.nativeSimulationFrame={...frame,run(){}};}')
  page.locator('[data-menu="dev"]').click()
  page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total&&!nativeMenuTransition.snapshot().active',timeout=120000)
  page.evaluate("""async()=>{
   const s=nativeNpcDev.getState();window.__npcMvam=s;
   Object.assign(s,{devMode:false,system:2,x:3500,y:-3500,previousX:3500,previousY:-3500,angle:-Math.PI/2,vx:0,vy:0,speed:0,landed:false,localCruise:null,arrivalApproach:null,pendingTransit:null,shipyardDock:null});
   nativeManualFlight.initializeRegion(s);
   const npc=s.civilianTraffic.ships.find(e=>e.shipType===37&&e.hull>0);if(!npc)throw Error('Production fleet has no Prometheus');window.__npcCarrier=npc;
   nativeNpcLives.interrupt(s,npc,'NPC MVAM browser fixture');
   for(const key of ['task','journey','localLeg','lifeLeg','combatInterruption','combatReturn','disputeId','retaliationId','factionResponse','navigationRequest','prometheus'])delete npc[key];
   nativeShipMotion.stop(npc);Object.assign(npc,{system:2,x:3500,y:-3700,heading:-Math.PI/2,phase:'holding',ownerGovernmentId:1,npcRole:'faction',role:'patrol',vitalsVersion:2});
   const d=nativeShipDefinitions.forEntity(s,npc);npc.hull=d.hull;npc.shields=d.shields;nativeWeaponLoadout.refit(s,[1,10,10],{holder:npc});
   window.__npcWeapons=Object.keys(npc.shipEquipment.instances).sort();
   window.__npcEnemy={id:'npc-mvam:target',shipType:35,system:2,x:3500,y:-4100,heading:Math.PI/2,vx:0,vy:0,hull:10000,shields:0,phase:'flight'};
   nativeShipSystems.register('npc-mvam-target',{collect:(state,system)=>system===2&&__npcEnemy.hull>0?[nativeShipDefinitions.describe(state,__npcEnemy,{category:'npc-mvam-target'})]:[],hit:(state,target,amount,impact)=>nativeShipDamage.apply(target,amount,impact)});
   nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);await nativePrometheus.preload(s);
   window.__npcPaint=[];const effects=nativeShipEffects;window.nativeShipEffects={...effects,paintShip(ctx,d,view){const result=effects.paintShip(ctx,d,view);if(d.entity.carrier?.category==='civilian'&&ctx.canvas.id==='space'){__npcPaint.push({id:d.id,x:d.x,y:d.y,screenX:view.cx+(d.x-view.ship.x)*(view.zoom||1),screenY:view.cy+(d.y-view.ship.y)*(view.zoom||1),art:!!result});if(__npcPaint.length>12)__npcPaint.shift();}return result;}};
   window.__npcStep=n=>{for(let i=0;i<n;i++){nativeSimulationFrame.begin(s);nativeSimulation.advance(s,1/60);nativeShipTraffic.advance(s,1/60);nativeCivilianTraffic.advance(s,1/60);nativeCombatShots.advance(s,1/60);nativeShipEffects.advance(s,1/60);nativeShipTraffic.collide(s,1/60);}};
   window.__npcJetPixels=()=>{const c=document.createElement('canvas');c.width=c.height=900;const ctx=c.getContext('2d'),lead=nativeShipDefinitions.describe(s,npc,{category:'civilian'}),wings=nativeNpcPrometheus.descriptors(s,2),view={ship:{x:npc.x,y:npc.y},cx:450,cy:450,zoom:2};for(const layer of ['under','over'])nativePrometheusEffects.paint(ctx,s,lead,wings,view,layer,npc);const data=ctx.getImageData(0,0,900,900).data;let pixels=0;for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i+2]>data[i]*1.4&&data[i+2]>data[i+1]*1.03)pixels++;return pixels;};
   nativeCivilianTraffic.hit(s,npc.id,1,{source:'ai',sourceId:__npcEnemy.id,sourceGovernmentId:2});npc.retaliationUntil=nativeSimulation.seconds(s)+600;__npcStep(1);
  }""")
  page.wait_for_timeout(50)
  page.evaluate('__npcStep(65)')
  report['separation']=page.evaluate("""()=>{const g=__npcCarrier.prometheus;if(g?.mode!=='separating')throw Error('No automatic NPC separation');const pixels=__npcJetPixels();if(!pixels)throw Error('Missing NPC separation exhaust');return {mode:g.mode,sections:g.sections.length,bluePixels:pixels};}""")
  page.screenshot(path=str(OUT/'npc-separating.png'))
  page.evaluate("""()=>{for(let i=0;i<800&&__npcCarrier.prometheus.mode!=='deployed';i++)__npcStep(1);const s=__npcMvam,e=__npcCarrier;s.x=e.x+100;s.y=e.y+80;s.previousX=s.x;s.previousY=s.y;nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);nativeShipSystems.invalidateShips(s);}""")
  report['deployed']=page.evaluate("""()=>{const s=__npcMvam,e=__npcCarrier,g=e.prometheus;if(g.mode!=='deployed')throw Error('Incomplete NPC release '+g.mode);if(__npcJetPixels())throw Error('Combat exhaust should be off');const wing=g.sections[0],view={ship:{x:s.x,y:s.y},cx:720,cy:500,zoom:1},hit=nativeCivilianTraffic.hitTest(s,{...view,x:720+wing.x-s.x,y:500+wing.y-s.y});if(hit?.id!==wing.id)throw Error('NPC section cannot be clicked');nativeCivilianTraffic.select(wing.id);if(nativeCivilianTraffic.target(s)!==wing)throw Error('NPC section lock unavailable');const d=nativeShipSystems.resolve(s,wing.id,2);if(d?.category!=='prometheus')throw Error('Section absent from shared target owner');return {mode:g.mode,ids:g.sections.map(e=>e.id),selected:wing.id};}""")
  page.evaluate('()=>{nativeTargetingActions.clear();nativeCivilianTraffic.select(null);}')
  location=page.evaluate("""()=>{const c=document.querySelector('#space'),r=c.getBoundingClientRect(),v=nativeView.measure(),s=__npcMvam,p=nativeSimulationFrame.renderPose(s,nativeShipDefinitions.describe(s)),e=__npcCarrier.prometheus.sections[0];return {x:(v.w/2+e.x-p.x)*r.width/v.w,y:(v.h/2+e.y-p.y)*r.height/v.h};}""")
  page.locator('#space').click(position=location)
  assert page.evaluate('nativeTargetingActions.snapshot().lock')=='civilian:'+report['deployed']['selected']

  page.wait_for_timeout(100)
  page.screenshot(path=str(OUT/'npc-multi-vector-assault.png'))
  report['render']=page.evaluate('__npcPaint')
  for _ in range(8):page.evaluate('__npcStep(500)')
  report['combat']=page.evaluate("""()=>{const s=__npcMvam,e=__npcCarrier,g=e.prometheus;if(!g.sections.every(e=>e.shots>0))throw Error('A section did not fire '+JSON.stringify(g.sections.map(e=>({shots:e.shots,mode:e.prometheusCombat}))));if(__npcEnemy.hull>=10000)throw Error('NPC section attacks did no damage');if(JSON.stringify(Object.keys(e.shipEquipment.instances).sort())!==JSON.stringify(__npcWeapons))throw Error('Equipment was duplicated or removed');return {population:s.civilianTraffic.ships.length,shots:g.sections.map(e=>e.shots),targetHull:__npcEnemy.hull,ownedEquipmentUnchanged:true};}""")
  report['detachedRendering']=page.evaluate("""()=>{const s=__npcMvam,e=__npcCarrier.prometheus.sections[1],c=document.createElement('canvas');c.width=c.height=300;const ctx=c.getContext('2d'),view={ship:{x:e.x,y:e.y},cx:150,cy:150,w:300,h:300,zoom:2};nativeShipSpriteCache.beginFrame(ctx,{width:300,height:300});nativeHullBatch?.begin(ctx);nativeNpcPrometheus.paintDetached(ctx,s,view,new Set(),null);nativeHullBatch?.end(ctx);nativeShipSpriteCache.endFrame(ctx);const pixels=ctx.getImageData(0,0,300,300).data;let opaque=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])opaque++;if(opaque<100)throw Error('Detached NPC section was not painted');return {pixels:opaque};}""")
  page.evaluate("""()=>{const s=__npcMvam;__npcEnemy.hull=0;nativeShipSystems.invalidateShips(s);__npcStep(3);if(__npcCarrier.prometheus.mode!=='recalling')throw Error('NPC did not recall after combat');if(!nativeSaveStorage.write(s).ok)throw Error('Cannot save NPC group');window.__npcCarrierId=__npcCarrier.id;const traffic=nativeCivilianTraffic;window.nativeCivilianTraffic={...traffic,initialize(s,...args){window.__npcMvam=s;return traffic.initialize(s,...args);}};resumeNativeGame('normal',JSON.parse(JSON.stringify(s)));}""")
  page.wait_for_function('()=>__npcMvam!==nativeNpcDev.getState()||!__npcMvam.devMode')
  page.evaluate("""()=>{window.__npcCarrier=nativeNpcLives.find(__npcMvam,__npcCarrierId);window.__npcStep=n=>{const s=__npcMvam;for(let i=0;i<n;i++){nativeSimulationFrame.begin(s);nativeSimulation.advance(s,1/60);nativeCivilianTraffic.advance(s,1/60);nativeCombatShots.advance(s,1/60);nativeShipEffects.advance(s,1/60);}};}""")
  for _ in range(6):
   if page.evaluate('__npcCarrier.prometheus.mode==="joined"'):break
   page.evaluate('__npcStep(500)')
  report['recall']=page.evaluate("""()=>{const e=__npcCarrier;if(e.prometheus.mode!=='joined')throw Error('Saved NPC group did not rejoin '+JSON.stringify(e.prometheus));return {mode:e.prometheus.mode,lost:e.prometheus.lost,population:__npcMvam.civilianTraffic.ships.length};}""")

  assert report['combat']['population']==840 and report['recall']['population']==840
  assert not report['errors'],report['errors']
  report['passed']=True;print(json.dumps(report),flush=True);browser.close()
finally:
 (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');server.shutdown()
