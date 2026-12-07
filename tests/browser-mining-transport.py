"""No-bay orbital purchase, repair-style toggles and actual automatic ore transport."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from shipyard_test_support import dock_equipment_fixture, leave_equipment_fixture

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'mining-transport'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('GAME_BASE_URL', 'http://127.0.0.1:7790').rstrip('/')
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
    page = browser.new_page(viewport={'width': 1280, 'height': 850})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(path=str(ROOT / "tests" / "ore-discovery-ack.js"))

    def ready():
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=90000)

    def resume():
        page.evaluate('''()=>{
          const owner=nativeShipRepairs,initialize=owner.initialize;
          window.nativeShipRepairs={...owner,initialize(s){window.__transportState=s;return initialize(s);}};
          try{resumeNativeGame('normal');}finally{window.nativeShipRepairs=owner;}
        }''')

    def mine():
        point = page.evaluate('''()=>{
          const s=__transportState,rock=nativeSolAsteroids.forSystem(1).find(r=>r.oreType==='trellium'&&r.size<150&&!r.demo&&!r.guaranteedOre&&!s.minedAsteroids?.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
          const origin=nativeSystemHub.sol.find(body=>body.id===s.localBody);
          Object.assign(s,{system:1,x:rock.x-origin.x-120,y:rock.y-origin.y,angle:0,speed:0,landed:false,localCruise:null,arrivalApproach:null,phase:'flight'});
          nativeShipMotion.stop(s);nativeAsteroidCombat.deselect();nativeSolEconomy.clearTarget();nativeCivilianTraffic.clearTarget();nativeShipSystems.invalidate(s);window.__transportRock=rock;
          const v=nativeView.measure(document.querySelector('#space'));return {id:rock.slotId,x:v.w/2+120,y:v.h/2,w:v.w,h:v.h};
        }''')
        page.wait_for_timeout(300)
        bounds = page.locator('#space').bounding_box()
        page.mouse.click(bounds['x']+point['x']/point['w']*bounds['width'], bounds['y']+point['y']/point['h']*bounds['height'])
        page.wait_for_function('(id)=>nativeAsteroidCombat.target?.slotId===id', arg=point['id'])
        page.locator('#asteroid-mine-action').click()
        return point['id']

    page.goto(BASE + '/html-games/broken-mirror-port/index.html?devFleet=off')
    ready()
    page.evaluate('''()=>{
      startNativeDevGame();const s=nativeNpcDev.getState();window.__transportState=s;
      Object.assign(s,{devMode:false,latinum:3000,deuranium:0,dilithium:20,minerals:{},solFreightHold:{},localContracts:[],system:1,localBody:5,localBodySystem:1});
      delete s.shipEquipment;delete s.weaponLoadout;delete s.repairBay;s.weapons=[];s.weaponInventory=[];s.miningTool=false;
      nativeShipEquipment.ensure(s);nativeShipEquipment.grant(s,'mining-laser-quantum',{location:'slot',slot:0});nativeShipEquipment.grant(s,'mining-laser',{location:'slot',slot:1});
      if(!nativeSaveStorage.write(s).ok)throw Error('Unable to save test ship');
    }''')
    resume()
    assert page.locator('#mining-transport-toggle').is_hidden()
    dock_equipment_fixture(page, '__transportState')
    page.locator('[data-yard-tab="tools"]').click()
    card = page.locator('.yard-offer:has([data-model="mining-transport"])')
    assert 'no equipment bay required' in card.inner_text().lower()
    before = page.evaluate('({money:__transportState.latinum,equipment:JSON.stringify(__transportState.shipEquipment)})')
    card.locator('[data-yard-action="buy"]').click()
    assert page.evaluate('__transportState.latinum') == before['money'] - 400
    assert page.evaluate('JSON.stringify(__transportState.shipEquipment)') == before['equipment']
    assert card.locator('[data-yard-action="buy"]').is_disabled()
    assert card.locator('[data-yard-action="buy"]').inner_text() == 'Owned'
    assert page.evaluate('nativeSaveStorage.read("normal").miningTransport.owned')
    assert not page.evaluate('nativeMiningTransport.enabled(__transportState)')
    card.scroll_into_view_if_needed()
    page.screenshot(path=str(OUT / 'orbital-purchase.png'))
    leave_equipment_fixture(page, '__transportState')
    assert page.locator('#mining-transport-toggle').inner_text() == 'Mining Transport: OFF'
    page.locator('#inventoryBtn').click()
    page.wait_for_selector('#ship-inventory canvas.ready', timeout=30000)
    repair_mode = page.evaluate('nativeShipRepairs.repairMode(__transportState)')
    page.locator('#ship-inventory [data-mining-transport="on"]').click()
    assert page.evaluate('nativeMiningTransport.enabled(__transportState)')
    assert page.evaluate('nativeShipRepairs.repairMode(__transportState)') == repair_mode
    assert page.evaluate('nativeSaveStorage.read("normal").miningTransport.enabled')
    page.screenshot(path=str(OUT / 'inventory-toggle.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(300)
    toggle = page.locator('#ship-inventory [data-mining-transport="on"]')
    toggle.scroll_into_view_if_needed()
    bounds = toggle.bounding_box()
    assert 0 <= bounds['x'] and bounds['x']+bounds['width'] <= 390
    assert 0 <= bounds['y'] and bounds['y']+bounds['height'] <= 844
    page.screenshot(path=str(OUT / 'inventory-toggle-compact.png'))
    page.set_viewport_size({'width': 1280, 'height': 850})
    page.wait_for_timeout(300)
    page.locator('.inventory-close').click()
    first = mine()
    page.wait_for_function('(id)=>__transportState.asteroidOreDrops?.[id]===0&&__transportState.minerals.trellium===4', arg=first, timeout=20000)
    page.screenshot(path=str(OUT / 'automatic-transport.png'))
    assert page.evaluate('nativeSaveStorage.read("normal").minerals.trellium') == 4
    page.wait_for_function('()=>!__transportState.miningOperation')
    page.locator('#mining-transport-toggle').click()
    assert not page.evaluate('nativeMiningTransport.enabled(__transportState)')
    second = mine()
    page.wait_for_function('(id)=>__transportState.asteroidOreDrops?.[id]===15', arg=second, timeout=20000)
    page.wait_for_timeout(500)
    assert page.evaluate('__transportState.minerals.trellium') == 4
    assert page.evaluate('nativeSaveStorage.read("normal").miningTransport.pending.length') == 1
    page.reload()
    ready()
    resume()
    assert page.locator('#mining-transport-toggle').inner_text() == 'Mining Transport: OFF'
    assert page.evaluate('__transportState.asteroidOreDrops[__transportState.miningTransport.pending[0].id]') == 15
    page.locator('#mining-transport-toggle').click()
    page.wait_for_function('(id)=>__transportState.asteroidOreDrops[id]===0&&__transportState.minerals.trellium===8', arg=second, timeout=20000)
    assert page.evaluate('nativeSaveStorage.read("normal").minerals.trellium') == 8
    page.wait_for_timeout(500)
    assert page.evaluate('__transportState.minerals.trellium') == 8
    assert page.evaluate('__transportState.shipEquipment.slots.ability.length') == 2
    assert page.evaluate('__transportState.shipEquipment.slots.ability.every(Boolean)')
    assert not errors, errors
    report = {'passed': True, 'price': 400, 'bothAbilityBaysRemainFitted': True, 'noEquipmentInstance': True,
              'inventoryAndFlightToggles': True, 'repairModeIndependent': True, 'responsiveInventory': True,
              'automaticOre': 8, 'offRetainsOre': True, 'pendingOreAndToggleSurviveReload': True, 'errors': errors}
    (OUT / 'report.json').write_text(json.dumps(report, indent=2))
    print(json.dumps(report))
    browser.close()
