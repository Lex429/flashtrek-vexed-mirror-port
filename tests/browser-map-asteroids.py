"""Floating map rail, unchanged chart/camera, real scanning and durable tracking."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'map-asteroids'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*_args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge')
        browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.add_init_script(path=str(ROOT / "tests" / "ore-discovery-ack.js"))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
        page.wait_for_function('()=>window.nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
        page.wait_for_function('()=>!window.nativeMenuTransition?.snapshot().active&&!window.vexedWarp?.active&&!window.nativeOpeningCinematic?.active',timeout=60000)
        baseline=page.evaluate('''()=>{
          window.__surveyState=nativeNpcDev.getState();window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          __surveyState.asteroidKnowledge={version:1,knownTypes:[]};delete __surveyState.asteroidSurvey;
          return {x:__surveyState.x,y:__surveyState.y,day:__surveyState.day,latinum:__surveyState.latinum,crew:__surveyState.civilianTraffic.ships.length};
        }''')
        page.locator('#space').focus();page.keyboard.press('m')
        panel=page.locator('.map-asteroids')
        rail=page.locator('.map-layer-rail')
        assert panel.is_visible()
        assert rail.bounding_box()['width']==40
        assert not page.locator('#map-asteroid-content').is_visible()
        assert page.locator('.map-layer-rail button').count()==3
        def map_view():
            page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
            return page.evaluate('''()=>{
              const map=nativeGalaxyMap.inspect(),rect=document.querySelector('.map-chart').getBoundingClientRect();
              return {camera:map.camera,goal:map.goal,chart:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},
                footerHeight:document.querySelector('.map-destination').getBoundingClientRect().height};
            }''')
        def unchanged(before):
            after=map_view()
            assert after==before,{'before':before,'after':after}
        page.evaluate("window.__surveyFooterButtons=[...document.querySelectorAll('.map-actions button')]")
        # Panning first catches implicit ship-centering as well as resize/zoom.
        bounds=page.locator('.map-chart').bounding_box()
        x,y=bounds['x']+bounds['width']*.7,bounds['y']+bounds['height']*.45
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+80,y+35,steps=4);page.mouse.up()
        stationary=map_view()
        page.locator('.map-asteroid-toggle').click();unchanged(stationary)
        assert page.locator('[data-ore-filter]').count()==2,'Unknown minerals leaked into filter names'
        assert page.locator('[data-survey-result], [data-survey-more], .map-asteroid-detail, [data-survey-action]').count()==0
        assert page.locator('.map-survey-rock').count()==0
        page.locator('[data-survey-scan]').click();unchanged(stationary)
        page.wait_for_function('()=>nativeNavigation.call("asteroid-state").contacts.length>0')
        contacts=page.evaluate('nativeNavigation.call("asteroid-state").contacts')
        assert all(row['type']=='unknown' and row['distance']<=2500 for row in contacts)
        assert page.locator('[data-ore-filter]').count()==2 and page.locator('.map-survey-radius').count()==1
        assert page.locator('#map-asteroid-content').bounding_box()['height']<320
        # L1 opens the filters; Cross runs the same real scan command.
        for _ in range(2):page.evaluate('nativeGalaxyMap.controller({pressed:[4],held:[],direction:null},performance.now())')
        assert page.evaluate('document.activeElement.hasAttribute("data-survey-scan")')
        page.evaluate('nativeGalaxyMap.controller({pressed:[0],held:[],direction:null},performance.now())');unchanged(stationary)
        page.screenshot(path=str(OUT/'toggle-only-scan.png'))
        def select_asteroid(id):
            page.locator(f'[data-asteroid="{id}"]').dispatch_event('keydown',{'key':'Enter'})
        chosen=int(page.locator('.map-survey-rock').first.get_attribute('data-asteroid'))
        select_asteroid(chosen);unchanged(stationary)
        assert page.locator('.map-destination-heading h3').inner_text()=='Unknown asteroid'
        assert page.evaluate('nativeGalaxyMap.inspect().selected')=={'system':1,'asteroid':chosen}
        assert page.evaluate('document.activeElement.dataset.action')=='navigate'
        assert page.locator('[data-action="cruise"]').is_hidden() and page.locator('[data-action="warp"]').is_hidden()
        assert 'Mine a sample' in page.locator('.map-system-facts').inner_text()
        page.locator('[data-action="marker"]').click();unchanged(stationary)
        assert page.locator(f'[data-asteroid="{chosen}"] .map-saved-marker').count()==1
        assert page.evaluate('id=>JSON.parse(localStorage.getItem("broken-mirror-map-markers"))["asteroid:"+id]',chosen)
        page.locator('.map-destination-node[data-system="1"][data-body="3"]').dispatch_event('keydown',{'key':'Enter'});unchanged(stationary)
        assert page.locator('.map-destination-heading h3').inner_text()=='Earth'
        assert page.locator('[data-action="cruise"]').is_enabled() and page.locator('.map-survey-rock.selected').count()==0
        select_asteroid(chosen);page.screenshot(path=str(OUT/'asteroid-shared-footer.png'))
        page.locator('[data-action="navigate"]').click()
        assert not page.evaluate('nativeGalaxyMap.isOpen')
        assert page.evaluate('nativeManualFlight.guidance(__surveyState).kind')=='asteroid'
        assert page.evaluate('nativeSaveStorage.read("dev").asteroidSurvey.target')==chosen
        after=page.evaluate('({x:__surveyState.x,y:__surveyState.y,day:__surveyState.day,latinum:__surveyState.latinum,crew:__surveyState.civilianTraffic.ships.length})')
        assert after==baseline,'Scanning or tracking changed flight, economy or simulation'
        page.locator('#mapBtn').click()
        if page.locator('.map-asteroid-toggle').get_attribute('aria-expanded')=='false':page.locator('.map-asteroid-toggle').click()
        stationary=map_view()
        # Learn one mineral through the existing player mining owner.
        discovered=page.evaluate("""()=>{
          const rows=__surveyState.asteroidSurvey.contacts,visible=[...document.querySelectorAll('.map-survey-rock')].map(node=>Number(node.dataset.asteroid));
          const row=rows.find(row=>row.id!==__surveyState.asteroidSurvey.target&&rows.some(other=>other.id!==row.id&&visible.includes(other.id)&&other.ore===row.ore));
          const rock=nativeSolAsteroids.find(row.id,row.system);
          nativeShipEquipment.grant(__surveyState,'mining-laser-quantum',{location:'slot',slot:0});
          const result=nativeAsteroidCombat.completeMining(__surveyState,rock,null,{player:true});
          if(!result.ok)throw Error(result.error);nativeGalaxyMap.refresh();return rock.oreType;
        }""")
        page.locator(f'[data-ore-filter="{discovered}"]').wait_for()
        select_asteroid(chosen);stationary=map_view()
        page.locator('[data-ore-filter="all"]').uncheck();unchanged(stationary)
        assert page.locator('.map-survey-rock').count()==0
        assert page.evaluate('nativeGalaxyMap.inspect().selected.asteroid')==chosen
        page.locator(f'[data-ore-filter="{discovered}"]').check();unchanged(stationary)
        assert page.locator('.map-survey-rock').count()>0
        ids=page.locator('.map-survey-rock').evaluate_all('(nodes)=>nodes.map(n=>Number(n.dataset.asteroid))')
        known=page.evaluate('type=>nativeNavigation.call("asteroid-state").contacts.filter(row=>!row.depleted&&row.type===type).map(row=>row.id)',discovered)
        assert set(ids)<=set(known)
        page.screenshot(path=str(OUT/'mineral-toggles.png'))
        page.locator('[data-ore-filter="all"]').check();page.locator('[data-survey-close]').click();unchanged(stationary)
        # Real map clicks use the same footer, without another card or button set.
        marker=page.locator('.map-survey-rock').last;marker_id=int(marker.get_attribute('data-asteroid'));marker.click();unchanged(stationary)
        assert page.evaluate('nativeGalaxyMap.inspect().asteroids.selected')==marker_id
        assert page.evaluate('__surveyFooterButtons.every((b,i)=>b===document.querySelectorAll(".map-actions button")[i])')
        select_asteroid(marker_id);assert page.evaluate('document.activeElement.dataset.action')=='navigate'
        # Broad summaries stay selectable now that there is no results list.
        for _ in range(20):page.keyboard.press('-')
        page.wait_for_function('()=>nativeGalaxyMap.inspect().camera.span>35')
        assert page.locator('.map-survey-rock').count()==0 and page.locator('.map-survey-cluster').count()>0
        stationary=map_view();cluster=page.locator('.map-survey-cluster').first;chosen=int(cluster.get_attribute('data-asteroid'))
        cluster.dispatch_event('keydown',{'key':'Enter'});unchanged(stationary)
        assert page.evaluate('nativeGalaxyMap.inspect().selected.asteroid')==chosen
        page.locator('[data-action="navigate"]').click()
        assert page.evaluate('nativeSaveStorage.read("dev").asteroidSurvey.target')==chosen
        page.evaluate('resumeNativeGame("dev")')
        page.wait_for_function('()=>!window.nativeMenuTransition?.snapshot().active&&!window.vexedWarp?.active',timeout=60000)
        page.locator('#space').focus();page.keyboard.press('m')
        assert page.evaluate('nativeNavigation.call("asteroid-state").contacts.length')==len(contacts)
        assert page.evaluate('nativeNavigation.call("asteroid-state").target')==chosen
        for width,height in [(900,650),(390,844),(700,420)]:
            page.set_viewport_size({'width':width,'height':height});stationary=map_view()
            if page.locator('.map-asteroid-toggle').get_attribute('aria-expanded')=='false':page.locator('.map-asteroid-toggle').click()
            unchanged(stationary);page.locator('[data-survey-scan]').click();unchanged(stationary)
            bounds=rail.bounding_box();assert bounds and bounds['x']>=0 and bounds['x']+bounds['width']<=width and bounds['width']==40
            assert page.evaluate('document.querySelector("#galaxy-map").scrollWidth<=innerWidth')
            select_asteroid(int(page.locator('.map-survey-rock').first.get_attribute('data-asteroid')));unchanged(stationary)
            assert page.locator('.map-asteroid-detail, [data-survey-action], [data-survey-result], [data-survey-more]').count()==0
            assert page.locator('#map-asteroid-content').is_visible()
            nav=page.locator('[data-action="navigate"]').bounding_box();assert nav and nav['x']>=0 and nav['x']+nav['width']<=width and nav['y']+nav['height']<=height
            page.screenshot(path=str(OUT/f'asteroid-footer-{width}x{height}.png'))
            page.locator('[data-survey-close]').click();unchanged(stationary)
        assert not errors,errors
        report={'passed':True,'railWidth':40,'togglesOnly':True,'sharedFooterAndNavigation':True,'noAsteroidListOrCard':True,'mapViewPreserved':True,'contacts':len(contacts),'discoveredThroughMining':discovered,'trackingSaved':chosen,'selectableSummaries':True,'responsiveLayouts':3,'errors':errors}
        (OUT/'results.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report,indent=2));browser.close()
finally:
    server.shutdown();server.server_close()
