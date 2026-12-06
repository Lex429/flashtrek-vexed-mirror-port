"""Live RAF, full saved population, combat/contact transitions and survivor UI."""
from browser_fixture_support import use_legacy_dev_fixture
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/prometheus-robustness';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'passed':False,'errors':[],'cases':[]};page=None
observe="""()=>{const owner=nativeCombatShots;window.nativeCombatShots={...owner,restore(s,...args){window.__robust=s;return owner.restore(s,...args);}};}"""
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
  use_legacy_dev_fixture(browser)
  page=browser.new_page(viewport={'width':1440,'height':1000})
  page.on('pageerror',lambda error:report['errors'].append(str(error)))
  def wait_live(*args,**kwargs):
   try:return page.wait_for_function(*args,**kwargs)
   except Exception:
    report['failureState']=page.evaluate('''()=>({mode:window.__robust?.prometheus?.mode,hull:window.__robust?.hull,phase:window.__robust?.phase,group:window.__robust?.prometheus,asteroids:window.nativeAsteroidMotion?.snapshot(),contacts:window.__robust&&window.nativeShipTraffic?.snapshot(__robust),audit:window.__robustAudit})''')
    page.screenshot(path=str(OUT/'failure.png'));raise
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  wait_live('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate(observe);page.locator('[data-menu="dev"]').click()
  wait_live('()=>!!window.__robust&&!nativeMenuTransition.snapshot().active',timeout=120000)
  page.evaluate("""async()=>{
   const s=__robust;if(!nativeShipEquipment.changeHull(s,37).ok)throw Error('Prometheus unavailable');nativeWeaponLoadout.refit(s,[1,10,15,15]);
   nativeShipMotion.stop(s);Object.assign(s,{devMode:false,system:1,x:5000,y:-5000,angle:0,vx:0,vy:0,speed:0,landed:false,phase:'flight',localCruise:null,arrivalApproach:null,pendingTransit:null,shipyardDock:null});
   const d=nativeShipDefinitions.forEntity(s);s.hull=d.hull;s.shields=d.shields;nativeShipRepairs.setRepairMode(s,'manual');nativeManualFlight.initializeRegion(s);nativeShipSystems.invalidate(s);
   await nativeShipEffects.prepare(37,'player');await nativePrometheus.preload(s);window.__robustBase=JSON.parse(JSON.stringify(s));
   window.__robustAudit={shots:[],friendlyDamage:[],enemyHits:0};const shots=nativeCombatShots,damage=nativeShipDamage;
   window.nativeCombatShots={...shots,fireFor(options){const r=shots.fireFor(options);if(r.ok)__robustAudit.shots.push({source:r.event.sourceId,target:r.event.targetId,at:nativeSimulation.seconds(options.state)});return r;}};
   window.nativeShipDamage={...damage,apply(target,amount,impact,...args){const r=damage.apply(target,amount,impact,...args);if(r.amount>0&&impact?.sourceId!=null){if(nativePrometheus.friendly({id:impact.sourceId},target))__robustAudit.friendlyDamage.push({source:impact.sourceId,target:target.id,amount:r.amount});else __robustAudit.enemyHits++;}return r;}};
   window.__resetRobust=async()=>{resumeNativeGame('normal',JSON.parse(JSON.stringify(__robustBase)));await nativePrometheus.preload(__robust);nativePrometheus.updateUi(__robust,true);};
   window.__seedWar=()=>{
    const s=__robust,at=nativeSimulation.seconds(s),crew=s.civilianTraffic.ships.filter(e=>e.hull>0&&e.role!=='medical'&&nativeShipDefinitions.get(e.shipType).capabilities.armed!==false&&nativeShipDefinitions.get(e.shipType).hull>=200).slice(0,10);
    if(crew.length!==10)throw Error('Need ten existing armed crews');
    for(const [i,e]of crew.entries()){
     nativeNpcLives.interrupt(s,e,'Live Prometheus regression');nativeShipMotion.stop(e);for(const key of ['journey','localLeg','lifeLeg','combatInterruption','combatReturn','disputeId','retaliationId','factionResponse'])delete e[key];
     const angle=i*Math.PI*2/crew.length,radius=300+(i%3)*100;Object.assign(e,{system:s.system,x:s.x+Math.cos(angle)*radius,y:s.y+Math.sin(angle)*radius,heading:angle+Math.PI,phase:'cruise',ownerGovernmentId:i%2?2:3,npcRole:'faction',factionDutySystem:s.system,retaliationUntil:at+600});
     const d=nativeShipDefinitions.forEntity(s,e,{category:'civilian'});e.hull=d.hull;e.shields=d.shields;e.vx=Math.cos(e.heading)*100;e.vy=Math.sin(e.heading)*100;e.speed=100;
    }
    nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidateShips(s);
    for(const [i,e]of crew.entries()){const source=i===0?'player':crew[i%2?i+1<crew.length?i+1:i-1:i-1].id;nativeCivilianTraffic.hit(s,e.id,.01,{kind:'beam',sourceId:source,source:source==='player'?'player':'ai',sourceGovernmentId:i%2?3:2});}
    window.__warIds=crew.map(e=>e.id);return {crews:crew.length,population:s.civilianTraffic.ships.length};
   };
   window.__ramSection=()=>{
    const s=__robust,e=s.prometheus.sections.find(e=>e.hull>0);if(!e)throw Error('No returning hull to collide');
    const d=nativeShipDefinitions.describe(s,e,{category:'prometheus'}),rammer=nativeNpcLives.find(s,__warIds[1]),other=nativeShipDefinitions.describe(s,rammer,{category:'civilian'});
    const offset=Math.max(1,Math.min(d.hullRadii.rx,d.hullRadii.ry,other.hullRadii.rx,other.hullRadii.ry)*.25);
    nativeShipSystems.applyContact(s,other,{x:e.x+offset,y:e.y,heading:Math.PI,angularVelocity:0,vx:-220,vy:0});rammer.previousX=rammer.x;rammer.previousY=rammer.y;
    return {id:e.id,at:nativeSimulation.seconds(s)};
   };
   window.__rockSection=()=>{
    const s=__robust,e=s.prometheus.sections.find(e=>e.hull>0),d=nativeShipDefinitions.describe(s,e,{category:'prometheus'}),rock=nativeSolAsteroids.forSystem(s.system)[0];
    nativeAsteroidMotion.applyContact(s,rock,{x:e.x+(d.hullRadii.rx+rock.size*.43)*.65,y:e.y,angle:0,vx:-160,vy:0,spin:.1});return {id:e.id,rock:rock.slotId,at:nativeSimulation.seconds(s)};
   };
  }""")
  print('Live game ready; full population retained',flush=True)
  # All movement, combat, rocks and contacts below run in the ordinary host.
  page.evaluate('__resetRobust()');report['war']=page.evaluate('__seedWar()')
  assert report['war']['population']==840
  page.locator('#space').focus();page.keyboard.down('w');page.keyboard.down('d')
  wait_live('()=>__robust.speed>100',timeout=30000)
  page.locator('#multiVectorBtn').click();wait_live('()=>__robust.prometheus?.mode==="separating"')
  collision=page.evaluate('__rockSection()')
  wait_live('c=>nativeAsteroidMotion.snapshot().contacts.some(e=>(e.category==="player"||e.category==="prometheus")&&e.rockId===c.rock&&e.at>=c.at)',arg=collision,timeout=30000)
  report['asteroidContact']=page.evaluate('c=>nativeAsteroidMotion.snapshot().contacts.find(e=>(e.category==="player"||e.category==="prometheus")&&e.rockId===c.rock&&e.at>=c.at)',collision)
  page.screenshot(path=str(OUT/'separating-under-fire.png'))
  wait_live('()=>__robust.prometheus?.mode==="deployed"',timeout=120000)
  wait_live('()=>__robustAudit.shots.filter(e=>e.source!=="player"&&!String(e.source).startsWith("prometheus:")).length>=10',timeout=60000)
  page.keyboard.press('v');wait_live('()=>__robust.prometheus?.mode==="recalling"')
  ram=page.evaluate('__ramSection()')
  wait_live('r=>nativeShipTraffic.snapshot(__robust).contacts.some(e=>e.at>=r.at&&(e.a.includes(r.id)||e.b.includes(r.id)))',arg=ram,timeout=30000)
  page.screenshot(path=str(OUT/'recall-with-ship-contact.png'))
  wait_live('()=>__robust.prometheus?.mode==="joined"',timeout=180000)
  page.keyboard.up('w');page.keyboard.up('d')
  war=page.evaluate("""()=>({mode:__robust.prometheus.mode,lost:__robust.prometheus.lost,hull:__robust.hull,shots:__robustAudit.shots.length,enemyHits:__robustAudit.enemyHits,friendlyDamage:__robustAudit.friendlyDamage,population:__robust.civilianTraffic.ships.length})""")
  assert war['hull']>0 and war['lost']==0 and not war['friendlyDamage'] and war['population']==840,war
  report['cases'].append({'case':'moving battle, asteroid strike, ship contact and rejoin',**war})
  page.screenshot(path=str(OUT/'rejoined-after-war.png'));print(json.dumps(report['cases'][-1]),flush=True)
  # A distant return uses real elapsed host time, and reloads during the approach.
  page.evaluate('__resetRobust()');page.locator('#multiVectorBtn').click()
  wait_live('()=>__robust.prometheus?.mode==="deployed"',timeout=60000)
  page.evaluate("""()=>{const s=__robust;for(const [i,e]of s.prometheus.sections.entries())Object.assign(e,{x:s.x+(i?1:-1)*1800,y:s.y+700,previousX:s.x+(i?1:-1)*1800,previousY:s.y+700,vx:0,vy:0,speed:0});nativeShipSystems.invalidateShips(s);}""")
  page.keyboard.press('v');wait_live('()=>__robust.prometheus.mode==="recalling"')
  before=page.evaluate("""()=>{const s=__robust,result=nativeSaveStorage.write(s);if(!result.ok)throw Error(result.error);return {hull:s.hull+s.prometheus.sections.reduce((n,e)=>n+e.hull,0),ids:Object.keys(s.shipEquipment.instances).sort()};}""")
  page.reload();wait_live('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate(observe);page.locator('[data-menu="continue"]').click()
  wait_live('()=>window.__robust?.prometheus?.mode==="joined"',timeout=180000)
  restored=page.evaluate('()=>({hull:__robust.hull,ids:Object.keys(__robust.shipEquipment.instances).sort(),population:__robust.civilianTraffic.ships.length})')
  assert abs(restored['hull']-before['hull'])<1e-6 and restored['ids']==before['ids'] and restored['population']==840,(before,restored)
  report['cases'].append({'case':'distant live approach and actual Continue reload',**restored})
  print('Distant approach and Continue passed',flush=True)
  # Survivor combinations use actual damage and normal RAF completion, never a
  # replacement integrator or manually advanced clock.
  for survivors in [[3701,3702],[3701,3703],[3702,3703],[3701],[3702],[3703]]:
   page.evaluate('base=>resumeNativeGame("normal",base)',page.evaluate('()=>{const s=__robust;const clean=JSON.parse(JSON.stringify(s));delete clean.prometheus;delete clean.prometheusLoadouts;nativeShipMotion.stop(clean);const d=nativeShipDefinitions.get(37);clean.hull=d.hull;clean.shields=d.shields;clean.phase="flight";clean.shipType=37;return clean;}'))
   wait_live('()=>nativePrometheus.allowed(__robust).ok',timeout=30000)
   page.locator('#multiVectorBtn').click();wait_live('()=>__robust.prometheus?.mode==="deployed"',timeout=60000)
   page.evaluate("""survivors=>{const s=__robust;for(const e of s.prometheus.sections.slice())if(!survivors.includes(e.shipType))nativeShipSystems.applyDamage(s,nativeShipDefinitions.describe(s,e,{category:'prometheus'}),10000,{kind:'beam',sourceId:'enemy-test'});if(!survivors.includes(3702))nativePlayerCombat.hit(s,10000,{kind:'beam',sourceId:'enemy-test'});}""",survivors)
   if len(survivors)>1:page.keyboard.press('v')
   wait_live('()=>__robust.prometheus?.mode==="joined"',timeout=120000)
   result=page.evaluate('()=>({parts:__robust.prometheus.assembly.parts.filter(p=>p.build>0).map(p=>p.type),buttonHidden:document.querySelector("#multiVectorBtn").hidden,hull:__robust.hull,population:__robust.civilianTraffic.ships.length})')
   assert result['parts']==survivors and result['hull']>0 and result['population']==840,(survivors,result)
   if len(survivors)==1:
    assert result['buttonHidden'],result
    assert not page.locator('#multiVectorBtn').is_visible(),result
    page.keyboard.press('v')
    assert page.evaluate('()=>__robust.prometheus.mode==="joined"&&document.querySelector("#multiVectorBtn").hidden'),result
   report['cases'].append({'case':'surviving sections','expected':survivors,**result})
   page.screenshot(path=str(OUT/('survivors-'+'-'.join(map(str,survivors))+'.png')))
   print(json.dumps(report['cases'][-1]),flush=True)
  assert not report['errors'],report['errors'];report['passed']=True;browser.close()
finally:
 if page and not report['passed']:
  try:
   report['failureState']=page.evaluate('()=>({mode:window.__robust?.prometheus?.mode,hull:window.__robust?.hull,phase:window.__robust?.phase,group:window.__robust?.prometheus,audit:window.__robustAudit})')
   page.screenshot(path=str(OUT/'failure.png'))
  except Exception:pass
 (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8');server.shutdown();server.server_close()
print(json.dumps(report),flush=True)
