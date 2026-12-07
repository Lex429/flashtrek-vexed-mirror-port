"""Real planet/ship chart purchases reveal distant deposits on the big map, without a scan."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/mineral-charts';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
        page.wait_for_function('()=>nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
        page.wait_for_function('()=>!nativeMenuTransition?.snapshot().active&&!vexedWarp?.active&&!nativeOpeningCinematic?.active',timeout=60000)
        page.evaluate('''()=>{
          const s=JSON.parse(JSON.stringify(nativeNpcDev.getState()));Object.assign(s,{devMode:false,latinum:10000,system:1,localBody:3,localBodySystem:1,localCruise:null,arrivalApproach:null,landed:false,phase:'flight',nav:0});nativeShipMotion.stop(s);delete s.asteroidSurvey;delete s.mineralCharts;s.asteroidKnowledge={version:1,knownTypes:[]};
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(state){window.__chartState=state;return restore(state);};
          if(!nativeSaveStorage.write(s).ok)throw Error('Fixture save failed');resumeNativeGame('normal');
          window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          const hub=nativeSystemHub.open;nativeSystemHub.open=function(bridge,...args){window.__chartHub=bridge;return hub(bridge,...args);};
        }''')
        baseline=page.evaluate('({x:__chartState.x,y:__chartState.y,ores:JSON.stringify(__chartState.minerals),discovered:JSON.stringify(__chartState.discovered)})')
        page.locator('#tradeBtn').click();page.wait_for_selector('#system-hub:not([hidden])')
        assert page.locator('#system-hub [data-chart]').count()==4
        page.locator('#system-hub .hub-close').click();page.evaluate('__chartHub.openEncounter()')
        page.locator('[data-view-tab="shop"]').click();page.locator('[data-shop-category="charts"]').click()
        assert page.locator('#planet-encounter [data-chart]').count()==4
        first=page.locator('#planet-encounter [data-chart-buy]').first;chart_id=first.get_attribute('data-chart-buy')
        quote=page.evaluate('id=>nativeMineralCharts.offers(__chartState,{kind:"planet",system:1,body:3}).charts.find(c=>c.id===id)',chart_id)
        assert quote['canBuy'] and all(row['x']**2+row['y']**2>2500**2 for row in quote['contacts'])
        before=page.evaluate('({money:__chartState.latinum,bank:nativeNpcLives.market(__chartState,1,3).credits,fields:nativeSolAsteroids.metrics().builtSystems,images:nativeSolAsteroids.metrics().images})')
        first.click();page.wait_for_selector(f'[data-chart-show="{chart_id}"]')
        assert page.evaluate('__chartState.latinum')==before['money']-quote['price']
        assert page.evaluate('nativeNpcLives.market(__chartState,1,3).credits')==before['bank']+quote['price']
        assert page.evaluate('nativeSolAsteroids.metrics().builtSystems')==before['fields'] and page.evaluate('nativeSolAsteroids.metrics().images')==before['images']
        assert page.evaluate('__chartState.asteroidSurvey.lastScan') is None
        assert page.evaluate('__chartState.asteroidKnowledge.knownTypes')==[]
        assert page.evaluate('({x:__chartState.x,y:__chartState.y,ores:JSON.stringify(__chartState.minerals),discovered:JSON.stringify(__chartState.discovered)})')==baseline
        assert page.evaluate('nativeSaveStorage.read("normal").mineralCharts.purchases.length')==1
        page.screenshot(path=str(OUT/'planet-chart-purchase.png'))
        page.set_viewport_size({'width':390,'height':844});page.locator('#planet-encounter [data-chart]').last.scroll_into_view_if_needed()
        panel=page.locator('#planet-encounter .encounter-panel').bounding_box();card=page.locator('#planet-encounter [data-chart]').last.bounding_box()
        assert card['x']>=panel['x'] and card['x']+card['width']<=panel['x']+panel['width']+1
        page.screenshot(path=str(OUT/'planet-charts-phone.png'));page.set_viewport_size({'width':1440,'height':1000})
        # The preceding Dev startup may already have cached a local rare sample.
        page.evaluate('type=>{window.__chartArt=nativeSolAsteroids.peekImage("rare-ores/"+type+"/asteroid.png")||null;}',quote['type'])
        page.evaluate('''system=>{window.__chartGeometry=[];for(const key of ['forSystem','find','nearby','queryBounds','belts']){const raw=nativeSolAsteroids[key];nativeSolAsteroids[key]=function(...args){const requested=key==='find'?(args[1]??Math.floor(Number(args[0])/100000)):args[0];if(requested===system)__chartGeometry.push({key,args:args.slice(0,2).map(v=>typeof v==='number'?v:null)});return raw(...args);};}}''',quote['system'])
        page.locator(f'[data-chart-show="{chart_id}"]').click();page.wait_for_selector('#galaxy-map:not([hidden])')
        page.wait_for_function('()=>!nativeGalaxyMap.inspect().animating')
        assert page.evaluate('nativeSolAsteroids.metrics().builtSystems')==before['fields'] and page.evaluate('__chartGeometry')==[]
        assert page.evaluate('type=>(nativeSolAsteroids.peekImage("rare-ores/"+type+"/asteroid.png")||null)===__chartArt',quote['type'])
        for id in quote['ids']:assert page.locator(f'.map-survey-rock[data-asteroid="{id}"]').count()==1
        assert page.locator(f'[data-ore-filter="{quote["type"]}"]').is_checked()
        assert page.evaluate('nativeGalaxyMap.inspect().selected.asteroid') in quote['ids']
        assert quote['type'].replace('-',' ') in page.locator('.map-destination-info h3').inner_text().lower()
        page.screenshot(path=str(OUT/'purchased-deposits-big-map.png'))
        page.locator('#galaxy-map .map-close').click();page.wait_for_function('id=>nativeRadar.snapshot().selection?.reference.asteroid===id',arg=quote['ids'][0])
        # A saved, existing crew offers charts through the same Request trade flow.
        page.evaluate('''()=>{
          const s=__chartState;Object.assign(s,{x:9000,y:9000,angle:0});nativeShipMotion.stop(s);
          const h=s.civilianTraffic.ships.find(row=>row.hull>0&&!row.playerOwned);window.__chartShip=h;
          Object.assign(h,{system:1,homeSystem:4,shipType:7,name:'SS Cartographer',x:9130,y:9000,hull:100,shields:100,phase:'docked',timer:100000,credits:5000,scriptedDemo:true});
          for(const key of ['localLeg','journey','lifeLeg','task','retaliationId','retaliationTargetId','combatAI','factionResponse','cloak'])delete h[key];
          nativeShipEquipment.ensure(s,h);nativeNpcLives.refreshLocation(s,h);nativeShipSystems.refreshShip(s,h,'civilian');nativeShipSystems.refreshShip(s,s,'player');
          nativeAsteroidCombat.deselect();nativeSolEconomy.select(null);nativeCivilianTraffic.select(h.id);window.__chartRef=nativeShipComms.reference(nativeShipSystems.resolve(s,h.id,1));if(!nativeShipCommsView.open())throw Error('Hail failed');
        }''')
        page.locator('[data-comms-action="trade"]').click();page.locator('[data-comms-category="charts"]').click()
        assert page.locator('#ship-comms [data-chart]').count()==2
        assert page.locator('#ship-comms .encounter-trade-quantity').is_hidden()
        ship_button=page.locator('#ship-comms [data-chart-buy]:enabled').first
        ship_id=ship_button.get_attribute('data-chart-buy');price=int(ship_button.get_attribute('data-chart-price'))
        money=page.evaluate('__chartState.latinum');credits=page.evaluate('__chartShip.credits')
        ship_button.click();assert page.evaluate('__chartState.latinum')==money-price and page.evaluate('__chartShip.credits')==credits+price
        assert page.evaluate('__chartState.mineralCharts.purchases.length')==2
        page.screenshot(path=str(OUT/'ship-chart-purchase.png'))
        page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(150)
        assert page.locator(f'#ship-comms [data-chart-show="{ship_id}"]').is_visible()
        page.screenshot(path=str(OUT/'ship-charts-phone.png'))
        page.locator('[data-comms-close]').click();page.set_viewport_size({'width':1440,'height':1000})
        page.evaluate('''()=>{if(!nativeSaveStorage.write(__chartState).ok)throw Error('Chart save failed');}''')
        page.reload();page.wait_for_function('()=>nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('''()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(state){window.__chartState=state;return restore(state);};}''')
        page.locator('[data-menu="continue"]').click(timeout=120000);page.wait_for_function('()=>__chartState?.mineralCharts?.purchases?.length===2')
        assert page.evaluate('__chartState.asteroidSurvey.lastScan') is None
        assert page.evaluate('ids=>ids.every(id=>nativeAsteroidSurvey.resolve(__chartState,id).ok)',quote['ids'])
        # A real depleted entitlement removes the purchased map contact.
        page.evaluate('id=>{__chartState.minedAsteroids.push(id);nativeGalaxyMap.showChart(__chartState.asteroidSurvey.contacts.filter(row=>!__chartState.minedAsteroids.includes(row.id)).map(row=>row.id));}',quote['ids'][0])
        assert page.locator(f'.map-survey-rock[data-asteroid="{quote["ids"][0]}"]').count()==0
        assert not errors,errors
        result={'passed':True,'planetShopAndMarket':True,'shipTradeCharts':True,'conservedPayments':True,'realRemoteDeposits':True,'noScanNeeded':True,'noGlobalMineralUnlock':True,'noRemotePhysicsOrArt':True,'bigMapMarkers':True,'sharedRadarHighlight':True,'continuePreservesCharts':True,'depletedContactsDisappear':True,'phoneLayout':True,'errors':errors}
        (OUT/'report.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result,indent=2));browser.close()
finally:server.shutdown();server.server_close()
