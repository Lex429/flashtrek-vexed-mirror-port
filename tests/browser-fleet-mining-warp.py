"""Autonomous fleet mining and Follow persist through the real warp worker and Continue."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/fleet-autonomous-warp';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'errors':[],'stages':[]}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'));page=browser.new_page(viewport={'width':1280,'height':850})
  page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const traffic=nativeCivilianTraffic;window.nativeCivilianTraffic={...traffic,initialize(s,...args){window.__auditState=s;return traffic.initialize(s,...args);}};const frame=nativeSimulationFrame;window.__auditFrame={...frame,run(s,...args){window.__auditLiveState=s;return frame.run(s,...args);}};window.nativeSimulationFrame={...__auditFrame,run(){}};}')
  page.locator('[data-menu="dev"]').click();page.wait_for_function('()=>window.__auditState?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total&&!nativeMenuTransition.snapshot().active',timeout=120000)
  page.evaluate("""()=>{
   const s=window.__auditState;Object.assign(s,{devMode:false,captain:'Fleet audit',latinum:10000000,antimatter:1000000,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,landed:false,localCruise:null,arrivalApproach:null,pendingTransit:null,shipyardDock:null});
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   for(const name of ['Audit Follower','Audit Miner']){const r=nativeShipConstruction.order(s,{shipType:7,name},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
   const dt=s.shipConstruction.orders.at(-1).finishAt-nativeSimulation.seconds(s)+.1;nativeSimulation.advance(s,dt);nativeShipConstruction.advance(s,dt,()=>nativeSaveStorage.write(s));
   window.__auditIds=nativeShipConstruction.fleet(s).map(h=>h.id);s.x+=6500;s.y-=6500;s.previousX=s.x;s.previousY=s.y;nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);
   const p=vexedSolFlight.shipPosition(s);for(const [i,h]of nativeShipConstruction.fleet(s).entries()){Object.assign(h,{x:p.x-600-i*120,y:p.y,system:1,phase:'holding'});for(const k of ['localLeg','journey','navigationRequest','combatInterruption'])delete h[k];nativeWeaponLoadout.refit(s,[1],{holder:h});}
   nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);nativeFleetMissions.assign(s,[__auditIds[0]],'follow',null,()=>nativeSaveStorage.write(s));if(!nativeShipEquipment.grant(s,'mining-laser',{holder:nativeNpcLives.find(s,__auditIds[1]),location:'slot',slot:0}).ok)throw Error('Mining laser fit failed');nativeFleetMissions.assign(s,[__auditIds[1]],'mine',null,()=>nativeSaveStorage.write(s));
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
  report['miningAfterWarp']=page.evaluate("""()=>{const s=__auditLiveState,h=nativeNpcLives.find(s,__auditIds[1]);return {order:h.fleetOrder.mode,task:h.task?.kind,phase:h.task?.phase,earnings:h.fleetStats?.miningEarnings||0,owned:h.playerOwned};}""")
  assert report['miningAfterWarp']['order']=='mine' and report['miningAfterWarp']['task']=='mining',report['miningAfterWarp']
  assert page.evaluate('nativeSaveStorage.write(__auditLiveState).ok')
  ids=page.evaluate('__auditIds');page.reload()
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const t=nativeCivilianTraffic;window.nativeCivilianTraffic={...t,initialize(s,...a){window.__resumed=s;return t.initialize(s,...a);}};}');page.evaluate('resumeNativeGame("normal")')
  page.wait_for_function('()=>window.__resumed?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total+2',timeout=120000)
  report['reloaded']=page.evaluate("""ids=>{const s=__resumed,a=nativeNpcLives.find(s,ids[0]),b=nativeNpcLives.find(s,ids[1]);return {system:s.system,following:a.fleetOrder.mode,mining:b.fleetOrder.mode,task:b.task?.kind,earnings:b.fleetStats?.miningEarnings||0,population:s.civilianTraffic.ships.length};}""",ids)
  assert report['reloaded']['system']==2 and report['reloaded']['following']=='follow' and report['reloaded']['mining']=='mine'
  assert not report['errors'],report['errors'];report['completed']=True;report['passed']=True;browser.close()
finally:
 (OUT/'browser-audit.json').write_text(json.dumps(report,indent=2),encoding='utf8');server.shutdown();print(json.dumps({k:v for k,v in report.items() if k!='samples'}),flush=True)
