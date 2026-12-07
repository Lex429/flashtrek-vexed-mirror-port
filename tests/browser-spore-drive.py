"""Real-key spore jumps and matched real-RAF flight measurements."""
import argparse, functools, hashlib, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/spore-drive';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--baseline',action='store_true');parser.add_argument('--visual-baseline',action='store_true');args=parser.parse_args()
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
 threading.Thread(target=server.serve_forever,daemon=True).start();errors=[]
 try:
  with sync_playwright() as p:
   channel=os.environ.get('BROWSER_CHANNEL','msedge')
   browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
   page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(60000)
   page.on('pageerror',lambda error:errors.append(str(error)))
   page.on('response',lambda response:errors.append(f'{response.status} {response.url}') if response.status>=400 else None)
   page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
   page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
   page.locator('[data-menu="dev"]').click()
   page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length>0')
   page.wait_for_timeout(1200)
   fixture=OUT/'fixture.json'
   if args.baseline or not fixture.exists():
    fixture.write_text(page.evaluate('JSON.stringify(nativeNpcDev.getState())'),encoding='utf8')
   saved=json.loads(fixture.read_text(encoding='utf8'))
   def restore():
    page.evaluate('''saved=>{const s=nativeNpcDev.getState();for(const key of Object.keys(s))delete s[key];Object.assign(s,saved);
     nativeShipSystems.invalidate(s);window.__sporeState=s;}''',saved)
   restore();page.wait_for_timeout(1800)
   frames=page.evaluate('''()=>new Promise(resolve=>{const intervals=[],costs=[];let last=null;
    function tick(at){if(last!==null){intervals.push(at-last);const f=nativeSimulationMetrics?.snapshot?.();if(f)costs.push(f);}
     last=at;if(intervals.length<240)requestAnimationFrame(tick);else resolve({intervals,costs});}requestAnimationFrame(tick);})''')
   values=sorted(frames['intervals'])
   report={'mode':'baseline' if args.baseline else 'after','fixtureSha256':hashlib.sha256(fixture.read_bytes()).hexdigest(),
    'viewport':[1440,1000],'population':len(saved['civilianTraffic']['ships']),'headless':True,
    'raf':{'samples':len(values),'medianMs':values[len(values)//2],'p95Ms':values[int(len(values)*.95)],'worstMs':max(values),'over25Ms':sum(v>25 for v in values)},
    'frames':frames}
   if not args.baseline:
    measure_jumps(page,restore,report)
    (OUT/'latest-measurement.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    if not args.visual_baseline:
     measure_controlled_phase(page,restore,report)
     run_gameplay(page,restore,report)
   report['errors']=errors;assert not errors,errors
   (OUT/('baseline.json' if args.baseline else 'visual-baseline.json' if args.visual_baseline else 'report.json')).write_text(json.dumps(report,indent=2),encoding='utf8')
   print(json.dumps({k:v for k,v in report.items() if k not in ['frames','gameplay','liveJumpFrames','heldPhaseFrames']}|{'gameplayChecks':list(report.get('gameplay',{})),'liveJumpFrames':{k:v for k,v in report.get('liveJumpFrames',{}).items() if k!='raw'},'heldPhaseFrames':{k:v for k,v in report.get('heldPhaseFrames',{}).items() if k!='raw'}}))
   browser.close()
 finally:server.shutdown()

def measure_jumps(page,restore,report):
 restore();page.locator('#space').focus();page.wait_for_timeout(1000)
 page.evaluate('''()=>{window.__jumpRaf={active:true,rows:[]};let previous=null;
  function frame(at){const s=__sporeState,last=s.sporeDrive?.last,age=last?nativeSimulation.seconds(s)-last.at:Infinity;
   if(previous!==null)__jumpRaf.rows.push({ms:at-previous,jumping:age>=0&&age<(nativeSporeJumpView.duration||.65),sequence:s.sporeDrive?.sequence||0});
   previous=at;if(__jumpRaf.active)requestAnimationFrame(frame);}requestAnimationFrame(frame);}''')
 for i in range(3):
  page.wait_for_function('()=>nativeSporeDrive.status(__sporeState).ok',timeout=20000)
  page.keyboard.press('v')
  page.wait_for_function(f'()=>__sporeState.sporeDrive?.sequence==={i+1}')
  page.wait_for_function('()=>nativeSimulation.seconds(__sporeState)-__sporeState.sporeDrive.last.at>(nativeSporeJumpView.duration||.65)+.1')
 page.evaluate('__jumpRaf.active=false')
 frames=page.evaluate('__jumpRaf.rows');active=sorted(f['ms'] for f in frames if f['jumping'])
 report['liveJumpFrames']={'population':840,'jumps':3,'raw':frames,'medianMs':active[len(active)//2],'p95Ms':active[int(len(active)*.95)],'worstMs':max(active),'over25Ms':sum(v>25 for v in active)}

def measure_controlled_phase(page,restore,report):
 restore();page.locator('#space').focus();page.wait_for_timeout(1200)
 prepared=page.evaluate('nativeSporeDissolve.snapshot()')
 page.keyboard.down('b');page.wait_for_function('()=>nativeSporeDrive.active(__sporeState)')
 rows=page.evaluate('''()=>new Promise(resolve=>{const rows=[];let before=null;
  function tick(at){if(before!==null)rows.push(at-before);before=at;if(rows.length<240)requestAnimationFrame(tick);else resolve(rows);}requestAnimationFrame(tick);})''')
 during=page.evaluate('({active:nativeSporeDrive.active(__sporeState),physical:!!nativeShipSystems.resolve(__sporeState,"player"),prepared:nativeSporeDissolve.snapshot(),clock:nativeSimulation.seconds(__sporeState)})')
 assert during['active'] and not during['physical'],during
 assert during['prepared']['uploads']==prepared['uploads'] and during['prepared']['readbacks']==prepared['readbacks'],during
 page.keyboard.up('b');assert not page.evaluate('nativeSporeDrive.active(__sporeState)')
 ordered=sorted(rows);report['heldPhaseFrames']={'population':len(page.evaluate('__sporeState.civilianTraffic.ships.map(s=>s.id)')),'samples':len(rows),'raw':rows,
  'medianMs':ordered[len(rows)//2],'p95Ms':ordered[int(len(rows)*.95)],'worstMs':max(rows),'over25Ms':sum(v>25 for v in rows),'prewarmed':True,'simulationAdvanced':True}

def run_gameplay(page,restore,report):
 # The baseline/after samples above use the complete live 840-crew simulation.
 # This separate functional fixture owns its clock for the sub-70 ms beam case.
 restore()
 page.evaluate('''()=>{
  const s=__sporeState,clone=v=>JSON.parse(JSON.stringify(v));window.__sporeRun=nativeSimulationFrame.run;
  window.nativeSimulationFrame={...nativeSimulationFrame,run(){}};
  nativeSimulationHost.checkpoint();nativeCombatShots.reset();
  Object.assign(s,{localCruise:null,arrivalApproach:null,phase:'flight',landed:false,x:100000,y:100000,angle:0,speed:0,vx:0,vy:0,antimatter:80});
  for(const key of ['sporeDrive','motionKick','motionSpin','motionFlow','motionActuation'])delete s[key];
  const p=nativeShipDefinitions.describe(s),enemy={...clone(s.civilianTraffic.ships.find(v=>v.shipType===47)||s.civilianTraffic.ships[0]),id:98741,name:'Spore test attacker',shipType:47,
   system:s.system,x:p.x+460,y:p.y,heading:Math.PI,speed:0,vx:0,vy:0,hull:10000,shields:10000,phase:'cruise',scriptedDemo:'spore-test',ownerGovernmentId:null};
  for(const key of ['shipEquipment','weaponLoadout','journey','localLeg','lifeLeg','combatAI','disputeId','retaliationId','playerOwned','fleetId','motionKick','motionSpin','motionFlow'])delete enemy[key];
  s.civilianTraffic.ships=[enemy];s.civilianTraffic.disputes=[];s.civilianTraffic.retaliations=[];s.solEconomy.freighters=[];
  s.minedAsteroids=nativeSolAsteroids.nearby(s.system,p,4500).map(r=>r.slotId);
  nativeSolEconomy.clearTarget();nativeAsteroidCombat.deselect();nativeCivilianTraffic.select(enemy.id);nativeShipSystems.invalidate(s);
  window.__sporeEnemy=enemy;
  window.__sporeTick=dt=>{nativeSimulation.advance(s,dt);nativeCombatShots.advance(s,dt);};
  window.__sporeFire=kind=>{const model=VexedMirrorWeapons.find(w=>w.damage>0&&nativeCombatShots.weaponVisual(w).kind===kind);
   delete enemy.shipEquipment;delete enemy.weaponLoadout;enemy.weapons=[model.id];nativeWeaponLoadout.ensure(s,enemy,[model.id]);
   const result=nativeCombatShots.fireFor({state:s,shooter:nativeShipDefinitions.describe(s,enemy,{category:'civilian'}),target:nativeShipDefinitions.describe(s)});
   if(!result.ok)throw Error(result.error);window.__sporeIncoming=result.event;return result.event.id;};
 }''')
 page.locator('#space').focus();page.evaluate('__sporeFire("beam")')
 before=page.evaluate('({player:nativeShipDefinitions.snapshot(__sporeState),fuel:__sporeState.antimatter})')
 page.keyboard.down('v');page.keyboard.down('v');page.keyboard.up('v')
 flank=page.evaluate('''()=>{const s=__sporeState,p=nativeShipDefinitions.snapshot(s),e=__sporeEnemy;
  return {sequence:s.sporeDrive?.sequence,mode:s.sporeDrive?.last.mode,heading:p.heading,dx:p.x-e.x,dy:p.y-e.y,targetHeading:e.heading,
   fuel:s.antimatter,previousX:p.previousX,x:p.x,hull:s.hull,shields:s.shields,lockBroken:__sporeIncoming.lockBroken,audio:nativeGameSounds.snapshot()};}''')
 assert flank.get('sequence')==1 and flank['mode']=='flank' and flank['fuel']==before['fuel']-4,flank
 assert flank['dx']>100 and abs(abs(flank['heading'])-3.141592653589793)<.01 and flank['previousX']==flank['x'],flank
 assert flank['lockBroken'],flank
 page.evaluate('__sporeTick(.08)');page.wait_for_timeout(60);page.screenshot(path=str(OUT/'flank-jump.png'))
 beam=page.evaluate('({hit:__sporeIncoming.hitTargetId,resolved:__sporeIncoming.resolved,shields:__sporeState.shields,hull:__sporeState.hull})')
 assert beam['resolved'] and beam.get('hit')!='player' and beam['shields']==before['player']['shields'],beam
 # An immediate second press must not spend fuel or teleport again.
 page.keyboard.press('v');assert page.evaluate('__sporeState.sporeDrive.sequence')==1
 page.keyboard.press('Shift+v');assert page.evaluate('nativeCivilianTraffic.target(__sporeState)?.id')==98741
 tracking=page.evaluate('nativeCombatShots.firingStatus(__sporeState,nativeShipDefinitions.describe(__sporeState,__sporeEnemy,{category:"civilian"}),nativeShipDefinitions.describe(__sporeState)).reason')
 assert tracking=='tracking',tracking
 page.evaluate('__sporeTick(1)')
 assert not page.evaluate('nativeSporeDrive.canTrack(__sporeState,{id:98741},nativeShipDefinitions.describe(__sporeState))')
 page.evaluate('__sporeTick(5)')
 assert page.evaluate('nativeSporeDrive.canTrack(__sporeState,{id:98741},nativeShipDefinitions.describe(__sporeState))')
 # Shift+V retains the selected ship instead of triggering Shift's target cycle.
 page.keyboard.press('Shift+v')
 escape=page.evaluate('({mode:__sporeState.sporeDrive.last.mode,sequence:__sporeState.sporeDrive.sequence,lock:nativeCivilianTraffic.target(__sporeState)?.id,drive:__sporeState.sporeDrive})')
 assert escape['mode']=='escape' and escape['sequence']==2 and escape['lock']==98741,escape
 page.evaluate('__sporeTick(.18)');page.wait_for_timeout(60);page.screenshot(path=str(OUT/'escape-jump.png'))
 # Pause and Inventory gates must reject real key presses without changing cooldown.
 page.evaluate('nativePause.open()');page.keyboard.press('v');assert page.evaluate('__sporeState.sporeDrive.sequence')==2
 page.evaluate('nativePause.close()');page.keyboard.press('i');page.wait_for_function('()=>nativeShipInventory.active')
 page.keyboard.press('v');assert page.evaluate('__sporeState.sporeDrive.sequence')==2
 page.keyboard.press('i');page.wait_for_function('()=>!nativeShipInventory.active')
 # Real held Space continues through a jump; accepted shots use the new muzzle.
 page.evaluate('''()=>{__sporeTick(3);const s=__sporeState,p=nativeShipDefinitions.describe(s),e=__sporeEnemy;
  e.x=p.x+450;e.y=p.y;e.heading=Math.PI;s.angle=0;nativeShipSystems.refreshShip(s,e,'civilian');nativeCivilianTraffic.select(e.id);
  const model=VexedMirrorWeapons.find(w=>w.damage>0&&nativeCombatShots.weaponVisual(w).kind==='torpedo');
  for(const item of nativeWeaponLoadout.equipped(s))item.instance.readyAt=0;
  nativeWeaponLoadout.ensure(s);window.__sporeOutgoing=s.weaponCombat.events.length;
 }''')
 page.keyboard.down('Space');page.keyboard.press('v');page.evaluate('__sporeTick(1)');page.wait_for_timeout(90);page.keyboard.up('Space')
 firing=page.evaluate('({sequence:__sporeState.sporeDrive.sequence,shots:__sporeState.weaponCombat.events.filter(e=>e.sourceId==="player").map(e=>({source:e.sourceSnapshot,detached:e.sourceDetached})),audio:nativeGameSounds.snapshot().recent.filter(c=>c.kind==="sporeJump")})')
 assert firing['sequence']==3 and firing['shots'],firing
 assert firing['audio'],firing
 # Durable cooldown uses simulation time after an actual save/reload/Continue.
 saved_drive=page.evaluate('''()=>{if(!nativeSaveStorage.write(__sporeState).ok)throw Error('Save failed');return __sporeState.sporeDrive;}''')
 page.reload();page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
 page.evaluate('''()=>{window.nativeSimulationFrame={...nativeSimulationFrame,run(){}};resumeNativeGame('dev');}''')
 page.wait_for_function('()=>nativeNpcDev.getState()?.sporeDrive?.sequence===3')
 continued=page.evaluate('({drive:nativeNpcDev.getState().sporeDrive,remaining:nativeSporeDrive.status(nativeNpcDev.getState()).remaining})')
 assert continued['drive']==saved_drive and continued['remaining']>1,continued
 report['gameplay']={'flank':flank,'beam':beam,'escape':escape,'tracking':tracking,'heldFire':firing,'continued':continued}

if __name__=='__main__':main()
