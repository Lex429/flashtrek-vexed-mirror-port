"""Dev start/continue, real nearby rare rocks, pre-fitted Quantum and Ctrl mining."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'dev-mining'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('GAME_BASE_URL', 'http://127.0.0.1:7790').rstrip('/')
errors, failed = [], []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
    page = browser.new_page(viewport={'width': 1280, 'height': 850})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: failed.append(f'{r.status} {r.url}') if r.status >= 400 else None)

    def ready():
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=120000)

    def restore(mode='dev'):
        page.evaluate('''mode=>{
          const owner=nativeShipRepairs;
          window.nativeShipRepairs={...owner,initialize(s){window.__devMiningState=s;return owner.initialize(s);}};
          try{resumeNativeGame(mode);}finally{window.nativeShipRepairs=owner;}
        }''', mode)

    page.goto(BASE + '/html-games/broken-mirror-port/index.html')
    ready()
    page.evaluate('startNativeDevGame();window.__devMiningState=nativeNpcDev.getState()')
    page.wait_for_function('()=>__devMiningState?.devMiningDemo?.samples?.length===4')
    assert page.evaluate('nativeShipEquipment.miningProfile(__devMiningState).modelId') == 'mining-laser-quantum'
    samples = page.evaluate('''()=>{
      const s=__devMiningState,p=vexedSolFlight.shipPosition(s);
      return s.devMiningDemo.samples.map(row=>{
        const r=nativeSolAsteroids.find(row.slotId);
        return {id:r.slotId,ore:r.oreType,distance:Math.hypot(r.x-p.x,r.y-p.y),label:nativeAsteroidCombat.targetLabel(r,s),file:r.file};
      });
    }''')
    assert len(samples) == 4 and all(r['distance'] <= 360 for r in samples), {'samples': samples, 'motion': page.evaluate('__devMiningState.asteroidMotion'), 'rows': page.evaluate('__devMiningState.devMiningDemo')}
    assert all(r['label'] == 'Unknown asteroid' for r in samples)
    assert {r['ore'] for r in samples} == {'iridium', 'void-crystal', 'aetherium', 'stellarium'}
    for sample in samples:
        page.wait_for_function('(file)=>nativeSolAsteroids.peekImage(file)?.complete', arg=sample['file'])
    page.screenshot(path=str(OUT / 'four-nearby-samples.png'))
    page.locator('#inventoryBtn').click()
    page.wait_for_selector('#ship-inventory canvas.ready', timeout=30000)
    fitted = page.locator('#ship-inventory [data-equipment-kind="ability"][data-equipment-place="slot"][data-equipment-index="0"]')
    assert 'Quantum mining laser' in fitted.inner_text()
    page.screenshot(path=str(OUT / 'quantum-equipped.png'))
    page.locator('.inventory-close').click()
    count = page.evaluate('Object.values(__devMiningState.shipEquipment.instances).filter(i=>i.modelId==="mining-laser-quantum").length')

    for sample in samples:
        point = page.evaluate('''id=>{
          const s=__devMiningState,r=nativeSolAsteroids.find(id),p=vexedSolFlight.shipPosition(s),v=nativeView.measure(document.querySelector('#space'));
          return {x:v.w/2+r.x-p.x,y:v.h/2+r.y-p.y,w:v.w,h:v.h};
        }''', sample['id'])
        bounds = page.locator('#space').bounding_box()
        page.mouse.click(bounds['x']+point['x']/point['w']*bounds['width'], bounds['y']+point['y']/point['h']*bounds['height'])
        try:
            page.wait_for_function('(id)=>nativeAsteroidCombat.target?.slotId===id', arg=sample['id'], timeout=10000)
        except Exception:
            page.screenshot(path=str(OUT / 'selection-failure.png'))
            print(json.dumps({'sample': sample, 'point': point, 'bounds': bounds, 'debug': page.evaluate('''()=>({player:vexedSolFlight.shipPosition(__devMiningState),config:__devMiningState.devMiningDemo,rocks:__devMiningState.devMiningDemo.samples.map(r=>nativeSolAsteroids.find(r.slotId)),motion:__devMiningState.asteroidMotion,target:nativeAsteroidCombat.target?.slotId,blocked:nativeSimulation.blocked(),errors:[]})''')}))
            raise
        page.locator('#asteroid-mine-action').wait_for(state='visible')
        page.keyboard.press('ControlLeft')
        expected_hardness = {'iridium': 2, 'void-crystal': 3, 'aetherium': 5, 'stellarium': 8}[sample['ore']]
        operation = page.evaluate('__devMiningState.miningOperation')
        assert operation['tool']['hardness'] == expected_hardness
        sample['cutSeconds'] = 7.15*expected_hardness/4
        if sample['ore'] == 'stellarium':
            page.wait_for_timeout(2200)
            assert not page.evaluate('(id)=>__devMiningState.minedAsteroids.includes(id)', sample['id'])
            page.screenshot(path=str(OUT / 'stellarium-long-cut.png'))
        page.wait_for_function('(id)=>__devMiningState.minedAsteroids.includes(id)', arg=sample['id'], timeout=30000)
        assert page.evaluate('(born)=>nativeSimulation.now(__devMiningState)-born', operation['born']) >= sample['cutSeconds']*1000-1
        assert page.evaluate('(id)=>__devMiningState.asteroidOreDrops[id]', sample['id']) == 15
        assert page.evaluate('(ore)=>__devMiningState.asteroidKnowledge.knownTypes.includes(ore)', sample['ore'])
        page.wait_for_function('()=>!__devMiningState.miningOperation')
    page.screenshot(path=str(OUT / 'mined-samples.png'))
    page.locator('#pauseBtn').click()
    page.locator('[data-save]').click()
    saved = page.evaluate('nativeSaveStorage.read("dev").devMiningDemo.samples')
    page.reload()
    ready()
    restore()
    assert page.evaluate('__devMiningState.devMiningDemo.samples') == saved
    assert page.evaluate('nativeShipEquipment.miningProfile(__devMiningState).tier') == 5
    assert page.evaluate('Object.values(__devMiningState.shipEquipment.instances).filter(i=>i.modelId==="mining-laser-quantum").length') == count
    assert page.evaluate('__devMiningState.devMiningDemo.samples.every(r=>__devMiningState.minedAsteroids.includes(r.slotId))')
    assert page.evaluate('nativeSolAsteroids.forSystem(__devMiningState.devMiningDemo.system).filter(r=>r.devSample).length') == 4

    # An older Dev save receives one local setup without resetting ordinary depletion.
    old = page.evaluate('''()=>{
      const s=__devMiningState,eq=s.shipEquipment;
      const index=eq.slots.ability.findIndex(id=>eq.instances[id]?.modelId==='mining-laser-quantum');
      nativeShipEquipment.move(s,{category:'ability',fromType:'slot',fromIndex:index,toType:'locker',toIndex:eq.locker.length});
      const old=s.minedAsteroids.find(id=>!s.devMiningDemo.samples.some(r=>r.slotId===id));
      s.minedAsteroids=s.minedAsteroids.filter(id=>!s.devMiningDemo.samples.some(r=>r.slotId===id));
      delete s.devMiningDemo;nativeSaveStorage.write(s);return old;
    }''')
    restore()
    assert page.evaluate('nativeShipEquipment.miningProfile(__devMiningState).tier') == 5
    if page.evaluate('__devMiningState.devMiningDemo.samples?.length') != 4:
        (OUT / 'migration-failure-save.json').write_text(json.dumps(page.evaluate('__devMiningState')), encoding='utf-8')
        print(page.evaluate('''()=>{const s=__devMiningState,p=vexedSolFlight.shipPosition(s);return {result:nativeDevMiningDemo.start(s),player:p,near:nativeShipSystems.query(s,{minX:p.x-350,minY:p.y-250,maxX:p.x+350,maxY:p.y+250,categories:['player','civilian','tug']}).bystanders.map(t=>({id:t.id,x:t.x,y:t.y,radius:nativeShipMotion.shipRadius(t),vx:t.vx,vy:t.vy})),dev:nativeSolAsteroids.forSystem(1).filter(r=>r.devSample)};}'''))
        raise AssertionError('Older Dev save has no samples')
    if old is not None:
        assert page.evaluate('(id)=>__devMiningState.minedAsteroids.includes(id)', old)

    # Normal activation removes the Dev overlay and never changes its loadout.
    page.evaluate('''()=>{
      const s=JSON.parse(JSON.stringify(__devMiningState));s.devMode=false;
      const eq=s.shipEquipment,index=eq.slots.ability.findIndex(id=>eq.instances[id]?.modelId==='mining-laser-quantum');
      nativeShipEquipment.move(s,{category:'ability',fromType:'slot',fromIndex:index,toType:'locker',toIndex:eq.locker.length});
      nativeSaveStorage.write(s);
    }''')
    restore('normal')
    assert page.evaluate('nativeShipEquipment.miningProfile(__devMiningState)') is None
    assert page.evaluate('nativeSolAsteroids.forSystem(1).filter(r=>r.devSample).length') == 0
    # Real Space-key beam hits chip a rare rock, save partial damage and resume it.
    weapon_rock = page.evaluate('''()=>{
      const s=__devMiningState,eq=s.shipEquipment;
      for(let slot=1;slot<eq.slots.weapon.length;slot++)if(eq.slots.weapon[slot])nativeShipEquipment.move(s,{category:'weapon',fromType:'slot',fromIndex:slot,toType:'locker',toIndex:eq.locker.length});
      const r=nativeSolAsteroids.forSystem(34).find(r=>r.oreType==='stellarium'&&!s.minedAsteroids.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId));
      Object.assign(s,{system:34,localBody:0,localBodySystem:34,x:r.x-120,y:r.y,angle:0,speed:0,phase:'flight',landed:false,localCruise:null,arrivalApproach:null});
      nativeSystemCatalog.initialize(s);nativeManualFlight.initializeRegion(s);nativeShipMotion.stop(s);s.asteroidDamage||={};s.asteroidDamage[r.slotId]=0;
      nativeSolEconomy.clearTarget();nativeCivilianTraffic.clearTarget();nativeAsteroidCombat.select(r);nativeShipSystems.invalidate(s);
      return r.slotId;
    }''')
    page.keyboard.down('Space')
    page.wait_for_timeout(500)
    page.keyboard.up('Space')
    page.wait_for_function('(id)=>__devMiningState.asteroidDamage[id]>0', arg=weapon_rock, timeout=15000)
    damage = page.evaluate('(id)=>__devMiningState.asteroidDamage[id]', weapon_rock)
    assert not page.evaluate('(id)=>__devMiningState.destroyedAsteroids?.includes(id)', weapon_rock)
    assert page.evaluate('(id)=>__devMiningState.asteroidOreDrops[id]', weapon_rock) is None
    try:
        page.wait_for_function('(id)=>nativeSaveStorage.read("normal").asteroidDamage[id]>0', arg=weapon_rock, timeout=120000)
    except Exception:
        print(page.evaluate('''id=>({damage:__devMiningState.asteroidDamage[id],saved:nativeSaveStorage.read("normal")?.asteroidDamage?.[id],pending:nativeSaveStorage.pending(__devMiningState),metrics:nativeSaveStorage.metrics(),notice:document.querySelector('#connection').innerText})''', weapon_rock))
        raise
    assert 'durability remains' in page.locator('#connection').inner_text()
    page.screenshot(path=str(OUT / 'rare-weapon-damage.png'))
    page.reload()
    ready()
    restore('normal')
    assert page.evaluate('(id)=>__devMiningState.asteroidDamage[id]', weapon_rock) >= damage
    page.evaluate('(id)=>nativeAsteroidCombat.select(nativeSolAsteroids.find(id))', weapon_rock)
    page.keyboard.down('Space')
    page.wait_for_timeout(500)
    page.keyboard.up('Space')
    page.wait_for_function('args=>__devMiningState.asteroidDamage[args.id]>args.damage', arg={'id': weapon_rock, 'damage': damage})
    assert not page.evaluate('(id)=>__devMiningState.destroyedAsteroids?.includes(id)', weapon_rock)
    assert page.evaluate('startNativeFactionGame(1,{captain:"Dev isolation",ship:"Normal ship",government:"United Earth"})')
    assert page.evaluate('nativeSolAsteroids.forSystem(1).filter(r=>r.devSample).length') == 0
    assert page.evaluate('nativeSaveStorage.read("normal").devMiningDemo') is None
    assert not errors, errors
    assert not failed, failed
    report = {'passed': True, 'samples': samples, 'quantumEquipped': True, 'ctrlMinedAllFour': True,
              'reloadWithoutRespawn': True, 'oldDevMigration': True, 'normalModeIsolated': True, 'realWeaponDamageReload': True,
              'javascriptErrors': errors, 'failedResponses': failed}
    (OUT / 'browser-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report))
    browser.close()
