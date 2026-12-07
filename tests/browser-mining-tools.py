"""Real orbital fitting, Ctrl/click mining controls and all five colored beams."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from shipyard_test_support import dock_equipment_fixture, leave_equipment_fixture

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'mining-tools'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('GAME_BASE_URL', 'http://127.0.0.1:7790').rstrip('/')
TIERS = [('mining-laser', 1, 120), ('mining-laser-focused', 1.5, 600),
         ('mining-laser-industrial', 2, 2400), ('mining-laser-plasma', 3, 9000),
         ('mining-laser-quantum', 4, 24000)]
errors, results = [], []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
    page = browser.new_page(viewport={'width': 1280, 'height': 850})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script(path=str(ROOT / "tests" / "ore-discovery-ack.js"))
    page.add_init_script('''(()=>{
      window.__miningStrokes=[];
      const stroke=CanvasRenderingContext2D.prototype.stroke;
      CanvasRenderingContext2D.prototype.stroke=function(...args){
        if(this.canvas.id==='space'&&['#d8faff','#e3ffeb','#fff1d8','#f3e7ff','#ffe5f5'].includes(this.strokeStyle)){
          __miningStrokes.push(this.strokeStyle);if(__miningStrokes.length>100)__miningStrokes.shift();
        }
        return stroke.apply(this,args);
      };
    })();''')
    page.goto(BASE + '/html-games/broken-mirror-port/index.html?devFleet=off')
    page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=90000)
    page.evaluate('''()=>{
      startNativeDevGame();window.__toolsState=nativeNpcDev.getState();const s=__toolsState;
      Object.assign(s,{devMode:false,latinum:100000,dilithium:100,deuranium:100,system:1,localBody:5,localBodySystem:1});
      delete s.shipEquipment;delete s.weaponLoadout;delete s.repairBay;s.weapons=[];s.weaponInventory=[];s.miningTool=false;
      nativeWeaponLoadout.refit(s,[]);nativeShipMotion.stop(s);
    }''')
    dock_equipment_fixture(page, '__toolsState')
    page.locator('[data-yard-tab="tools"]').click()
    for index, (model, speed, price) in enumerate(TIERS, 1):
        card = page.locator(f'.yard-offer:has([data-model="{model}"])')
        assert f'Tier {index} / 5' in card.inner_text()
        assert f'{speed:g}x mining speed' in card.inner_text()
        page.wait_for_function('(model)=>{const im=document.querySelector(`.yard-offer:has([data-model="${model}"]) .yard-offer-symbol img`);return im?.complete&&im.naturalWidth>0;}', arg=model)
        before = page.evaluate('__toolsState.latinum')
        count = page.evaluate('(model)=>Object.values(__toolsState.shipEquipment.instances).filter(i=>i.modelId===model).length', model)
        card.locator('[data-yard-action="buy"]').click()
        assert page.evaluate('__toolsState.latinum') == before - price
        assert page.evaluate('(model)=>Object.values(__toolsState.shipEquipment.instances).filter(i=>i.modelId===model).length', model) == count + 1
        assert page.evaluate('nativeShipEquipment.miningProfile(__toolsState)') is None
        assert page.evaluate('nativeSaveStorage.read("normal").latinum') == before - price
    page.screenshot(path=str(OUT / 'equipment-store.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(300)
    button = page.locator('[data-yard-action="buy"][data-model="mining-laser-quantum"]')
    button.scroll_into_view_if_needed()
    bounds = button.bounding_box()
    assert 0 <= bounds['x'] and bounds['x'] + bounds['width'] <= 390
    page.screenshot(path=str(OUT / 'equipment-store-compact.png'))
    page.set_viewport_size({'width': 1280, 'height': 850})
    page.wait_for_timeout(300)

    for tier, (model, speed, price) in enumerate(TIERS):
        page.locator('[data-yard-tab="build"]').click()
        instance = page.evaluate('''model=>{
          const eq=__toolsState.shipEquipment;
          return eq.locker.findLast(id=>eq.instances[id].modelId===model);
        }''', model)
        item = page.locator(f'#shipyard-services [data-inventory-cell][data-item-key="equipment:{instance}"]')
        while not item.count():
            page.locator('#shipyard-services [data-equipment-page="next"]').click()
        item.click()
        page.locator('#shipyard-services [data-fit-slot]').select_option('0')
        page.locator('#shipyard-services [data-equipment-action="equip"]').click()
        assert page.evaluate('nativeShipEquipment.miningProfile(__toolsState).speed') == speed
        leave_equipment_fixture(page, '__toolsState')
        point = page.evaluate('''()=>{
          const s=__toolsState,rock=nativeSolAsteroids.forSystem(1).find(r=>r.oreType===(nativeShipEquipment.miningProfile(s).tier===1?'trellium':'dilithium')&&!r.demo&&!r.guaranteedOre&&!s.minedAsteroids?.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
          const origin=nativeSystemHub.sol.find(body=>body.id===s.localBody);
          Object.assign(s,{system:1,x:rock.x-origin.x-120,y:rock.y-origin.y,angle:0,speed:0,landed:false,localCruise:null,arrivalApproach:null,phase:'flight'});
          nativeShipMotion.stop(s);nativeAsteroidCombat.deselect();nativeSolEconomy.clearTarget();nativeCivilianTraffic.clearTarget();nativeShipSystems.invalidate(s);
          window.__toolsRock=rock;window.__miningStrokes=[];
          const view=nativeView.measure(document.querySelector('#space'));
          return {id:rock.slotId,x:view.w/2+120,y:view.h/2,w:view.w,h:view.h};
        }''')
        page.wait_for_timeout(300)
        bounds = page.locator('#space').bounding_box()
        page.mouse.click(bounds['x'] + point['x']/point['w']*bounds['width'], bounds['y'] + point['y']/point['h']*bounds['height'])
        try:
            page.wait_for_function('(id)=>nativeAsteroidCombat.target?.slotId===id', arg=point['id'], timeout=5000)
        except Exception:
            page.screenshot(path=str(OUT / 'selection-failure.png'))
            print(page.evaluate('''()=>({player:{x:__toolsState.x,y:__toolsState.y},pose:vexedSolFlight.shipPosition(__toolsState),rock:__toolsRock,target:nativeAsteroidCombat.target?.slotId,blocked:nativeSimulation.blocked(),yard:nativeShipyardServices.active})'''))
            raise
        if tier == 0:
            assert 'CTRL' in page.locator('#asteroid-mine-action').inner_text()
            page.evaluate('''()=>{
              window.__miningKeyCalls=0;const mine=nativeAsteroidCombat.mine;
              nativeAsteroidCombat.mine=(...args)=>{__miningKeyCalls++;return mine(...args);};
            }''')
            page.locator('#inventoryBtn').click()
            page.keyboard.press('ControlLeft')
            assert page.evaluate('__miningKeyCalls') == 0
            page.locator('.inventory-close').click()
            page.locator('#pauseBtn').click()
            assert page.evaluate('nativePause.active')
            page.keyboard.press('ControlRight')
            assert page.evaluate('__miningKeyCalls') == 0
            page.keyboard.press('Escape')
            assert not page.evaluate('nativePause.active')
            page.evaluate('''()=>{
              const input=document.createElement('input');input.id='mining-key-input';document.body.append(input);input.focus();
            }''')
            page.keyboard.press('ControlLeft')
            assert page.evaluate('__miningKeyCalls') == 0
            page.evaluate('document.querySelector("#mining-key-input").remove();document.querySelector("#space").focus()')
            page.keyboard.down('ControlLeft')
            page.keyboard.down('ControlLeft')
            assert page.evaluate('__miningKeyCalls') == 1
            page.keyboard.up('ControlLeft')
        elif tier == 1:
            page.keyboard.press('ControlRight')
            assert page.evaluate('__miningKeyCalls') == 2
        else:
            page.locator('#asteroid-mine-action').click()
        core = page.evaluate('nativeShipEquipment.miningProfile(__toolsState).coreColor')
        page.wait_for_function('(color)=>__miningStrokes.includes(color)', arg=core, timeout=15000)
        page.screenshot(path=str(OUT / f'{model}-beam.png'))
        page.wait_for_function('(id)=>__toolsState.minedAsteroids.includes(id)', arg=point['id'], timeout=30000)
        assert page.evaluate('(id)=>__toolsState.asteroidOreDrops[id]', point['id']) == 15
        assert page.evaluate('nativeSaveStorage.read("normal").minedAsteroids.includes(__toolsRock.slotId)')
        page.wait_for_function('()=>!__toolsState.miningOperation')
        results.append({'model': model, 'speed': speed, 'cutSeconds': round(7.15/speed, 2), 'price': price, 'beam': core, 'oreMask': 15})
        dock_equipment_fixture(page, '__toolsState')
    leave_equipment_fixture(page, '__toolsState')
    page.locator('#inventoryBtn').click()
    page.wait_for_selector('#ship-inventory canvas.ready', timeout=30000)
    slot = page.locator('#ship-inventory [data-equipment-kind="ability"][data-equipment-place="slot"][data-equipment-index="0"]')
    assert 'Quantum mining laser' in slot.inner_text()
    assert '4x mining speed' in slot.inner_text()
    page.screenshot(path=str(OUT / 'quantum-inventory.png'))
    assert not errors, errors
    report = {'passed': True, 'tiers': results, 'leftAndRightControlMine': True, 'heldControlStartsOnce': True,
              'inventoryPauseAndTextFieldsIgnoreControl': True, 'clickMiningRetained': True,
              'lockerDoesNotUpgrade': True, 'responsiveStore': True, 'inventory': True, 'errors': errors}
    (OUT / 'report.json').write_text(json.dumps(report, indent=2))
    print(json.dumps(report))
    browser.close()
