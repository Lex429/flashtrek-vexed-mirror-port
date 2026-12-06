"""Eleven paid ships follow real manual controls out of Sol, turn and stop."""
from browser_fixture_support import use_legacy_dev_fixture
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/fleet-convoy';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
report={'errors':[],'stages':[]}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'));use_legacy_dev_fixture(browser);page=browser.new_page(viewport={'width':1440,'height':1000});page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off');page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const t=nativeCivilianTraffic;window.nativeCivilianTraffic={...t,initialize(s,...a){window.__convoy=s;return t.initialize(s,...a);}};window.__convoyFrame=nativeSimulationFrame;window.nativeSimulationFrame={...__convoyFrame,run(){}};}')
  page.locator('[data-menu="dev"]').click();page.wait_for_function('()=>window.__convoy?.civilianTraffic?.ships.length===nativeCivilianPopulation.total&&!nativeMenuTransition.snapshot().active',timeout=120000)
  report['seed']=page.evaluate("""()=>{
   const s=__convoy;Object.assign(s,{devMode:false,latinum:100000000,antimatter:1000000,system:1,localBody:3,localBodySystem:1,localSystemVersion:2,landed:false,localCruise:null,arrivalApproach:null,pendingTransit:null,shipyardDock:null});
   const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);s.x=yard.x-earth.x;s.y=yard.y-earth.y;
   for(let i=0;i<11;i++){const r=nativeShipConstruction.order(s,{shipType:7,name:'Convoy '+(i+1)},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
   const dt=s.shipConstruction.orders.at(-1).finishAt-nativeSimulation.seconds(s)+.1;nativeSimulation.advance(s,dt);nativeShipConstruction.advance(s,dt,()=>nativeSaveStorage.write(s));
   // Leave real closing speed for escorts after collision avoidance. A group
   // at identical engine limits cannot recover any lost station distance.
   const eq=nativeShipEquipment.ensure(s);eq.instances[eq.slots.engineering[0]].condition=70;
   const bounds=nativeSystemCatalog.boundary(1),point={x:bounds.x+bounds.rx-1200,y:bounds.y};s.x=point.x-earth.x;s.y=point.y-earth.y;s.angle=0;nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);
   const ships=nativeShipConstruction.fleet(s);window.__convoyIds=ships.map(h=>h.id);
   for(const [i,h]of ships.entries()){Object.assign(h,{x:point.x-500-(i%4)*180,y:point.y+(Math.floor(i/4)-1)*180,heading:0,phase:'holding'});for(const k of ['task','localLeg','journey','navigationRequest','combatInterruption','dockingMove','dockIntent'])delete h[k];nativeShipMotion.stop(h);}
   nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);const assigned=nativeFleetMissions.assign(s,__convoyIds,'follow',null,()=>nativeSaveStorage.write(s));if(!assigned.ok)throw Error(assigned.error);
   window.__convoySamples=[];window.__convoyTake=()=>{const s=__convoy,p=vexedSolFlight.shipPosition(s),at=nativeSimulation.seconds(s),ships=__convoyIds.map(id=>{const h=nativeNpcLives.find(s,id),g=nativeFleetMissions.followGoal(s,h);return {id,system:h.system,x:h.x,y:h.y,speed:Math.hypot(h.vx||0,h.vy||0),distance:Math.hypot(h.x-p.x,h.y-p.y),error:Math.hypot(h.x-g.x,h.y-g.y),hull:h.hull,engine:nativeShipDefinitions.forEntity(s,h).engineCondition,phase:h.task?.phase,next:h.nextActionAt};});const v={at,system:s.system,region:nativeManualFlight.currentRegion(s).system,player:{x:p.x,y:p.y,speed:Math.hypot(s.vx||0,s.vy||0)},ships};__convoySamples.push(v);return v;};
   const flagshipSpeed=nativeShipDefinitions.movementFor(s).maxSpeed,escortSpeed=Math.min(...ships.map(h=>nativeShipDefinitions.movementFor(s,h,{category:'civilian'}).maxSpeed));if(!(escortSpeed>flagshipSpeed))throw Error('Convoy fixture needs physical closing speed');
   window.__convoyTimer=setInterval(__convoyTake,500);window.nativeSimulationFrame=__convoyFrame;nativeSimulationHost.checkpoint();return {at:nativeSimulation.seconds(s),point,population:s.civilianTraffic.ships.length,ids:__convoyIds,flagshipSpeed,escortSpeed};
  }""")
  try:page.wait_for_function('()=>__convoyTake().ships.every(h=>h.error<80)',timeout=45000)
  except Exception:
   report['failedForm']=page.evaluate('__convoyTake()');report['samples']=page.evaluate('__convoySamples');page.screenshot(path=str(OUT/'failed-form.png'));raise
  report['stages'].append({'stage':'formed','sample':page.evaluate('__convoyTake()')})
  page.locator('#space').focus();page.keyboard.down('ArrowUp');page.wait_for_timeout(14000);page.keyboard.up('ArrowUp')
  report['stages'].append({'stage':'leaving-sol','sample':page.evaluate('__convoyTake()')});page.screenshot(path=str(OUT/'leaving-sol.png'))
  page.evaluate('window.__convoyTurn=__convoy.angle');page.keyboard.down('ArrowUp');page.keyboard.down('ArrowRight');page.wait_for_function('()=>Math.abs(nativeShipMotion.wrap(__convoy.angle-__convoyTurn))>=Math.PI/2',timeout=20000);page.keyboard.up('ArrowRight');page.wait_for_timeout(8000)
  # Collision avoidance can legitimately brake at a single sampled instant.
  # Require real progress from every escort during continued manual flight.
  progress=page.evaluate('__convoyTake()')
  page.wait_for_function('before=>nativeSimulation.seconds(__convoy)>=before.at+3&&before.ships.every(p=>{const h=nativeNpcLives.find(__convoy,p.id);return Math.hypot(h.x-p.x,h.y-p.y)>20;})',arg=progress,timeout=45000)
  page.keyboard.up('ArrowUp')
  moving=page.evaluate('__convoyTake()');report['stages'].append({'stage':'after-turn','sample':moving});assert max(h['distance'] for h in moving['ships'])<1800,moving
  page.keyboard.down('KeyX');page.wait_for_timeout(2500);page.keyboard.up('KeyX')
  try:page.wait_for_function('()=>__convoyTake().ships.every(h=>h.error<100)',timeout=90000)
  except Exception:
   report['failedSettle']=page.evaluate('__convoyTake()');report['samples']=page.evaluate('__convoySamples');raise
  final=page.evaluate('__convoyTake()');report['stages'].append({'stage':'settled','sample':final});assert all(h['engine']==100 for h in final['ships']),final
  assert any(v['region']!=1 for v in page.evaluate('__convoySamples')),report['stages'];assert page.evaluate('__convoy.civilianTraffic.ships.length===nativeCivilianPopulation.total+11')
  page.screenshot(path=str(OUT/'all-eleven.png'));report['samples']=page.evaluate('__convoySamples');report['passed']=not report['errors'];assert report['passed'];browser.close()
finally:
 (OUT/'browser-audit.json').write_text(json.dumps(report,indent=2),encoding='utf8');server.shutdown();print(json.dumps({k:v for k,v in report.items() if k!='samples'}),flush=True)
