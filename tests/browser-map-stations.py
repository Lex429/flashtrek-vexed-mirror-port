"""Station filters use the existing destination footer and shared travel controls."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'map-stations'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*_args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge')
        browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
        page.wait_for_function('()=>!window.nativeMenuTransition?.snapshot().active&&!window.vexedWarp?.active&&!window.nativeOpeningCinematic?.active',timeout=60000)
        baseline=page.evaluate('''()=>{
          window.__stationState=nativeNpcDev.getState();window.__stationSimulation=nativeSimulation;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          return {x:__stationState.x,y:__stationState.y,day:__stationState.day,latinum:__stationState.latinum,crew:__stationState.civilianTraffic.ships.length,hull:__stationState.hull};
        }''')
        page.locator('#space').focus();page.keyboard.press('m')
        def view():
            page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
            return page.evaluate('''()=>{const m=nativeGalaxyMap.inspect(),r=document.querySelector('.map-chart').getBoundingClientRect();return {camera:m.camera,goal:m.goal,chart:{x:r.x,y:r.y,width:r.width,height:r.height},footer:document.querySelector('.map-destination').getBoundingClientRect().height};}''')
        def unchanged(before):
            after=view();assert after==before,{'before':before,'after':after}
        def open_stations():
            if page.locator('.map-station-toggle').get_attribute('aria-expanded')=='false':page.locator('.map-station-toggle').click()
        assert page.locator('.map-layer-rail button').count()==2
        assert page.locator('.map-layer-rail').bounding_box()['width']==40
        bounds=page.locator('.map-chart').bounding_box();x,y=bounds['width']*.7,bounds['y']+bounds['height']*.45
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+70,y+30,steps=4);page.mouse.up()
        stationary=view();open_stations();unchanged(stationary)
        assert page.evaluate('nativeGalaxyMap.inspect().stations.count')==21
        assert not page.locator('#map-asteroid-content').is_visible()
        page.screenshot(path=str(OUT/'stations-menu.png'))
        assert page.locator('[data-station-result], [data-station-search], [data-station-more]').count()==0
        assert page.locator('#map-station-content').bounding_box()['height']<260
        assert page.locator('.map-station-detail, [data-station-action]').count()==0
        page.evaluate("window.__stationFooterButtons=[...document.querySelectorAll('.map-actions button')]")
        # Each facility feeds the same footer and controls, including real mouse selection.
        page.locator('[data-map-view="galaxy"]').dispatch_event('click');stationary=view()
        assert page.locator('[data-station]').count()==21
        def select_station(id):
            page.locator(f'[data-station="{id}"]').dispatch_event('keydown',{'key':'Enter'})
        page.locator('[data-station-close]').click();unchanged(stationary)
        page.locator('[data-station="yard:mars-earth-shipyard-01"]').click();unchanged(stationary)
        assert page.locator('.map-destination-heading h3').inner_text()=='Mars Orbital Shipyard'
        assert page.evaluate('nativeGalaxyMap.inspect().selected')=={'system':1,'station':'yard:mars-earth-shipyard-01'}
        assert page.locator('[data-action="cruise"]').is_enabled()
        assert page.locator('[data-action="warp"]').is_hidden()
        assert 'Ships, equipment and upgrades' in page.locator('.map-system-facts').inner_text()
        page.locator('[data-action="marker"]').click();unchanged(stationary)
        assert page.locator('[data-station="yard:mars-earth-shipyard-01"] .map-saved-marker').count()==1
        assert page.evaluate('JSON.parse(localStorage.getItem("broken-mirror-map-markers"))["station:yard:mars-earth-shipyard-01"]')
        page.screenshot(path=str(OUT/'mars-shared-footer.png'))
        # A planet click replaces the facility destination and its highlight.
        page.locator('.map-destination-node[data-system="1"][data-body="3"]').dispatch_event('keydown',{'key':'Enter'});unchanged(stationary)
        assert page.locator('.map-destination-heading h3').inner_text()=='Earth'
        assert page.evaluate('nativeGalaxyMap.inspect().selected')=={'system':1,'body':3}
        assert page.locator('[data-station].selected').count()==0
        select_station('yard:mars-earth-shipyard-01');unchanged(stationary)
        # The existing navigation button tracks this exact facility, with its verified save.
        page.locator('[data-action="navigate"]').click()
        assert not page.evaluate('nativeGalaxyMap.isOpen')
        assert page.evaluate('nativeManualFlight.guidance(__stationState).kind')=='station'
        assert page.evaluate('nativeSaveStorage.read("dev").stationNavTarget')=='yard:mars-earth-shipyard-01'
        page.locator('#mapBtn').click();open_stations();page.locator('[data-map-view="galaxy"]').dispatch_event('click');stationary=view()
        page.locator('[data-station-filter="all"]').uncheck();page.locator('[data-station-filter="shipyard"]').check();unchanged(stationary)
        assert page.locator('[data-station]').count()==17
        page.locator('[data-station-filter="construction"]').check();assert page.locator('[data-station]').count()==18
        page.locator('[data-station-filter="shipyard"]').uncheck();assert page.locator('[data-station]').count()==1
        select_station('earth-heavy-shipyard');unchanged(stationary)
        assert page.locator('.map-destination-heading h3').inner_text()=='Earth Heavy Shipyard'
        assert page.evaluate('document.activeElement.dataset.action')=='cruise'
        # Filtering controls visibility and leaves the chosen destination intact.
        page.locator('[data-station-filter="construction"]').uncheck();unchanged(stationary)
        assert page.locator('[data-station]').count()==0
        assert page.locator('.map-destination-heading h3').inner_text()=='Earth Heavy Shipyard'
        page.locator('[data-station-filter="station"]').check();assert page.locator('[data-station]').count()==3
        select_station('body:90:0');with_quote=view()
        assert with_quote['camera']==stationary['camera'] and with_quote['goal']==stationary['goal'] and with_quote['chart']['width']==stationary['chart']['width']
        assert page.locator('.map-warp-fuel').is_visible() and page.locator('[data-warp-fuel="cost"]').inner_text()=='0 t'
        stationary=with_quote
        assert page.locator('.map-destination-heading h3').inner_text()=='Clarus Exchange'
        assert page.locator('[data-action="warp"]').is_enabled()
        assert page.locator('[data-action="cruise"]').is_hidden()
        assert page.locator('.map-destination-node[data-system="90"][data-body="0"]').count()==0
        page.locator('.map-asteroid-toggle').click();unchanged(stationary)
        assert not page.locator('#map-station-content').is_visible()
        page.locator('[data-survey-scan]').click();page.locator('.map-survey-cluster').first.dispatch_event('keydown',{'key':'Enter'});without_quote=view()
        assert without_quote['camera']==stationary['camera'] and without_quote['goal']==stationary['goal'] and without_quote['chart']['width']==stationary['chart']['width']
        assert page.locator('.map-warp-fuel').is_hidden()
        page.locator('[data-action="navigate"]').click()
        assert page.evaluate('__stationState.stationNavTarget') is None
        page.locator('#mapBtn').click();page.locator('[data-map-view="galaxy"]').dispatch_event('click');stationary=view()
        page.evaluate('nativeGalaxyMap.controller({pressed:[5],held:[],direction:null},performance.now())');unchanged(stationary)
        assert page.evaluate('document.activeElement.hasAttribute("data-station-filter")')
        assert not page.locator('#map-asteroid-content').is_visible() and not page.locator('.map-asteroid-detail').is_visible()
        page.locator('[data-station-filter="all"]').check();page.locator('[data-station-filter="all"]').focus()
        page.evaluate('nativeGalaxyMap.controller({pressed:[0],held:[],direction:null},performance.now())')
        assert page.locator('[data-station]').count()==0;unchanged(stationary)
        page.evaluate('nativeGalaxyMap.controller({pressed:[0],held:[],direction:null},performance.now())')
        assert page.locator('[data-station]').count()==21;unchanged(stationary)
        select_station('earth-heavy-shipyard');unchanged(stationary)
        assert page.evaluate('__stationFooterButtons.every((b,i)=>b===document.querySelectorAll(".map-actions button")[i])')
        assert page.locator('[data-action="cruise"], [data-action="warp"]').count()==2
        after=page.evaluate('({x:__stationState.x,y:__stationState.y,day:__stationState.day,latinum:__stationState.latinum,crew:__stationState.civilianTraffic.ships.length,hull:__stationState.hull})');assert after==baseline
        page.locator('[data-action="navigate"]').click()
        assert page.evaluate('__stationState.asteroidSurvey.target') is None
        assert page.evaluate('nativeSaveStorage.read("dev").stationNavTarget')=='earth-heavy-shipyard'
        page.locator('#mapBtn').click();open_stations();page.locator('[data-map-view="galaxy"]').dispatch_event('click')
        page.evaluate('()=>{__stationState.devMode=false;__stationState.discovered=[1];nativeGalaxyMap.refresh();}')
        assert page.locator('[data-station]').count()==2
        assert not page.evaluate('nativeNavigation.call("station-track","yard:romulus-naval-yard").ok')
        for width,height in [(900,650),(390,844),(700,420)]:
            page.set_viewport_size({'width':width,'height':height});stationary=view();open_stations();unchanged(stationary)
            assert page.locator('.map-layer-rail').bounding_box()['width']==40
            menu=page.locator('#map-station-content').bounding_box();assert menu and menu['width']==174 and menu['x']>=0 and menu['x']+menu['width']<=width
            select_station('earth-heavy-shipyard');unchanged(stationary)
            assert page.locator('.map-station-detail, [data-station-action]').count()==0
            assert page.locator('[data-action="cruise"]').is_enabled()
            button=page.locator('[data-action="cruise"]').bounding_box();assert button and button['x']>=0 and button['x']+button['width']<=width and button['y']+button['height']<=height
            page.screenshot(path=str(OUT/f'shared-footer-{width}x{height}.png'))
            page.locator('[data-station-close]').click();unchanged(stationary)
        page.set_viewport_size({'width':1440,'height':950});page.keyboard.press('Escape')
        # Exercise the actual saved cruise and shared flight owner, then warp.
        page.evaluate("""()=>{
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(s){window.__stationState=s;return restore(s);};
          const storage=nativeSaveStorage;window.nativeSaveStorage={...storage,async writeAsync(s,...args){window.__stationState=s;return storage.writeAsync(s,...args);}};
          const s=__stationState,station=nativeStationNavigation.resolve({...s,devMode:true},'earth-heavy-shipyard'),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);
          Object.assign(s,{devMode:true,system:1,localBody:3,localBodySystem:1,x:station.local.x-earth.x-800,y:station.local.y-earth.y-400,localCruise:null,landed:false});
          nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);if(!nativeSaveStorage.write(s).ok)throw Error('Fixture save failed');resumeNativeGame('dev');
          window.nativeSimulation=__stationSimulation;nativeSimulationHost.checkpoint();
        }""")
        page.wait_for_function('()=>!window.nativeMenuTransition?.snapshot().active',timeout=60000)
        fuel=page.evaluate('__stationState.antimatter')
        page.locator('#mapBtn').click();open_stations();select_station('earth-heavy-shipyard')
        page.locator('[data-action="cruise"]').click()
        page.wait_for_selector('#cruise-controls:not([hidden])')
        assert 'Earth Heavy Shipyard' in page.locator('.cruise-destination').inner_text()
        assert not page.evaluate('nativeGalaxyMap.isOpen')
        assert page.evaluate('nativeSaveStorage.read("dev").localCruise.station')=='earth-heavy-shipyard'
        page.evaluate('resumeNativeGame("dev")')
        assert page.evaluate('__stationState.localCruise.station')=='earth-heavy-shipyard'
        page.wait_for_function('()=>!__stationState.localCruise',timeout=60000)
        arrival=page.evaluate("""()=>{const d=nativeNavigation.destination(__stationState,{station:'earth-heavy-shipyard'});return {distance:d.distance,clearance:d.clearance,landed:__stationState.landed,fuel:__stationState.antimatter,target:__stationState.stationNavTarget};}""")
        assert arrival['distance']<=arrival['clearance']+8 and not arrival['landed'] and arrival['fuel']==fuel,arrival
        assert arrival['target']=='earth-heavy-shipyard'
        page.locator('#mapBtn').click();page.locator('[data-map-view="galaxy"]').dispatch_event("click");open_stations()
        select_station('yard:romulus-naval-yard');page.screenshot(path=str(OUT/'warp-station.png'))
        assert page.locator('[data-action="warp"]').is_enabled()
        page.locator('[data-action="warp"]').click()
        page.wait_for_function('()=>vexedWarp.assetsReady||vexedWarp.phase==="error"',timeout=120000)
        assert page.evaluate('vexedWarp.assetsReady'),page.evaluate('vexedWarp.snapshot()')
        warped=page.evaluate("""()=>{const r=vexedWarp.report,d=nativeNavigation.destination(__stationState,{station:r.destinationStationId}),parent=vexedSolFlight.bodyPosition(d.body),ship=vexedSolFlight.shipPosition(__stationState);return {id:r.destinationStationId,name:r.destinationName,distance:d.distance,parentDistance:Math.hypot(parent.x-ship.x,parent.y-ship.y),saved:nativeSaveStorage.read('dev').pendingTransit.report.destinationStationId};}""")
        assert warped['id']==warped['saved']=='yard:romulus-naval-yard' and warped['name']=='Romulus Naval Yard',warped
        assert warped['distance']<1000 and warped['parentDistance']>1000,warped
        page.locator('.warp-continue').click();page.wait_for_function('()=>!vexedWarp.active||vexedWarp.phase==="error"',timeout=60000)
        assert page.evaluate('vexedWarp.phase')=='idle'
        page.wait_for_function('()=>!__stationState.arrivalApproach',timeout=60000)
        assert page.evaluate('__stationState.stationNavTarget')=='yard:romulus-naval-yard'
        assert page.evaluate('__stationState.civilianTraffic.ships.length')==840
        assert not errors,errors
        report={'passed':True,'knownFacilities':21,'normalSolFacilities':2,'togglesOnly':True,'sharedFooterAndButtons':True,'noStationDetailsPanel':True,'mapViewPreserved':True,'localStationCruiseAndReload':arrival,'exactStationWarp':warped,'responsiveLayouts':3,'errors':errors}
        (OUT/'results.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report,indent=2));browser.close()
finally:
    server.shutdown();server.server_close()
