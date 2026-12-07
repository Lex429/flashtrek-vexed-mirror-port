"""Real B hold/release, shared flight, ghost rendering, physical absence and recovery."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/controlled-phase';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();errors=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(60000);page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
  url=f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html'
  page.goto(url,wait_until='domcontentloaded',timeout=120000);page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.locator('[data-menu="dev"]').click();page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length>0&&nativeSporeDissolve.snapshot().prepared>0',timeout=120000)
  page.evaluate('''()=>{
   const s=window.__phaseState=nativeNpcDev.getState();window.__phaseFixture=true;
   const traffic=nativeCivilianTraffic.advance;nativeCivilianTraffic.advance=(state,dt)=>__phaseFixture?undefined:traffic(state,dt);
   const sol=nativeSolTraffic;window.nativeSolTraffic={...sol,reconcile:(...a)=>__phaseFixture?{moved:0}:sol.reconcile(...a),permits:(...a)=>__phaseFixture||sol.permits(...a)};
   Object.assign(s,{x:100000,y:100000,angle:0,speed:0,vx:0,vy:0,phase:'flight',landed:false,localCruise:null,arrivalApproach:null,antimatter:80});
   for(const key of ['sporeDrive','motionKick','motionSpin','motionFlow','motionDrift','motionActuation'])delete s[key];
   const p=nativeShipDefinitions.describe(s),enemy={id:98971,name:'Phase test attacker',shipType:47,system:1,homeSystem:1,stationSystem:1,port:3,x:p.x+400,y:p.y,heading:Math.PI,
    speed:0,vx:0,vy:0,hull:10000,shields:10000,phase:'cruise',scriptedDemo:'controlled-phase',cargo:null,credits:5000,oreHold:0};
   s.civilianTraffic.ships=[enemy];s.civilianTraffic.disputes=[];s.civilianTraffic.retaliations=[];s.solEconomy.freighters=[];
   s.minedAsteroids=nativeSolAsteroids.nearby(1,p,4500).map(r=>r.slotId);nativeShipSystems.invalidate(s);
   nativeSolEconomy.clearTarget();nativeAsteroidCombat.deselect();nativeCivilianTraffic.select(enemy.id);window.__phaseEnemy=enemy;
   window.__phaseSnapshot=()=>{const s=__phaseState,p=nativeShipDefinitions.describe(s);return {active:nativeSporeDrive.active(s),x:p.x,y:p.y,heading:p.heading,speed:p.speed,vx:p.vx,vy:p.vy,
    hull:s.hull,shields:s.shields,fuel:s.antimatter,physical:!!nativeShipSystems.resolve(s,'player'),alpha:nativeSporeJumpView.appearance(s).alpha??1,
    hud:document.querySelector('.vitals-drive').dataset.state,sequence:s.sporeDrive?.sequence,readyAt:s.sporeDrive?.readyAt,at:nativeSimulation.seconds(s)};};
   const visual=nativeSporeDissolve;window.__ghostFrames=[];window.nativeSporeDissolve={...visual,draw(ctx,asset,view){if(nativeSporeDrive.active(s))__ghostFrames.push({alpha:view.alpha,x:view.x,y:view.y});return visual.draw(ctx,asset,view);}};
   const drive=nativeSporeDrive;window.__phaseReleases=[];window.nativeSporeDrive={...drive,beginPhase(state){
    // Admit the real incoming missile on the actual B key edge, before phase
    // starts. Browser round trips must not let it hit before the key is sent.
    if(!window.__phaseIncoming){const fired=nativeCombatShots.fireFor({state:s,shooter:nativeShipDefinitions.describe(s,enemy,{category:'civilian'}),target:nativeShipDefinitions.describe(s)});if(!fired.ok)throw Error(fired.error);window.__phaseIncoming=fired.event;}
    return drive.beginPhase(state);
   },endPhase(state){const before=__phaseSnapshot(),result=drive.endPhase(state);__phaseReleases.push({before,result,after:__phaseSnapshot()});return result;}};
   window.__phaseReady=()=>{nativeCombatShots.reset();nativeSimulation.advance(s,3.05);nativeShipMotion.stop(s);};
   const model=VexedMirrorWeapons.find(w=>w.damage>0&&nativeCombatShots.weaponVisual(w).kind==='torpedo');enemy.weapons=[model.id];nativeWeaponLoadout.ensure(s,enemy,[model.id]);
  }''')
  page.locator('#space').focus();before=page.evaluate('__phaseSnapshot()');equipment=page.evaluate('Object.keys(__phaseState.shipEquipment.instances).sort()')
  page.keyboard.down('b');page.keyboard.down('b');page.wait_for_function('()=>nativeSporeDrive.active(__phaseState)&&document.querySelector(".vitals-drive").dataset.state==="phased"')
  entered=page.evaluate('__phaseSnapshot()');assert entered['fuel']==before['fuel']-4 and not entered['physical'] and entered['alpha']==0,entered
  page.keyboard.down('w');page.wait_for_function('()=>nativeShipDefinitions.describe(__phaseState).x>__phaseEnemy.x+100')
  page.keyboard.up('w');page.keyboard.down('a');page.wait_for_function('()=>__phaseState.angle<-.3');page.keyboard.up('a')
  ghost=page.evaluate('({state:__phaseSnapshot(),frames:__ghostFrames.slice(-4),incoming:{lockBroken:__phaseIncoming.lockBroken,hit:__phaseIncoming.hitTargetId},enemy:{x:__phaseEnemy.x,y:__phaseEnemy.y}})')
  assert ghost['state']['x']>before['x']+500 and ghost['state']['heading']<-.3,ghost
  assert ghost['state']['hull']==before['hull'] and ghost['state']['shields']==before['shields'] and ghost['incoming']['lockBroken'] and ghost['incoming'].get('hit')!='player',ghost
  assert ghost['frames'] and all(f['alpha']==.26 for f in ghost['frames']),ghost
  assert ghost['enemy']['x']==before['x']+400 and ghost['enemy']['y']==before['y'],ghost
  page.screenshot(path=str(OUT/'controlled-ghost.png'));page.keyboard.up('b')
  released=page.evaluate('__phaseReleases.at(-1)');assert released['result']['ok'] and not released['after']['active'] and released['after']['physical'],released
  assert released['after']['x']==released['result']['to']['x'] and released['after']['y']==released['result']['to']['y'],released
  assert released['after']['fuel']==entered['fuel'] and released['after']['readyAt']>released['after']['at'],released
  page.wait_for_timeout(280);page.screenshot(path=str(OUT/'materializing.png'))
  # Releasing inside a real other hull finds clear arrival space.
  page.evaluate('__phaseReady()');page.keyboard.down('b');page.wait_for_function('()=>nativeSporeDrive.active(__phaseState)')
  page.evaluate('nativeShipSystems.relocate(__phaseState,__phaseState,"player",__phaseEnemy,{heading:0})');page.keyboard.up('b')
  clearance=page.evaluate('__phaseReleases.at(-1)');assert clearance['result']['adjusted'] and clearance['after']['physical'],clearance
  # Menus and focus loss settle the held state even if keyup is later swallowed.
  interruptions=[]
  for action in ['inventory','pause','blur']:
   page.evaluate('__phaseReady()');page.locator('#space').focus();page.keyboard.down('b');page.wait_for_function('()=>nativeSporeDrive.active(__phaseState)')
   if action=='inventory':page.keyboard.press('i');page.wait_for_function('()=>nativeShipInventory.active')
   elif action=='pause':page.evaluate('nativePause.open()');page.wait_for_function('()=>nativePause.active')
   else:page.evaluate('dispatchEvent(new Event("blur"))')
   settled=page.evaluate('__phaseSnapshot()');assert not settled['active'] and settled['physical'],(action,settled);interruptions.append(action);page.keyboard.up('b')
   if action=='inventory':page.keyboard.press('i');page.wait_for_function('()=>!nativeShipInventory.active')
   elif action=='pause':page.evaluate('nativePause.close()')
   else:page.evaluate('dispatchEvent(new Event("focus"))')
  page.evaluate('__phaseReady()');page.locator('#space').focus();page.keyboard.down('b');page.wait_for_function('()=>nativeSporeDrive.active(__phaseState)')
  saved=page.evaluate('''()=>{if(!nativeSaveStorage.write(__phaseState).ok)throw Error('Held save failed');return nativeSaveStorage.read('dev');}''');assert saved['sporeDrive']['phase']
  page.reload(wait_until='domcontentloaded');page.keyboard.up('b');page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('''saved=>{if(!nativeSaveStorage.write(saved).ok)throw Error('Crash fixture restore failed');resumeNativeGame('dev');}''',saved)
  page.wait_for_function('()=>nativeNpcDev.getState()&&!nativeSporeDrive.active(nativeNpcDev.getState())')
  restored=page.evaluate('''()=>{const s=nativeNpcDev.getState();return {active:nativeSporeDrive.active(s),physical:!!nativeShipSystems.resolve(s,'player'),readyAt:s.sporeDrive.readyAt,at:nativeSimulation.seconds(s),equipment:Object.keys(s.shipEquipment.instances).sort(),hull:s.hull,shields:s.shields};}''')
  assert restored['physical'] and restored['readyAt']>restored['at'] and restored['equipment']==equipment,restored
  assert not errors,errors
  report={'passed':True,'before':before,'entered':entered,'ghost':ghost,'release':released,'obstructedRelease':clearance,'interruptions':interruptions,'restored':restored,'errors':errors}
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps({'passed':True,'ghostSteering':True,'noPhysicalPlayerWhileHeld':True,'incomingShotMissed':True,'clearArrival':True,'interruptions':interruptions,'saveRecovery':True,'equipmentPreserved':True,'errors':errors}));browser.close()
finally:server.shutdown();server.server_close()
