"""Ordinary Dev starts, retirement of saved test scenes, and traffic overrides."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/dev-traffic';OUT.mkdir(parents=True,exist_ok=True)
report={'passed':False,'errors':[]}
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1366,'height':850})
  page.on('pageerror',lambda e:report['errors'].append(str(e)))
  url='http://127.0.0.1:7790/html-games/broken-mirror-port/index.html'
  page.goto(url+'?devTraffic=off');page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('startNativeDevGame();nativeDevFog.setEnabled(true)')
  page.wait_for_function('()=>nativeDevFog.material()?.field.ready',timeout=120000)
  read='''()=>{const s=nativeNpcDev.getState(),physical=nativeShipSystems.collectShips(s);return {
   quiet:nativeDevTraffic.active(s),physical:physical.map(d=>({id:d.id,category:d.category})),
   civilians:s.civilianTraffic.ships.length,tugs:s.solEconomy.freighters.length,local:nativeCivilianTraffic.localShips(s).length,
   fogShips:nativeDevFog.snapshot().shipCount,drones:nativeShipRepairs.drones(s).length,demo:!!s.devRepairDemo,
   ids:s.civilianTraffic.ships.map(e=>e.id),x:s.x,y:s.y,
   scenarios:!!(s.devRepairDemo||s.devLootDemo||s.devFleet),owned:s.civilianTraffic.ships.filter(e=>e.playerOwned).map(e=>e.id),
   practice:s.civilianTraffic.ships.filter(e=>e.devLootPractice||/\\[Loot test \\d+\\]$/.test(e.name)).length,
   cleanup:s.devScenarioCleanupVersion};}'''
  initial=page.evaluate(read)
  assert initial['quiet'] and initial['physical']==[{'id':'player','category':'player'}],initial
  assert initial['civilians']==840 and initial['tugs']>=1 and not initial['local'] and initial['fogShips']==1,initial
  assert not initial['drones'] and not initial['demo'],initial
  weapon=page.evaluate('''()=>{const s=nativeNpcDev.getState(),npc=s.civilianTraffic.ships.find(e=>e.system===1&&e.hull>0);return nativeCombatShots.fireFor({state:s,shooter:nativeShipDefinitions.describe(s,npc,{category:'civilian'}),target:nativeShipDefinitions.describe(s)});}''')
  assert weapon['reason']=='quiet-dev',weapon
  page.locator('#space').focus();page.keyboard.down('w')
  try:page.wait_for_function('p=>{const s=nativeNpcDev.getState();return Math.hypot(s.x-p.x,s.y-p.y)>12;}',arg=initial,timeout=20000)
  finally:page.keyboard.up('w')
  after=page.evaluate(read);assert after['physical']==initial['physical'] and after['fogShips']==1,after
  assert after['ids']==initial['ids'] and after['civilians']==initial['civilians'] and after['tugs']==initial['tugs']
  page.screenshot(path=str(OUT/'quiet-dev-sol.png'))
  page.evaluate('''()=>{const s=nativeNpcDev.getState(),saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);resumeNativeGame('dev');}''')
  page.wait_for_function('()=>nativeDevFog.material()?.field.ready',timeout=120000)
  resumed=page.evaluate(read);assert resumed['quiet'] and resumed['physical']==initial['physical'] and resumed['ids']==initial['ids'],resumed
  page.goto(url);page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate("resumeNativeGame('dev')")
  page.wait_for_function('()=>nativeShipSystems.collectShips(nativeNpcDev.getState()).some(d=>d.category==="civilian")',timeout=120000)
  restored=page.evaluate(read)
  assert not restored['quiet'] and restored['local']>0 and restored['ids']==initial['ids'] and restored['tugs']==initial['tugs'],restored
  assert any(d['category']=='tug' for d in restored['physical']),restored
  assert not restored['scenarios'] and not restored['owned'] and not restored['practice'],restored
  page.screenshot(path=str(OUT/'continued-normal-dev-sol.png'))
  page.close()
  page=browser.new_page(viewport={'width':1366,'height':850});page.on('pageerror',lambda e:report['errors'].append(str(e)))
  page.goto(url+'?devTraffic=on&devFleet=full');page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeShipSystems.collectShips(nativeNpcDev.getState()).some(d=>d.category==="civilian")',timeout=120000)
  opted=page.evaluate(read);assert not opted['quiet'] and opted['civilians']==840 and opted['local']>0,opted
  assert not opted['scenarios'] and not opted['owned'] and not opted['practice'],opted
  assert page.evaluate('()=>!window.nativeDevRepairDemo&&!window.nativeDevLootDemo&&!window.nativeDevFleet')
  defaults=page.evaluate('''()=>{const s=nativeNpcDev.getState(),fog=nativeDevFog.snapshot();return {fogEnabled:fog.enabled,fogActive:fog.active,field:!!nativeDevFog.material(),preview:!!nativeDevFog.physicalRegion(s),stormAvailable:fog.storm.available,previewCurrents:nativeBadlandsCurrents.regions(s).filter(e=>e.id==='dev-current').length,previewVortices:nativePlasmaVortices.vortices(s).filter(e=>e.id.startsWith('dev-plasma:')).length};}''')
  assert not any(defaults.values()),defaults
  assert any(d['category']=='civilian' for d in opted['physical']),opted
  page.screenshot(path=str(OUT/'restored-dev-sol.png'))
  page.evaluate('''()=>{const result=nativeSaveStorage.write(nativeNpcDev.getState());if(!result.ok)throw Error(result.error);resumeNativeGame('dev');}''')
  page.wait_for_function('()=>nativeShipSystems.collectShips(nativeNpcDev.getState()).some(d=>d.category==="civilian")',timeout=120000)
  continued=page.evaluate(read);assert not continued['quiet'] and continued['ids']==opted['ids'] and continued['tugs']==opted['tugs'] and not page.evaluate('nativeDevFog.snapshot().enabled'),continued
  # Explicitly load old setup fixtures to verify Continue cleans existing saves.
  for name in ['dev-repair-demo','dev-loot-demo','dev-fleet']:
   page.add_script_tag(path=str(ROOT/'html-games/broken-mirror-port'/f'{name}.js'))
  legacy=page.evaluate('''()=>{
   const s=nativeNpcDev.getState(),repair=nativeDevRepairDemo.start(s),loot=nativeDevLootDemo.start(s),fleet=nativeDevFleet.start(s);
   if(!repair.ok||!loot.ok||!fleet.ok)throw Error(JSON.stringify({repair,loot,fleet}));
   const result={ids:s.civilianTraffic.ships.map(e=>e.id),escorts:s.devFleet.ships,targets:[s.devRepairDemo.targetId,...s.devLootDemo.ships.map(e=>e.id)]};
   result.belongings=JSON.stringify([...result.escorts,...result.targets].map(id=>{const e=nativeNpcLives.find(s,id);return {id,cargo:e.cargo,credits:e.credits,supplies:e.repairDeuranium,equipment:Object.keys(e.shipEquipment.instances).sort()};}));
   delete s.devScenarioCleanupVersion;const saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);return result;
  }''')
  assert len(legacy['escorts'])==11,legacy
  page.goto(url);page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate("resumeNativeGame('dev')")
  page.wait_for_function('()=>nativeNpcDev.getState()?.devScenarioCleanupVersion===1',timeout=120000)
  normal=page.evaluate(read)
  assert not normal['quiet'] and normal['local']>2 and normal['ids']==legacy['ids'] and normal['tugs']==opted['tugs'],normal
  assert not normal['scenarios'] and not normal['owned'] and not normal['practice'],normal
  assert page.evaluate('''old=>{
   const s=nativeNpcDev.getState();
   if(!old.targets.every(id=>{const e=nativeNpcLives.find(s,id);return e.phase!=='disabled'&&e.hull===nativeShipDefinitions.forEntity(s,e).hull;}))return false;
   return JSON.stringify([...old.escorts,...old.targets].map(id=>{const e=nativeNpcLives.find(s,id);return {id,cargo:e.cargo,credits:e.credits,supplies:e.repairDeuranium,equipment:Object.keys(e.shipEquipment.instances).sort()};}))===old.belongings;
  }''',legacy)
  page.reload();page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate("resumeNativeGame('dev')")
  repeated=page.evaluate(read);assert not repeated['scenarios'] and not repeated['owned'] and repeated['ids']==legacy['ids'],repeated
  page.goto(url+'?devTraffic=reduced');page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate("resumeNativeGame('dev')")
  reduced=page.evaluate(read)
  assert reduced['quiet'] and reduced['physical']==[{'id':'player','category':'player'}] and reduced['local']==0,reduced
  assert reduced['ids']==opted['ids'] and reduced['tugs']==opted['tugs'],reduced
  page.goto(url);page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.evaluate('startNativeDevGame()')
  page.wait_for_function('()=>!!nativeNpcDev.getState()',timeout=120000)
  fresh=page.evaluate(read)
  assert not fresh['quiet'] and len(fresh['physical'])>3 and fresh['local']>2 and fresh['civilians']==840,fresh
  assert not fresh['scenarios'] and not fresh['owned'] and not fresh['practice'],fresh
  assert any(d['category']=='tug' for d in fresh['physical']),fresh
  page.screenshot(path=str(OUT/'normal-dev-sol.png'))
  page.locator('#space').focus();page.keyboard.down('w')
  try:page.wait_for_function('p=>{const s=nativeNpcDev.getState();return Math.hypot(s.x-p.x,s.y-p.y)>12;}',arg=fresh,timeout=20000)
  finally:page.keyboard.up('w')
  assert not report['errors'],report['errors']
  report.update(passed=True,isolatedActors=initial['physical'],retainedCivilians=initial['civilians'],retainedTugs=initial['tugs'],fogActors=after['fogShips'],flightWorks=True,continueIsolated=True,fullTrafficDefault=True,isolatedSaveRestored=True,fullTrafficOverride=True,defaultFogDisabled=True,continueRestored=True,defaults=defaults,fullPhysicalShips=len(fresh['physical']),reducedPhysicalShips=len(reduced['physical']),defaultEscorts=0,legacyEscortsReleased=len(legacy['escorts']),legacyCasualtiesRetired=len(legacy['targets']),legacyBelongingsPreserved=True,cleanupSurvivesReload=True)
  browser.close()
finally:(OUT/'browser.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(json.dumps(report))
