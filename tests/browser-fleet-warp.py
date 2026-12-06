"""Real fleet movement and command persistence through the actual warp worker."""
from browser_fixture_support import use_legacy_dev_fixture
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/fleet-warp';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'errors':[],'stages':[]}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'));use_legacy_dev_fixture(browser);page=browser.new_page(viewport={'width':1280,'height':850})
  page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const traffic=nativeCivilianTraffic;window.nativeCivilianTraffic={...traffic,initialize(s,...args){window.__auditState=s;return traffic.initialize(s,...args);}};const frame=nativeSimulationFrame;window.__auditFrame={...frame,run(s,...args){window.__auditLiveState=s;return frame.run(s,...args);}};window.nativeSimulationFrame={...__auditFrame,run(){}};}')
  page.locator('[data-menu="dev"]').click();page.wait_for_function('()=>window.__auditState?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total&&!nativeMenuTransition.snapshot().active',timeout=120000)
  page.evaluate("""()=>{
   const s=window.__auditState;Object.assign(s,{devMode:false,captain:'Fleet audit',latinum:10000000,antimatter:1000000,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,landed:false,localCruise:null,arrivalApproach:null,pendingTransit:null,shipyardDock:null});
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   for(const name of ['Audit Follower','Audit Raider']){const r=nativeShipConstruction.order(s,{shipType:7,name},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
   const dt=s.shipConstruction.orders.at(-1).finishAt-nativeSimulation.seconds(s)+.1;nativeSimulation.advance(s,dt);nativeShipConstruction.advance(s,dt,()=>nativeSaveStorage.write(s));
   window.__auditIds=nativeShipConstruction.fleet(s).map(h=>h.id);s.x+=6500;s.y-=6500;s.previousX=s.x;s.previousY=s.y;nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);
   const p=vexedSolFlight.shipPosition(s);for(const [i,h]of nativeShipConstruction.fleet(s).entries()){Object.assign(h,{x:p.x-600-i*120,y:p.y,system:1,phase:'holding'});for(const k of ['localLeg','journey','navigationRequest','combatInterruption'])delete h[k];nativeWeaponLoadout.refit(s,[1],{holder:h});}
   nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);nativeFleetMissions.assign(s,[__auditIds[0]],'follow',null,()=>nativeSaveStorage.write(s));nativeFleetMissions.assign(s,[__auditIds[1]],'raid',1,()=>nativeSaveStorage.write(s));
   window.__auditSamples=[];window.__auditTake=()=>{const s=window.__auditLiveState||window.__auditState,p=vexedSolFlight.shipPosition(s),at=nativeSimulation.seconds(s);const sample={at,system:s.system,player:{x:p.x,y:p.y},clockBlocked:nativeSimulation.blocked(),warpPhase:vexedWarp.phase,metrics:nativeNpcLives.metrics(s),ships:__auditIds.map(id=>{const h=nativeNpcLives.find(s,id),p=h&&nativeNpcLives.pose(s,h);return h?{id,system:h.system,x:p.x,y:p.y,hull:h.hull,owned:h.playerOwned,retaliationId:h.retaliationId,dispute:h.disputeId,scripted:h.scriptedDemo,suspended:h.combatInterruption,phase:h.phase,task:h.task?.phase,order:h.fleetOrder,description:nativeFleetMissions.description(s,h),next:h.nextActionAt,nav:!!h.navigationRequest,response:h.factionResponse,journey:h.journey&&{destination:h.journey.destination,arrival:h.journey.arrivalAt},stats:h.fleetStats}:null;})};__auditSamples.push(sample);return sample;};
   window.__auditTimer=setInterval(__auditTake,500);window.nativeSimulationFrame=__auditFrame;nativeSimulationHost.checkpoint();
  }""")
  report['stages'].append({'stage':'seed','sample':page.evaluate('__auditTake()')});page.wait_for_timeout(6000)
  page.locator('#space').focus();page.keyboard.down('ArrowUp');page.wait_for_timeout(5000);page.keyboard.up('ArrowUp')
  report['stages'].append({'stage':'before-warp','sample':page.evaluate('__auditTake()')});page.screenshot(path=str(OUT/'before-warp.png'))
  result=page.evaluate('nativeNavigation.call("course",2)');assert result['ok'],result
  page.wait_for_function('()=>vexedWarp.phase==="report"&&vexedWarp.assetsReady||vexedWarp.phase==="error"',timeout=150000)
  assert page.evaluate('vexedWarp.phase')!='error',page.evaluate('vexedWarp.snapshot()')
  page.locator('.warp-continue').click();page.wait_for_function('()=>!vexedWarp.active||vexedWarp.phase==="error"',timeout=60000)
  page.wait_for_function('()=>__auditLiveState?.system===2',timeout=45000)
  report['stages'].append({'stage':'arrived','sample':page.evaluate('__auditTake()')})
  page.wait_for_timeout(12000);page.locator('#space').focus();page.keyboard.down('ArrowUp');page.wait_for_timeout(5000);page.keyboard.up('ArrowUp');page.keyboard.down('KeyX');page.wait_for_timeout(1200);page.keyboard.up('KeyX');page.wait_for_timeout(5000)
  report['stages'].append({'stage':'after-warp-flight','sample':page.evaluate('__auditTake()')});page.screenshot(path=str(OUT/'after-warp.png'))
  page.wait_for_function("""()=>{const s=__auditLiveState,h=s&&nativeNpcLives.find(s,__auditIds[0]);if(!h||h.system!==s.system||h.journey)return false;const p=vexedSolFlight.shipPosition(s),q=nativeNpcLives.pose(s,h);return Math.hypot(q.x-p.x,q.y-p.y)<800;}""",timeout=150000)
  report['stages'].append({'stage':'follower-caught-up','sample':page.evaluate('__auditTake()')});page.screenshot(path=str(OUT/'follower-caught-up.png'))
  report['remoteSeed']=page.evaluate("""()=>{
   const s=__auditLiveState,h=nativeNpcLives.find(s,__auditIds[1]),v=s.civilianTraffic.ships.find(v=>!v.playerOwned&&!v.prometheus&&!nativeFactionDefence.isFaction(v)&&v.role!=='medical'&&v.medicalRegion===undefined);
   for(const e of [h,v])nativeNpcLives.interrupt(s,e,'Autonomous fleet browser fixture');
   for(const e of [h,v]){for(const k of ['localLeg','journey','navigationRequest','combatInterruption','factionResponse','retaliationId','disputeId','projectileEvade','warpVisual'])delete e[k];}
   s.civilianTraffic.retaliations=s.civilianTraffic.retaliations.filter(r=>![h.id,v.id].includes(r.a));
   let site;const m=nativeShipMotion,pad=50;
   for(const r of [400,800,1200])for(let i=0;i<16&&!site;i++){
    const p={x:-220+Math.cos(i*Math.PI/8)*r,y:75+Math.sin(i*Math.PI/8)*r},q={x:p.x+220,y:p.y},b=m.navigationObstacles(s,3,p,q,pad),origin=nativeManualFlight.anchor(3);
    if(m.clearSegment(p,q,b,pad)&&nativeManualFlight.regionAtPoint(s,{x:origin.x+q.x,y:origin.y+q.y},3).system===3)site=p;
   }
   if(!site)throw Error('No clear remote audit site');
   Object.assign(h,{system:3,x:site.x,y:site.y,hull:50,shields:50,heading:0,phase:'holding',cargo:null,ownerGovernmentId:16});nativeShipMotion.stop(h);nativeWeaponLoadout.refit(s,[1],{holder:h});
   // This loot fixture uses an unaffiliated ship; faction defence has its own
   // response suites and can legitimately disable this small raider first.
   Object.assign(v,{system:3,x:site.x+220,y:site.y,hull:14,shields:0,vitalsVersion:2,phase:'flight',scriptedDemo:'fleet-autonomy-audit',ownerGovernmentId:0,credits:350,cargo:{good:0,tons:3,owner:v.id,toSystem:1,toPort:3}});nativeShipMotion.stop(v);
   nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);window.__remoteVictim=v.id;window.__remoteRaided=h.fleetStats?.raided||0;
   const r=nativeFleetMissions.assign(s,[h.id],'raid',3,()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);
   return {system:s.system,raider:h.id,victim:v.id,victimHull:v.hull,victimCredits:v.credits,site,population:s.civilianTraffic.ships.length};
  }""")
  try:
   page.wait_for_function("""()=>{const s=__auditLiveState,h=nativeNpcLives.find(s,__auditIds[1]),v=nativeNpcLives.find(s,__remoteVictim);return s.system===2&&v.hull<14&&v.credits===0&&(h.fleetStats?.raided||0)>__remoteRaided;}""",timeout=120000)
  except Exception:
   report['remoteFailure']=page.evaluate("""()=>({sample:__auditTake(),victim:nativeNpcLives.find(__auditLiveState,__remoteVictim),samples:__auditSamples.slice(-10)})""");raise
  report['remoteResult']=page.evaluate("""()=>{const s=__auditLiveState,h=nativeNpcLives.find(s,__auditIds[1]),v=nativeNpcLives.find(s,__remoteVictim);if(!nativeSaveStorage.write(s).ok)throw Error('Save failed');return {playerSystem:s.system,raiderSystem:h.system,victimSystem:v.system,victimHull:v.hull,victimPhase:v.phase,victimCredits:v.credits,raided:h.fleetStats.raided,cargo:h.cargo,latinum:s.latinum,description:nativeFleetMissions.description(s,h),population:s.civilianTraffic.ships.length};}""")
  assert report['remoteResult']['playerSystem']!=report['remoteResult']['victimSystem'],report['remoteResult']
  assert report['remoteResult']['population']==report['remoteSeed']['population']
  report['samples']=page.evaluate('__auditSamples');report['warp']=page.evaluate('vexedWarp.snapshot()')
  ids=page.evaluate('__auditIds');victim_id=page.evaluate('__remoteVictim');page.reload()
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const t=nativeCivilianTraffic;window.nativeCivilianTraffic={...t,initialize(s,...a){window.__resumed=s;return t.initialize(s,...a);}};}');page.evaluate('resumeNativeGame("normal")')
  page.wait_for_function('()=>window.__resumed?.civilianTraffic?.ships?.length>=1202',timeout=120000)
  report['reloaded']=page.evaluate("""([ids,victim])=>{const s=__resumed,h=nativeNpcLives.find(s,ids[1]),v=nativeNpcLives.find(s,victim);return {system:s.system,order:h.fleetOrder,raided:h.fleetStats.raided,victimCredits:v.credits,population:s.civilianTraffic.ships.length};}""",[ids,victim_id])
  assert report['reloaded']['order']['mode']=='raid' and report['reloaded']['order']['system']==3
  assert report['reloaded']['victimCredits']==0 and report['reloaded']['raided']==report['remoteResult']['raided']
  page.evaluate('nativeShipInventory.open({page:"fleet"})');page.screenshot(path=str(OUT/'remote-orders-after-reload.png'))
  assert not report['errors'],report['errors'];report['completed']=True;report['passed']=True;browser.close()
finally:
 (OUT/'browser-audit.json').write_text(json.dumps(report,indent=2),encoding='utf8');server.shutdown();print(json.dumps({k:v for k,v in report.items() if k!='samples'}),flush=True)
