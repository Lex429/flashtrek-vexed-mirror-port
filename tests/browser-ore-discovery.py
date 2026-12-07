"""First real cuts reveal ore, pause the world, persist and acknowledge once."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'ore-discovery'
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

    def resume(mode='dev'):
        page.evaluate('''mode=>{
          const owner=nativeShipRepairs;
          window.nativeShipRepairs={...owner,initialize(s){window.__discoveryState=s;return owner.initialize(s);}};
          try{resumeNativeGame(mode);}finally{window.nativeShipRepairs=owner;}
        }''', mode)

    def click_rock(rock_id):
        point = page.evaluate('''id=>{
          const s=__discoveryState,r=nativeSolAsteroids.find(id),p=s.system===1?vexedSolFlight.shipPosition(s):s,v=nativeView.measure(document.querySelector('#space'));
          return {x:v.w/2+r.x-p.x,y:v.h/2+r.y-p.y,w:v.w,h:v.h};
        }''', rock_id)
        bounds = page.locator('#space').bounding_box()
        page.mouse.click(bounds['x']+point['x']/point['w']*bounds['width'], bounds['y']+point['y']/point['h']*bounds['height'])
        page.wait_for_function('(id)=>nativeAsteroidCombat.target?.slotId===id', arg=rock_id)

    def mine(rock_id):
        click_rock(rock_id)
        page.keyboard.press('ControlLeft')
        page.wait_for_function('(id)=>__discoveryState.minedAsteroids?.includes(id)', arg=rock_id, timeout=30000)

    page.goto(BASE + '/html-games/broken-mirror-port/index.html')
    ready()
    page.evaluate('startNativeDevGame();window.__discoveryState=nativeNpcDev.getState()')
    page.wait_for_function('()=>__discoveryState.devMiningDemo?.samples?.length===4')
    iridium = page.evaluate('__discoveryState.devMiningDemo.samples.find(r=>r.oreType==="iridium").slotId')
    assert not page.evaluate('nativeOreDiscovery.active')
    mine(iridium)
    card = page.locator('#ore-discovery')
    card.wait_for(state='visible')
    page.wait_for_function('()=>document.querySelector("#ore-discovery img").naturalWidth>0')
    assert card.get_attribute('data-ore') == 'iridium'
    assert card.locator('h2').inner_text().lower() == 'iridium'
    assert 'NEW ORE DISCOVERED' in card.inner_text()
    assert 'DETECTION UNLOCKED' in card.inner_text()
    assert 'Your ship now recognizes Iridium asteroids' in card.inner_text()
    assert 'refinery export' in card.locator('[data-ore-use]').inner_text()
    assert 'planet markets' in card.locator('[data-ore-trade]').inner_text()
    assert page.evaluate('nativeSimulation.blocked()')
    assert page.evaluate('document.activeElement.matches("[data-ore-discovery-continue]")')
    page.wait_for_function('()=>nativeGameSounds.snapshot().played.yardUnlock>=1')
    clock = page.evaluate('nativeSimulation.seconds(__discoveryState)')
    before = page.evaluate('JSON.stringify({x:__discoveryState.x,y:__discoveryState.y,hull:__discoveryState.hull,ore:__discoveryState.asteroidOreDrops,simulation:__discoveryState.shipSimulation.seconds})')
    page.keyboard.press('KeyW')
    page.keyboard.press('ControlLeft')
    page.keyboard.press('ShiftLeft')
    page.keyboard.press('KeyM')
    page.keyboard.press('KeyI')
    page.wait_for_timeout(1100)
    assert page.evaluate('nativeSimulation.seconds(__discoveryState)') == clock
    assert page.evaluate('JSON.stringify({x:__discoveryState.x,y:__discoveryState.y,hull:__discoveryState.hull,ore:__discoveryState.asteroidOreDrops,simulation:__discoveryState.shipSimulation.seconds})') == before
    assert not page.evaluate('nativeShipInventory.active||nativeGalaxyMap.isOpen||nativePause.active')
    assert page.evaluate('nativeSaveStorage.read("dev").asteroidKnowledge.pendingDiscoveries[0].type') == 'iridium'
    page.screenshot(path=str(OUT / 'iridium-discovered.png'))

    # An unread card reappears after a real reload; closing saves its acknowledgement.
    page.reload()
    ready()
    resume()
    card.wait_for(state='visible')
    assert card.get_attribute('data-ore') == 'iridium'
    page.evaluate('''()=>{
      window.__discoveryStorage=nativeSaveStorage;
      window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:'Discovery test storage denial'})};
    }''')
    page.locator('[data-ore-discovery-continue]').click()
    assert card.is_visible()
    assert 'Could not save' in card.locator('.ore-discovery-error').inner_text()
    assert page.evaluate('nativeAsteroidCombat.nextDiscovery(__discoveryState).type') == 'iridium'
    page.evaluate('window.nativeSaveStorage=__discoveryStorage')
    page.locator('[data-ore-discovery-continue]').click()
    card.wait_for(state='hidden')
    assert page.evaluate('nativeSaveStorage.read("dev").asteroidKnowledge.pendingDiscoveries') is None
    page.wait_for_function('()=>!__discoveryState.miningOperation')
    assert page.evaluate('(id)=>nativeAsteroidCombat.targetLabel(nativeSolAsteroids.find(id),__discoveryState)', iridium) == 'Iridium asteroid'

    # Same ore elsewhere stays identified and never repeats the reveal.
    next_iridium = page.evaluate('''()=>{
      const s=__discoveryState,r=nativeSolAsteroids.forSystem(1).find(r=>r.oreType==='iridium'&&!r.devSample&&!s.minedAsteroids.includes(r.slotId));
      const o=nativeSystemHub.sol.find(b=>b.id===s.localBody);Object.assign(s,{x:r.x-o.x-120,y:r.y-o.y,speed:0,localCruise:null,arrivalApproach:null});nativeShipMotion.stop(s);nativeShipSystems.invalidate(s);return r.slotId;
    }''')
    mine(next_iridium)
    assert not page.evaluate('nativeOreDiscovery.active')
    assert page.evaluate('nativeAsteroidCombat.nextDiscovery(__discoveryState)') is None
    page.wait_for_function('()=>!__discoveryState.miningOperation')

    # Common ores use their own artwork and actual upgrade/refining descriptions.
    trellium = page.evaluate('''()=>{
      const s=__discoveryState,r=nativeSolAsteroids.forSystem(1).find(r=>r.oreType==='trellium'&&!s.minedAsteroids.includes(r.slotId)&&!nativeCivilianTraffic.isMiningRock(s,r.slotId));
      const o=nativeSystemHub.sol.find(b=>b.id===s.localBody);Object.assign(s,{x:r.x-o.x-120,y:r.y-o.y,speed:0});nativeShipMotion.stop(s);nativeShipSystems.invalidate(s);return r.slotId;
    }''')
    mine(trellium)
    card.wait_for(state='visible')
    assert card.get_attribute('data-ore') == 'trellium'
    assert 'Shields and protection' in card.inner_text()
    page.set_viewport_size({'width': 390, 'height': 844})
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_timeout(250)
    button = page.locator('[data-ore-discovery-continue]')
    button.scroll_into_view_if_needed()
    bounds = button.bounding_box()
    assert 0 <= bounds['x'] and bounds['x']+bounds['width'] <= 390
    assert page.evaluate('getComputedStyle(document.querySelector("#ore-discovery img")).animationName') == 'none'
    page.screenshot(path=str(OUT / 'trellium-phone.png'))
    page.keyboard.press('Tab')
    assert page.evaluate('document.activeElement.matches("[data-ore-discovery-continue]")')
    page.keyboard.press('Enter')
    card.wait_for(state='hidden')
    page.wait_for_function('()=>!__discoveryState.miningOperation')
    # Exercise the remaining artwork and descriptions through real durable receipts.
    page.set_viewport_size({'width': 1280, 'height': 850})
    page.emulate_media(reduced_motion='no-preference')
    all_ores = page.evaluate('Object.keys(nativeRegionalMinerals.ores)')
    for ore in all_ores:
        if page.evaluate('(type)=>__discoveryState.asteroidKnowledge.knownTypes.includes(type)', ore):
            continue
        result = page.evaluate('''type=>{
          const s=__discoveryState,r=nativeSolAsteroids.forSystem(34).find(r=>r.oreType===type&&!s.minedAsteroids.includes(r.slotId));
          const result=nativeAsteroidCombat.completeMining(s,r,null,{player:true});
          if(!result.ok)throw Error('Unable to prepare discovery '+type);
          nativeSaveStorage.write(s);nativeOreDiscovery.request(s);return nativeRegionalMinerals.ores[type];
        }''', ore)
        card.wait_for(state='visible')
        page.wait_for_function('()=>document.querySelector("#ore-discovery img").naturalWidth>0&&!document.querySelector("#ore-discovery img").hidden')
        assert card.get_attribute('data-ore') == ore
        assert card.locator('[data-ore-use]').inner_text() == result['use']
        if ore in ['aetherium', 'stellarium']:
            page.wait_for_timeout(1000)
            page.screenshot(path=str(OUT / (ore+'-discovered.png')))
        page.locator('[data-ore-discovery-continue]').click()
        card.wait_for(state='hidden')
    assert not errors, errors
    assert not failed, failed
    report = {'passed': True, 'realNewOreReveal': True, 'commonOreArt': True, 'correctUses': True,
              'permanentDetection': True, 'pauseAndInputGate': True, 'discoveryChime': True,
              'unreadReload': True, 'acknowledgementSaved': True, 'deniedSaveRetainsReveal': True, 'noRepeatForSameOre': True,
              'phoneAndReducedMotion': True, 'allTenOreImagesAndUses': all_ores, 'javascriptErrors': errors, 'failedResponses': failed}
    (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report))
    browser.close()
