"""Real tier locks, new sprites, Ctrl mining, manual/automatic pickups and funded sales."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from shipyard_test_support import dock_equipment_fixture, leave_equipment_fixture

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'rare-ores'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('GAME_BASE_URL', 'http://127.0.0.1:7790').rstrip('/')
ORES = [('iridium', 1, 'mining-laser-industrial', 3), ('void-crystal', 43, 'mining-laser-plasma', 4),
        ('aetherium', 12, 'mining-laser-quantum', 5), ('stellarium', 34, 'mining-laser-quantum', 5)]
errors, failed, results = [], [], []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
    page = browser.new_page(viewport={'width': 1280, 'height': 850})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(path=str(ROOT / "tests" / "ore-discovery-ack.js"))
    page.on('response', lambda response: failed.append(str(response.status)+' '+response.url) if response.status >= 400 else None)

    def ready():
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=90000)

    def fit(model):
        page.locator('#inventoryBtn').click()
        page.wait_for_selector('#ship-inventory canvas.ready', timeout=30000)
        item = page.evaluate('''model=>{
          const eq=__rareState.shipEquipment;return eq.locker.find(id=>eq.instances[id].modelId===model);
        }''', model)
        tile = page.locator(f'#ship-inventory [data-inventory-cell][data-item-key="equipment:{item}"]')
        while not tile.count():
            page.locator('#ship-inventory [data-inventory-page="next"]').click()
        tile.click()
        page.locator('#ship-inventory [data-fit-slot]').select_option('0')
        page.locator('#ship-inventory [data-equipment-action="equip"]').click()
        assert page.evaluate('nativeShipEquipment.miningProfile(__rareState).modelId') == model
        page.locator('.inventory-close').click()

    def target(ore, system):
        point = page.evaluate('''({ore,system})=>{
          const s=__rareState;Object.assign(s,{system,localBody:system===1?3:0,localBodySystem:system});nativeSystemCatalog.initialize(s);
          const rock=nativeSolAsteroids.forSystem(system).find(r=>r.oreType===ore&&!s.minedAsteroids?.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
          if(!rock)throw Error('No remaining '+ore+' deposit in '+system);
          const origin=system===1?nativeSystemHub.sol.find(b=>b.id===s.localBody):{x:0,y:0};
          Object.assign(s,{x:rock.x-origin.x-120,y:rock.y-origin.y,angle:0,speed:0,landed:false,localCruise:null,arrivalApproach:null,phase:'flight'});
          nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);nativeAsteroidCombat.deselect();nativeSolEconomy.clearTarget();nativeCivilianTraffic.clearTarget();nativeShipSystems.invalidate(s);window.__rareRock=rock;
          const v=nativeView.measure(document.querySelector('#space'));return {id:rock.slotId,x:v.w/2+120,y:v.h/2,w:v.w,h:v.h};
        }''', {'ore': ore, 'system': system})
        page.wait_for_timeout(300)
        bounds = page.locator('#space').bounding_box()
        page.mouse.click(bounds['x']+point['x']/point['w']*bounds['width'], bounds['y']+point['y']/point['h']*bounds['height'])
        page.wait_for_function('(id)=>nativeAsteroidCombat.target?.slotId===id', arg=point['id'])
        page.wait_for_selector('#asteroid-mine-action:not([hidden])')
        return point

    page.goto(BASE + '/html-games/broken-mirror-port/index.html?devFleet=off')
    ready()
    page.evaluate('''()=>{
      startNativeDevGame();const s=nativeNpcDev.getState();window.__rareState=s;
      Object.assign(s,{devMode:false,latinum:100000,deuranium:0,dilithium:20,minerals:{},solFreightHold:{},localContracts:[],system:1,localBody:5,localBodySystem:1,asteroidKnowledge:{version:1,knownTypes:[]}});
      delete s.shipEquipment;delete s.weaponLoadout;delete s.repairBay;s.weapons=[];s.weaponInventory=[];s.miningTool=false;
      nativeShipEquipment.ensure(s);nativeShipEquipment.grant(s,'mining-laser',{location:'slot',slot:0});
    }''')
    dock_equipment_fixture(page, '__rareState')
    page.locator('[data-yard-tab="tools"]').click()
    for model in ['mining-laser-industrial', 'mining-laser-plasma', 'mining-laser-quantum', 'mining-transport']:
        page.locator(f'[data-yard-action="buy"][data-model="{model}"]').click()
    page.screenshot(path=str(OUT / 'laser-progression-store.png'))
    leave_equipment_fixture(page, '__rareState')
    assert page.evaluate('nativeShipEquipment.miningProfile(__rareState).tier') == 1
    for ore, system, model, tier in ORES:
        if ore == 'stellarium':
            fit('mining-laser-plasma')
        point = target(ore, system)
        button = page.locator('#asteroid-mine-action')
        assert button.is_disabled()
        assert button.inner_text() == 'NEED TIER '+str(tier)
        assert 'Unknown asteroid' in button.get_attribute('title')
        assert page.evaluate('nativeAsteroidCombat.targetLabel(__rareRock,__rareState)') == 'Unknown asteroid'
        page.keyboard.press('ControlLeft')
        assert page.evaluate('__rareState.miningOperation') is None
        required = page.evaluate('nativeRegionalMinerals.requirement(__rareRock.oreType).laser')
        assert page.locator('#asteroid-mine-requirement').inner_text() == 'Requires '+required
        assert 'Requires '+required in page.locator('#connection').inner_text()
        page.wait_for_function('()=>{const im=nativeSolAsteroids.peekImage(__rareRock.file);return im?.complete&&im.naturalWidth>0;}')
        page.screenshot(path=str(OUT / (ore+'-unknown-locked.png')))
        fit(model)
        assert page.evaluate('nativeShipEquipment.miningProfile(__rareState).tier') == tier
        if ore == 'stellarium':
            page.locator('#mining-transport-toggle').click()
            assert page.evaluate('nativeMiningTransport.enabled(__rareState)')
        page.keyboard.press('ControlRight')
        page.wait_for_function('(id)=>__rareState.minedAsteroids.includes(id)', arg=point['id'], timeout=30000)
        assert page.evaluate('(ore)=>__rareState.asteroidKnowledge.knownTypes.includes(ore)', ore)
        page.wait_for_function('()=>!__rareState.miningOperation')
        if ore != 'stellarium':
            assert page.evaluate('(id)=>__rareState.asteroidOreDrops[id]', point['id']) == 15
            pixel = page.evaluate('''()=>{
              const s=__rareState,ship=s.system===1?vexedSolFlight.shipPosition(s):s,r=__rareRock,v=nativeView.measure(document.querySelector('#space'));
              return {x:v.w/2+r.x-ship.x,y:v.h/2+r.y-ship.y,w:v.w,h:v.h};
            }''')
            page.screenshot(path=str(OUT / (ore+'-ore-drops.png')))
            bounds = page.locator('#space').bounding_box()
            page.mouse.click(bounds['x']+pixel['x']/pixel['w']*bounds['width'], bounds['y']+pixel['y']/pixel['h']*bounds['height'])
        page.wait_for_function('(ore)=>__rareState.minerals[ore]===4', arg=ore, timeout=20000)
        assert page.evaluate('(id)=>__rareState.asteroidOreDrops[id]', point['id']) == 0
        assert page.evaluate('(ore)=>nativeSaveStorage.read("normal").minerals[ore]', ore) == 4
        label = page.evaluate('(ore)=>nativeAsteroidCombat.targetLabel(nativeSolAsteroids.forSystem(14).find(r=>r.oreType===ore),__rareState)', ore)
        assert label != 'Unknown asteroid'
        results.append({'ore': ore, 'system': system, 'requiredTier': tier, 'identifiedAs': label, 'mined': 4, 'autoTransport': ore == 'stellarium'})
    page.locator('#inventoryBtn').click()
    page.wait_for_selector('#ship-inventory canvas.ready', timeout=30000)
    for ore, *_ in ORES:
        tile = page.locator(f'#ship-inventory [data-item-key="mineral:{ore}"]')
        assert tile.count() == 1
        assert tile.locator('img').evaluate('(im)=>im.complete&&im.naturalWidth>0')
    page.screenshot(path=str(OUT / 'rare-ore-inventory.png'))
    page.locator('.inventory-close').click()
    page.evaluate('''()=>{
      const s=__rareState;Object.assign(s,{system:1,localBody:3,localBodySystem:1,x:0,y:0,speed:0,localCruise:null,arrivalApproach:null,landed:false});nativeSystemCatalog.initialize(s);nativeManualFlight.initializeRegion(s);nativeShipMotion.stop(s);nativeShipSystems.invalidate(s);
    }''')
    page.locator('#tradeBtn').click()
    for ore, *_ in ORES:
        quote = page.evaluate('(ore)=>nativeNpcLives.mineralQuote(__rareState,ore,3)', ore)
        before = page.evaluate('({wallet:__rareState.latinum,treasury:nativeNpcLives.market(__rareState,1,3).credits,stock:nativeNpcLives.market(__rareState,1,3).stock[0]})')
        page.locator(f'[data-sell-mineral="{ore}"]').click()
        assert page.evaluate('__rareState.latinum') == before['wallet'] + quote['unit']
        assert page.evaluate('nativeNpcLives.market(__rareState,1,3).credits') == before['treasury'] - quote['unit']
        assert page.evaluate('nativeNpcLives.market(__rareState,1,3).stock[0]') == before['stock'] + 1
        assert page.evaluate('(ore)=>__rareState.minerals[ore]', ore) == 3
        next(row for row in results if row['ore'] == ore)['salePerUnit'] = quote['unit']
    page.locator('[data-sell-mineral="stellarium"]').scroll_into_view_if_needed()
    page.screenshot(path=str(OUT / 'rare-ore-market.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(300)
    page.locator('[data-sell-mineral="stellarium"]').scroll_into_view_if_needed()
    bounds = page.locator('[data-sell-mineral="stellarium"]').bounding_box()
    assert 0 <= bounds['x'] and bounds['x']+bounds['width'] <= 390
    page.screenshot(path=str(OUT / 'rare-ore-market-compact.png'))
    page.reload()
    ready()
    page.evaluate('''()=>{
      const owner=nativeShipRepairs,initialize=owner.initialize;
      window.nativeShipRepairs={...owner,initialize(s){window.__rareState=s;return initialize(s);}};
      try{resumeNativeGame('normal');}finally{window.nativeShipRepairs=owner;}
    }''')
    assert page.evaluate('__rareState.asteroidKnowledge.knownTypes.length') == 4
    assert page.evaluate('Object.values(__rareState.minerals).every(n=>n===3)')
    assert not errors, errors
    assert not failed, failed
    report = {'passed': True, 'ores': results, 'realOrbitalPurchases': True, 'unknownUntilMined': True,
              'tierLocks': True, 'manualAndAutomaticCollection': True, 'fundedSales': True, 'pageReload': True,
              'responsiveMarket': True, 'javascriptErrors': errors, 'failedResponses': failed}
    (OUT / 'browser-report.json').write_text(json.dumps(report, indent=2))
    print(json.dumps(report))
    browser.close()
