"""Real planet trading, rejection of equipment sales, and orbital equipment purchases."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results' / 'planet-markets'
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('GAME_BASE_URL', 'http://127.0.0.1:7790').rstrip('/')
errors = []
report = {}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
    page = browser.new_page(viewport={'width': 1280, 'height': 850})
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '/html-games/broken-mirror-port/index.html?devFleet=off')
    page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden', timeout=90000)
    page.evaluate('''()=>{
      startNativeDevGame();const s=nativeNpcDev.getState();window.__marketState=s;
      Object.assign(s,{devMode:false,latinum:100000,dilithium:100,deuranium:20,antimatter:80,food:40,minerals:{trellium:50,tritanium:50,gallicite:50,benamite:20,deuranium:20},stocks:{Deuranium:40,Antimatter:40,Dilithium:40,Food:40},system:1,localBody:3,localBodySystem:1,localCruise:null,arrivalApproach:null,landed:false});
      const openHub=nativeSystemHub.open,openPlanet=nativePlanetEncounter.open;
      nativeSystemHub.open=(bridge,...args)=>{window.__marketHub=bridge;return openHub(bridge,...args);};
      nativePlanetEncounter.open=(bridge,...args)=>{window.__marketPlanet=bridge;return openPlanet(bridge,...args);};
      window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
      window.__visitMarket=(system,port)=>{
        nativePlanetEncounter.close(false);nativeSystemHub.close(false);
        Object.assign(s,{system,localBody:port,localBodySystem:system,localSystemVersion:2,localCruise:null,arrivalApproach:null,landed:false});
        nativeSystemCatalog.initialize(s);nativeShipMotion.stop(s);nativeShipSystems.invalidate(s);
        __marketHub.openEncounter();
      };
    }''')
    page.locator('#tradeBtn').click()
    assert page.locator('#system-hub [data-tab="shipyard"], #system-hub [data-ship], #system-hub [data-upgrade-mineral]').count() == 0
    page.locator('#system-hub [data-tab="services"]').click()
    page.locator('[data-view-tab="shop"]').click()
    assert page.locator('[data-shop-category]').evaluate_all('(nodes)=>nodes.map(n=>n.dataset.shopCategory)') == ['goods', 'ores']
    before = page.evaluate('({money:__marketState.latinum,food:__marketState.food,stock:__marketState.stocks.Food,price:__marketPlanet.price("Food",3)})')
    page.locator('[data-trade-buy="Food"]').click()
    assert page.evaluate('__marketState.food') == before['food'] + 1
    assert page.evaluate('__marketState.latinum') == before['money'] - before['price']
    page.locator('[data-trade-sell="Food"]').click()
    assert page.evaluate('__marketState.food') == before['food']
    assert page.evaluate('__marketState.stocks.Food') == before['stock']
    page.screenshot(path=str(OUT / 'planet-trade-goods.png'))
    page.locator('[data-shop-category="ores"]').click()
    before_ore = page.evaluate('''()=>{
      const s=__marketState,m=nativeNpcLives.market(s,s.system,3);
      return {ore:s.minerals.trellium,money:s.latinum,treasury:m.credits,quote:nativeNpcLives.mineralQuote(s,'trellium',3).total};
    }''')
    page.locator('[data-sell-mineral="trellium"]').click()
    assert page.evaluate('__marketState.minerals.trellium') == before_ore['ore'] - 1
    assert page.evaluate('__marketState.latinum') == before_ore['money'] + before_ore['quote']
    assert page.evaluate('nativeNpcLives.market(__marketState,1,3).credits') == before_ore['treasury'] - before_ore['quote']
    raw = page.evaluate('__marketState.minerals.deuranium')
    supplies = page.evaluate('__marketState.deuranium')
    page.locator('[data-refine-deuranium]').click()
    assert page.evaluate('__marketState.minerals.deuranium') == raw - 1
    assert page.evaluate('__marketState.deuranium') == supplies + 1
    page.screenshot(path=str(OUT / 'planet-ores.png'))
    for system, port in [(1, 3), (1, 5), (11, 0), (43, 0), (53, 0)]:
        page.evaluate('([system,port])=>__visitMarket(system,port)', [system, port])
        page.locator('[data-view-tab="shop"]').click()
        assert page.locator('[data-shop-category="ships"], [data-shop-category="weapons"], [data-shop-category="equipment"], [data-shop-category="mining"], [data-buy-weapon], [data-buy-equipment], [data-buy-ship], [data-buy-mining], [data-upgrade-thrusters], [data-upgrade-mineral]').count() == 0
        # Stale controls and Dev mode still pass through the actual purchase guard.
        rejected = page.evaluate('''port=>{
          const s=__marketState,normal=s.devMode,results=[];
          const snapshot=()=>JSON.stringify({money:s.latinum,ship:s.shipType,gear:s.shipEquipment,minerals:s.minerals,refit:s.shipRefit,thrusters:s.shipThrusters});
          for(const devMode of [false,true]){
            s.devMode=devMode;const before=snapshot();
            for(const [key,args] of [['buyShip',[7,port]],['buyWeapon',[1,port]],['buyEquipment',['mining-laser',port]],['buyMiningTool',[port]],['upgradeMinerals',['hull',port]],['upgradeThrusters',[port]]]){
              const result=__marketPlanet[key](...args);results.push({key,ok:result.ok});
              if(result.ok||snapshot()!==before)throw Error('Planet equipment transaction accepted or mutated state: '+key);
            }
          }
          s.devMode=normal;return results;
        }''', port)
        assert all(not row['ok'] for row in rejected)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.locator('[data-shop-category="ores"]').click()
    page.locator('[data-refine-deuranium]').scroll_into_view_if_needed()
    rect = page.locator('[data-refine-deuranium]').bounding_box()
    assert 0 <= rect['x'] and rect['x'] + rect['width'] <= 390
    assert 0 <= rect['y'] and rect['y'] + rect['height'] <= 844
    page.screenshot(path=str(OUT / 'planet-ores-compact.png'))
    # The existing physical shipyard berth owns hardware purchases and saving.
    page.set_viewport_size({'width': 1280, 'height': 850})
    page.evaluate('''()=>{
      const s=__marketState;nativePlanetEncounter.close(false);
      Object.assign(s,{system:1,localBody:5,localBodySystem:1,phase:'flight',landed:false});nativeSystemCatalog.initialize(s);
      const p=nativeShipyardServices.plan(s);Object.assign(s,{x:p.x,y:p.y,angle:p.heading,phase:'docked',landed:true,speed:0,vx:0,vy:0});
      s.shipyardDock={version:1,station:'mars-earth-shipyard-01',system:1,phase:'docked',plan:p,startedAt:nativeSimulation.seconds(s)};
      nativeShipyardServices.restore();
    }''')
    page.wait_for_function('()=>nativeShipyardServices.active&&nativeShipyardServices.docked')
    page.locator('[data-yard-tab="tools"]').click()
    wallet = page.evaluate('__marketState.latinum')
    count = page.evaluate('Object.values(__marketState.shipEquipment.instances).filter(e=>e.modelId==="mining-laser").length')
    price = page.evaluate('nativeShipEquipment.model("mining-laser").price')
    page.locator('[data-yard-action="buy"][data-model="mining-laser"]').click()
    assert page.evaluate('__marketState.latinum') == wallet - price
    assert page.evaluate('Object.values(__marketState.shipEquipment.instances).filter(e=>e.modelId==="mining-laser").length') == count + 1
    assert page.evaluate('nativeSaveStorage.read("normal").latinum') == wallet - price
    page.screenshot(path=str(OUT / 'shipyard-equipment-store.png'))
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(250)
    page.screenshot(path=str(OUT / 'shipyard-equipment-store-compact.png'))
    store = page.locator('#shipyard-services [data-yard-tab="tools"]').bounding_box()
    assert store and store['x'] >= 0 and store['x'] + store['width'] <= 390, page.locator('#shipyard-services').evaluate('(n)=>({hidden:n.hidden,screen:n.dataset.screen,text:n.innerText})')
    page.locator('[data-yard-action="buy"][data-model="advanced-shield"]').scroll_into_view_if_needed()
    last = page.locator('[data-yard-action="buy"][data-model="advanced-shield"]').bounding_box()
    assert 0 <= last['x'] and last['x'] + last['width'] <= 390
    assert 0 <= last['y'] and last['y'] + last['height'] <= 844
    page.screenshot(path=str(OUT / 'shipyard-equipment-store-compact.png'))
    page.set_viewport_size({'width': 1280, 'height': 850})
    page.locator('[data-yard-tab="weapons"]').click()
    wallet = page.evaluate('__marketState.latinum')
    price = page.evaluate('nativeShipyardRefits.weapons[0].price')
    page.locator('[data-yard-action="buy"][data-model="1001"]').click()
    assert page.evaluate('__marketState.latinum') == wallet - price
    assert not errors, errors
    report.update(passed=True, commodityBuySell=True, fundedOreSale=True, refinery=True, planetsChecked=5, purchasesRejectedInNormalAndDev=True, orbitalMiningPurchase=True, orbitalWeaponPurchase=True, errors=errors)
    (OUT / 'report.json').write_text(json.dumps(report, indent=2))
    browser.close()
    print(json.dumps(report))
