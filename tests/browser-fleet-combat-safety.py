"""Explicit fleet fixture, safe firing lanes, a mixed-fleet battle and reload."""
from browser_fixture_support import use_legacy_dev_fixture
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/fleet-combat-safety';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();report={'errors':[]}
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'));use_legacy_dev_fixture(browser);page=browser.new_page(viewport={'width':1440,'height':1000});page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.add_init_script(path=str(ROOT/'html-games/broken-mirror-port/dev-fleet.js'))
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=full');page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('()=>{const t=nativeCivilianTraffic;window.nativeCivilianTraffic={...t,initialize(s,...a){window.__safety=s;return t.initialize(s,...a);}};window.__safetyFrame=nativeSimulationFrame;window.nativeSimulationFrame={...__safetyFrame,run(){}};}')
  page.locator('[data-menu="dev"]').click();page.wait_for_function('()=>!!window.__safety',timeout=120000)
  page.evaluate('nativeDevFleet.start(__safety)');page.wait_for_function('()=>window.__safety?.devFleet?.ships.length===11&&!nativeMenuTransition.snapshot().active',timeout=120000)
  report['starter']=page.evaluate('()=>{const s=__safety;return {population:s.civilianTraffic.ships.length,medical:s.civilianTraffic.ships.filter(h=>nativeShipDefinitions.forEntity(s,h).capabilities.medical).length,ships:s.devFleet.ships.map(id=>{const h=nativeNpcLives.find(s,id);return {id,type:h.shipType,name:nativeShipDefinitions.get(h.shipType).name,owned:h.playerOwned,order:h.fleetOrder.mode};})};}')
  assert report['starter']['population']==840 and report['starter']['medical']==70;assert len({h['type'] for h in report['starter']['ships']})==11
  page.evaluate('nativeShipInventory.open({page:"fleet"})');page.wait_for_timeout(2000);page.screenshot(path=str(OUT/'dev-starting-fleet.png'));page.locator('.inventory-close').click()
  report['firingLane']=page.evaluate("""()=>{
   const s=__safety,ships=s.devFleet.ships.map(id=>nativeNpcLives.find(s,id)),a=ships[0],b=ships[1],enemy=s.civilianTraffic.ships.find(h=>!h.playerOwned&&!h.scriptedDemo&&!h.journey&&!nativeShipDefinitions.forEntity(s,h).capabilities.medical&&nativeShipDefinitions.forEntity(s,h).hull>=400);
   window.__safetyEnemy=enemy.id;window.__safetyIds=ships.map(h=>h.id);const earth=nativeSystemHub.sol.find(h=>h.id===3);Object.assign(s,{x:11000-earth.x,y:-16400-earth.y,angle:0,landed:false});nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);
   for(const [i,h]of ships.entries()){nativeNpcLives.interrupt(s,h,'Battle fixture');for(const k of ['task','localLeg','navigationRequest','retaliationId','retaliationTargetId','disputeId','factionResponse','combatInterruption'])delete h[k];const d=nativeShipDefinitions.forEntity(s,h);Object.assign(h,{system:1,x:12000-Math.floor(i/3)*300,y:-16000+(i%3-1)*300,phase:'holding',hull:d.hull,shields:d.shields,heading:0});nativeShipMotion.stop(h);nativeWeaponLoadout.refit(s,[1,15],{holder:h});}
   nativeNpcLives.interrupt(s,enemy,'Battle fixture');for(const k of ['task','localLeg','journey','navigationRequest','retaliationId','disputeId','combatInterruption'])delete enemy[k];const d=nativeShipDefinitions.forEntity(s,enemy);Object.assign(enemy,{system:1,x:12700,y:-16000,phase:'holding',hull:d.hull,shields:d.shields,ownerGovernmentId:45,scriptedDemo:'fleet-combat-audit',retaliationTargetId:'player'});nativeShipMotion.stop(enemy);
   a.x=12000;a.y=-16000;b.x=12300;b.y=-16000;nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);
   const actor=nativeShipDefinitions.describe(s,a,{category:'civilian'}),target=nativeShipDefinitions.describe(s,enemy,{category:'civilian'}),items=nativeWeaponLoadout.equipped(s,a),before=items.map(v=>v.instance.readyAt),blocked=nativeCombatShots.fireFor({state:s,shooter:actor,target});
   if(blocked.reason!=='friendly-line'||JSON.stringify(before)!==JSON.stringify(items.map(v=>v.instance.readyAt)))throw Error('Unsafe lane was not held');
   b.y-=600;nativeShipSystems.refreshShip(s,b,'civilian');const own=nativeCombatShots.fireFor({state:s,shooter:actor,target:nativeShipDefinitions.describe(s,b,{category:'civilian'})});if(own.reason!=='friendly-target')throw Error('Fleet target accepted');
   window.__safetyHits=[];const systems=nativeShipSystems;window.nativeShipSystems={...systems,applyHit(state,result,event,source){const r=systems.applyHit(state,result,event,source);if(state===__safety)__safetyHits.push({source:source.id,target:result.target?.id,ownedSource:!!event.sourcePlayerOwned,ownedTarget:!!result.target?.entity?.playerOwned});return r;}};
   window.__safetySamples=[];window.__safetyTake=()=>{const s=__safety;const v={at:nativeSimulation.seconds(s),ships:__safetyIds.map(id=>{const h=nativeNpcLives.find(s,id),speed=Math.hypot(h.vx||0,h.vy||0);return {id,type:h.shipType,hull:h.hull,engine:nativeShipDefinitions.forEntity(s,h).engineCondition,target:h.retaliationTargetId,phase:h.phase,speed,forward:h.vx*Math.cos(h.heading)+h.vy*Math.sin(h.heading)};})};__safetySamples.push(v);return v;};
   const order=nativeFleetMissions.assign(s,__safetyIds,'protect',1,()=>nativeSaveStorage.write(s));if(!order.ok)throw Error(order.error);window.__safetyTimer=setInterval(__safetyTake,100);window.nativeSimulationFrame=__safetyFrame;nativeSimulationHost.checkpoint();return {held:blocked.reason,rejectedOwnTarget:own.reason,enemy:enemy.id,initialEnemyHull:enemy.hull,initialEnemyShields:enemy.shields};
  }""")
  page.wait_for_function('()=>__safetyHits.some(h=>h.ownedSource&&h.target===__safetyEnemy)',timeout=90000);page.wait_for_timeout(10000)
  report['battle']=page.evaluate('()=>({sample:__safetyTake(),hits:__safetyHits,samples:__safetySamples})');ids=set(h['id'] for h in report['starter']['ships']);assert all(h.get('target') not in ids for v in report['battle']['samples'] for h in v['ships']),report['battle'];assert not any(h['ownedSource'] and h['ownedTarget'] for h in report['battle']['hits']),report['battle'];assert not any(h['speed']>40 and h['forward']< -10 for v in report['battle']['samples'] for h in v['ships']),report['battle'];page.screenshot(path=str(OUT/'mixed-fleet-battle.png'))
  page.evaluate('()=>{nativeFleetMissions.assign(__safety,__safetyIds,"follow",null,()=>nativeSaveStorage.write(__safety));}');page.wait_for_timeout(3000)
  report['save']=page.evaluate('()=>{const r=nativeSaveStorage.write(__safety);if(!r.ok)throw Error(r.error);return {ids:__safetyIds,types:__safetyIds.map(id=>nativeNpcLives.find(__safety,id).shipType),population:__safety.civilianTraffic.ships.length};}');page.reload()
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000);page.evaluate('()=>{const t=nativeCivilianTraffic;window.nativeCivilianTraffic={...t,initialize(s,...a){window.__safety=s;return t.initialize(s,...a);}};}');page.evaluate('resumeNativeGame("dev")');page.wait_for_function('()=>window.__safety?.devFleet?.ships.length===11',timeout=120000)
  report['reload']=page.evaluate('()=>({ids:__safety.devFleet.ships,population:__safety.civilianTraffic.ships.length,types:__safety.devFleet.ships.map(id=>nativeNpcLives.find(__safety,id).shipType)})');assert report['reload']==report['save'];assert not report['errors'],report['errors'];report['passed']=True;browser.close()
finally:
 (OUT/'browser-audit.json').write_text(json.dumps(report,indent=2),encoding='utf8');server.shutdown();print(json.dumps({k:v for k,v in report.items() if k!='battle'}),flush=True)
