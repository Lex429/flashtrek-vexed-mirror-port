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
    def check_payment(amount, root='#planet-encounter'):
        page.wait_for_function('''([root,amount])=>{
          const label=document.querySelector(root+' [data-payment-amount]');
          return label?.dataset.paymentAmount===String(amount)&&label.textContent==='+'+amount.toLocaleString();
        }''', arg=[root,amount])
        receipt=page.locator(root+' .encounter-cargo-paid')
        assert receipt.count()==1 and receipt.is_visible()
        assert 'LATINUM RECEIVED' in receipt.inner_text()
        assert receipt.evaluate('(node)=>getComputedStyle(node).pointerEvents')=='none'
        box=receipt.bounding_box()
        panel=page.locator(root+(' .hub-shell' if root=='#system-hub' else ' .encounter-panel')).bounding_box()
        assert box['x']>=panel['x'] and box['x']+box['width']<=panel['x']+panel['width'],(box,panel)
        assert box['y']>=panel['y'] and box['y']+box['height']<=panel['y']+panel['height'],(box,panel)
    def check_icons(selector, count):
        page.wait_for_function('''selector=>{
          const rows=[...document.querySelectorAll(selector)];
          for(const row of rows){const image=row.querySelector('.port-item>img');if(!image)throw Error('Missing icon: '+row.innerText);}
          return rows.length>0&&rows.every(row=>{const image=row.querySelector('.port-item>img');return image?.complete&&image.naturalWidth>0;});
        }''', arg=selector)
        items=page.locator(selector).evaluate_all('''rows=>rows.map(row=>{
          const image=row.querySelector('.port-item>img'),button=row.querySelector('[data-trade-buy],[data-buy],[data-sell-mineral]');
          const ore=button?.dataset.sellMineral,resource=(button?.dataset.tradeBuy||button?.dataset.buy||'').toLowerCase();
          const expected=ore?nativeOutfittingView.minerals[ore]?.icon||nativeRegionalMinerals.ores[ore]?.icon:resource?nativeOutfittingView.resources[resource]:null;
          const r=row.getBoundingClientRect(),i=image.getBoundingClientRect();
          return {name:button?.dataset.sellMineral||button?.dataset.tradeBuy||button?.dataset.buy||row.querySelector('strong').innerText,
            correct:!expected||image.getAttribute('src')===expected,
            fits:i.width>=24&&i.height>=24&&i.left>=r.left&&i.right<=r.right&&i.top>=r.top&&i.bottom<=r.bottom,
            src:image.getAttribute('src')};
        })''')
        assert len(items)==count and all(item['correct'] and item['fits'] for item in items),items
        return items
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
    page.evaluate('()=>vexedSolFlight.setTarget(3,1)')
    page.locator('#tradeBtn').click()
    page.wait_for_function('()=>nativeGameSounds.snapshot().decoded.includes("payment")',timeout=30000)
    assert page.locator('#system-hub [data-tab="shipyard"], #system-hub [data-ship], #system-hub [data-upgrade-mineral]').count() == 0
    report['marketIcons']=check_icons('#system-hub .hub-market-row',13)
    page.evaluate('()=>{__marketState.solFreightHold[0]=10;nativeSystemHub.open(__marketHub,"market");}')
    freight_before={'money':page.evaluate('__marketState.latinum'),'quote':int(page.locator('[data-freight-sell="0"]').get_attribute('data-quote'))}
    page.locator('[data-freight-sell="0"]').click()
    freight_received=page.evaluate('__marketState.latinum')-freight_before['money']
    assert freight_received==freight_before['quote'] and freight_received>0
    check_payment(freight_received,'#system-hub')
    page.screenshot(path=str(OUT/'freight-sale-paid.png'))
    hub_before=page.evaluate('__marketState.latinum')
    page.locator('#system-hub [data-sell="Food"]').click()
    check_payment(page.evaluate('__marketState.latinum')-hub_before,'#system-hub')
    hub_before=page.evaluate('__marketState.latinum')
    page.locator('#system-hub [data-mineral-amount="tritanium"]').fill('3')
    page.locator('#system-hub [data-sell-mineral="tritanium"]').click()
    check_payment(page.evaluate('__marketState.latinum')-hub_before,'#system-hub')
    page.evaluate('()=>nativeSystemHub.open(__marketHub,"services")')
    report['quickPurchaseIcons']=check_icons('#system-hub .hub-service-actions button[data-buy]',2)
    page.locator('#system-hub [data-tab="services"]').click()
    page.locator('[data-view-tab="shop"]').click()
    assert page.locator('[data-shop-category]').evaluate_all('(nodes)=>nodes.map(n=>n.dataset.shopCategory)') == ['goods', 'ores', 'charts']
    report['goodsIcons']=check_icons('#planet-encounter .encounter-trade-item',4)
    before = page.evaluate('({money:__marketState.latinum,food:__marketState.food,stock:__marketState.stocks.Food,price:__marketPlanet.price("Food",3)})')
    page.locator('[data-trade-buy="Food"]').click()
    assert page.locator('.encounter-cargo-paid').count()==0
    assert page.evaluate('__marketState.food') == before['food'] + 1
    assert page.evaluate('__marketState.latinum') == before['money'] - before['price']
    page.locator('[data-trade-sell="Food"]').click()
    check_payment(max(1,before['price']-4))
    assert page.evaluate('__marketState.food') == before['food']
    assert page.evaluate('__marketState.stocks.Food') == before['stock']
    page.screenshot(path=str(OUT / 'planet-trade-goods.png'))
    page.locator('[data-shop-category="ores"]').click()
    report['oreIcons']=check_icons('#planet-encounter .regional-mining .encounter-repair',10)
    before_ore = page.evaluate('''()=>{
      const s=__marketState,m=nativeNpcLives.market(s,s.system,3);
      return {ore:s.minerals.trellium,money:s.latinum,treasury:m.credits,quote:nativeNpcLives.mineralQuote(s,'trellium',3).total};
    }''')
    page.locator('[data-sell-mineral="trellium"]').click()
    check_payment(before_ore['quote'])
    assert page.evaluate('__marketState.minerals.trellium') == before_ore['ore'] - 1
    assert page.evaluate('__marketState.latinum') == before_ore['money'] + before_ore['quote']
    assert page.evaluate('nativeNpcLives.market(__marketState,1,3).credits') == before_ore['treasury'] - before_ore['quote']
    # An arbitrary amount updates only this row, without replacing the focused
    # input. One real transaction must transfer the exact ore, stock and money.
    amount=page.locator('[data-mineral-amount="trellium"]')
    amount.fill('17')
    assert amount.evaluate('(input)=>document.activeElement===input')
    assert page.locator('[data-sell-mineral="trellium"]').inner_text()=='Sell 17'
    assert page.locator('[data-mineral-amount="tritanium"]').input_value()=='1'
    bulk_before=page.evaluate('''()=>{const s=__marketState,m=nativeNpcLives.market(s,1,3),q=nativeNpcLives.mineralQuote(s,'trellium',3,17);return {ore:s.minerals.trellium,money:s.latinum,treasury:m.credits,stock:m.stock[0],total:q.total};}''')
    assert f"{bulk_before['total']:,}" in page.locator('[data-mineral-total="trellium"]').inner_text()
    page.locator('[data-sell-mineral="trellium"]').click()
    check_payment(bulk_before['total'])
    page.screenshot(path=str(OUT/'ore-sale-paid.png'))
    assert page.evaluate('__marketState.minerals.trellium')==bulk_before['ore']-17
    assert page.evaluate('__marketState.latinum')==bulk_before['money']+bulk_before['total']
    assert page.evaluate('nativeNpcLives.market(__marketState,1,3).stock[0]')==bulk_before['stock']+17
    assert page.evaluate('nativeNpcLives.market(__marketState,1,3).credits')==bulk_before['treasury']-bulk_before['total']
    assert page.evaluate('nativeSaveStorage.read("normal").minerals.trellium')==bulk_before['ore']-17
    assert page.evaluate('nativeSaveStorage.read("normal").latinum')==bulk_before['money']+bulk_before['total']
    page.wait_for_function('()=>!document.querySelector(".encounter-cargo-paid")')
    paid_before=page.evaluate('nativeGameSounds.snapshot().played.payment||0')
    stable=page.evaluate('JSON.stringify({ore:__marketState.minerals,money:__marketState.latinum,market:nativeNpcLives.market(__marketState,1,3)})')
    for invalid in ['', '0', '-1', '1.5', '999999999999999999']:
        amount.fill(invalid)
        assert page.locator('[data-sell-mineral="trellium"]').is_disabled(),invalid
        page.locator('[data-sell-mineral="trellium"]').evaluate('(button)=>button.onclick()')
        assert page.evaluate('JSON.stringify({ore:__marketState.minerals,money:__marketState.latinum,market:nativeNpcLives.market(__marketState,1,3)})')==stable
        assert page.locator('.encounter-cargo-paid').count()==0
        assert page.evaluate('nativeGameSounds.snapshot().played.payment||0')==paid_before
    page.locator('[data-mineral-max="trellium"]').click()
    assert amount.input_value()==str(bulk_before['ore']-17)
    page.locator('[data-sell-mineral="trellium"]').click()
    assert page.evaluate('__marketState.minerals.trellium')==0
    assert page.locator('[data-sell-mineral="trellium"]').is_disabled()
    # Max must not spend NPC escrow. Reuse this port's actual reservation balance.
    funds=page.evaluate('''()=>{const s=__marketState,m=nativeNpcLives.market(s,1,3),q=nativeNpcLives.mineralQuote(s,'tritanium',3);window.__refineryCredits=m.credits;m.credits=m.fundsReserved+q.unit*3-1;return {ore:s.minerals.tritanium,reserved:m.fundsReserved,money:s.latinum,unit:q.unit};}''')
    page.locator('[data-mineral-max="tritanium"]').click()
    assert page.locator('[data-mineral-amount="tritanium"]').input_value()=='2'
    page.locator('[data-sell-mineral="tritanium"]').click()
    assert page.evaluate('__marketState.minerals.tritanium')==funds['ore']-2
    assert page.evaluate('__marketState.latinum')==funds['money']+funds['unit']*2
    assert page.evaluate('nativeNpcLives.market(__marketState,1,3).fundsReserved')==funds['reserved']
    assert page.evaluate('nativeNpcLives.market(__marketState,1,3).credits')>=funds['reserved']
    # A second bounded fixture leaves only three storage units after incoming cargo.
    storage=page.evaluate('''()=>{const s=__marketState,m=nativeNpcLives.market(s,1,3);m.credits=__refineryCredits;window.__refineryStock=m.stock[0];m.stock[0]=9999-m.incoming[0]-3;return {ore:s.minerals.gallicite,money:s.latinum,unit:nativeNpcLives.mineralQuote(s,'gallicite',3).unit};}''')
    page.locator('[data-mineral-max="gallicite"]').click()
    assert page.locator('[data-mineral-amount="gallicite"]').input_value()=='3'
    page.locator('[data-sell-mineral="gallicite"]').click()
    assert page.evaluate('__marketState.minerals.gallicite')==storage['ore']-3
    assert page.evaluate('__marketState.latinum')==storage['money']+storage['unit']*3
    assert page.evaluate('(()=>{const m=nativeNpcLives.market(__marketState,1,3);return m.stock[0]+m.incoming[0];})()')==9999
    page.evaluate('()=>{nativeNpcLives.market(__marketState,1,3).stock[0]=__refineryStock;}')
    report['oreAmounts']={'arbitraryBulkSale':17,'exactPayoutAndStock':True,'saved':True,'invalidAmountsRejected':True,'maxRespectsOwnedOre':True,'maxRespectsEscrow':True,'maxRespectsIncomingStorage':True}
    raw = page.evaluate('__marketState.minerals.deuranium')
    supplies = page.evaluate('__marketState.deuranium')
    page.locator('[data-refine-deuranium]').click()
    assert page.evaluate('__marketState.minerals.deuranium') == raw - 1
    assert page.evaluate('__marketState.deuranium') == supplies + 1
    assert page.locator('.encounter-cargo-paid').count()==0
    page.screenshot(path=str(OUT / 'planet-ores.png'))
    for system, port in [(1, 3), (1, 5), (11, 0), (43, 0), (53, 0)]:
        page.evaluate('([system,port])=>__visitMarket(system,port)', [system, port])
        page.locator('[data-view-tab="shop"]').click()
        page.locator('[data-shop-category="goods"]').click()
        check_icons('#planet-encounter .encounter-trade-item',4)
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
    report['compactGoodsIcons']=check_icons('#planet-encounter .encounter-trade-item',4)
    page.screenshot(path=str(OUT / 'planet-trade-goods-compact.png'))
    page.locator('[data-shop-category="ores"]').click()
    report['compactOreIcons']=check_icons('#planet-encounter .regional-mining .encounter-repair',10)
    for selector in ['[data-mineral-amount="tritanium"]','[data-mineral-max="tritanium"]','[data-sell-mineral="tritanium"]']:
        page.locator(selector).scroll_into_view_if_needed()
        box=page.locator(selector).bounding_box()
        assert box and box['x']>=0 and box['x']+box['width']<=390,box
    page.locator('[data-mineral-amount="tritanium"]').fill('5')
    assert page.locator('[data-sell-mineral="tritanium"]').inner_text()=='Sell 5'
    page.emulate_media(reduced_motion='reduce')
    page.evaluate('nativeMenuSounds.setEnabled(false)')
    paid_before=page.evaluate('nativeGameSounds.snapshot().played.payment||0')
    compact_payment=page.evaluate('nativeNpcLives.mineralQuote(__marketState,"tritanium",0,5).total')
    page.locator('[data-sell-mineral="tritanium"]').click()
    check_payment(compact_payment)
    assert page.locator('.encounter-cargo-paid').evaluate('(node)=>getComputedStyle(node).animationName')=='none'
    assert page.evaluate('nativeGameSounds.snapshot().played.payment||0')==paid_before
    page.screenshot(path=str(OUT/'ore-sale-paid-compact.png'))
    page.locator('[data-shop-category="goods"]').click()
    assert page.locator('.encounter-cargo-paid').count()==0
    # A stale sale button and Dev's unlimited-resource response grant no payout.
    for dev in [False,True]:
        failed_before=page.evaluate('''dev=>{const s=__marketState;s.devMode=dev;window.__saleFood=s.food;s.food=dev?s.food:0;return s.latinum;}''',dev)
        page.locator('[data-trade-sell="Food"]').evaluate('(button)=>button.onclick()')
        assert page.evaluate('__marketState.latinum')==failed_before
        assert page.locator('.encounter-cargo-paid').count()==0
        page.evaluate('()=>{__marketState.food=__saleFood;__marketState.devMode=false;}')
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('nativeMenuSounds.setEnabled(true)')
    page.locator('[data-shop-category="ores"]').click()
    report['saleReceipts']={'sameDeliveryEffect':True,'oreBulkAmount':bulk_before['total'],'tradeGoods':True,'marketGoods':True,'marketFreight':True,'marketOres':True,'noPayoutForPurchasesOrFailures':True,'noFakeDevPayout':True,'muteRespected':True,'reducedMotionRespected':True,'compactLayout':True,'tabChangeClears':True}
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
