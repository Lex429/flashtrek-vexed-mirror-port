"""The same selected object and marker persist between the chart and live radar."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/linked-maps';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
        page.wait_for_function('()=>nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
        page.wait_for_function('()=>!nativeMenuTransition?.snapshot().active&&!vexedWarp?.active&&!nativeOpeningCinematic?.active',timeout=60000)
        page.evaluate('''()=>{window.__linked=nativeNpcDev.getState();window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();}''')
        baseline=page.evaluate('JSON.stringify(__linked)');flight_target=page.evaluate('vexedSolFlight.targetId')
        def open_map():
            page.locator('#mapBtn').click();page.wait_for_selector('#galaxy-map:not([hidden])')
        def close_map():
            page.keyboard.press('Escape');page.wait_for_selector('#galaxy-map',state='hidden')
        def select_body(id):
            page.locator(f'.map-destination-node[data-system="1"][data-body="{id}"]').dispatch_event('keydown',{'key':'Enter'})
        def wait_radar(key,value):
            page.wait_for_function('([key,value])=>nativeRadar.snapshot().selection?.reference[key]===value',arg=[key,value])
            return page.evaluate('nativeRadar.snapshot().selection')
        def ring_pixels():
            return page.evaluate('''()=>{const c=document.querySelector('#native-radar'),s=nativeRadar.snapshot().selection,ctx=c.getContext('2d'),sx=c.width/160,sy=c.height/120;
              const x=Math.max(0,Math.floor((s.x-9)*sx)),y=Math.max(0,Math.floor((s.y-9)*sy)),w=Math.min(c.width-x,Math.ceil(18*sx)),h=Math.min(c.height-y,Math.ceil(18*sy)),d=ctx.getImageData(x,y,w,h).data;let n=0;
              for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-177)<18&&Math.abs(d[i+1]-239)<18&&Math.abs(d[i+2]-219)<18&&d[i+3]>180)n++;return n;}''')
        def click_radar(marker):
            b=page.locator('#native-radar').bounding_box();page.locator('#native-radar').click(position={'x':marker['x']/160*b['width'],'y':marker['y']/120*b['height']})
        open_map();select_body(4)
        assert page.evaluate('nativeNavigation.call("map-selection").selection.body')==4
        close_map();moon=wait_radar('body',4)
        assert moon['name']=='Moon' and moon['ringColor']==page.evaluate('nativeMapMarkers.selectionColor')
        assert ring_pixels()>3,'The shared selection ring was not painted on the radar'
        assert page.evaluate('JSON.stringify(__linked)')==baseline,'Visual selection changed the world or a flight order'
        page.screenshot(path=str(OUT/'moon-radar.png'))
        open_map();assert page.evaluate('nativeGalaxyMap.inspect().selected.body')==4
        assert page.locator('.map-destination-node[data-system="1"][data-body="4"]').get_attribute('aria-pressed')=='true'
        assert page.evaluate('getComputedStyle(document.querySelector(".map-destination-node.selected .map-selection-ring")).stroke')=='rgb(177, 239, 219)'
        page.locator('.map-station-toggle').click();page.locator('[data-map-view="galaxy"]').dispatch_event('click')
        page.locator('[data-station="yard:romulus-naval-yard"]').dispatch_event('keydown',{'key':'Enter'})
        assert page.locator('[data-station="yard:romulus-naval-yard"] [data-marker-shape="shipyard"]').count()==1
        close_map();yard=wait_radar('station','yard:romulus-naval-yard')
        assert yard['edge'] and yard['icon']=='shipyard' and yard['color']==page.evaluate('nativeMapMarkers.colors.facilities.shipyard')
        assert ring_pixels()>3 and 'at the radar edge' in page.locator('#native-radar').get_attribute('aria-label')
        assert page.evaluate('JSON.stringify(__linked)')==baseline
        page.screenshot(path=str(OUT/'distant-yard-radar.png'))
        # A minimap planet click updates the chart without changing its flight target.
        marker=page.evaluate('nativeRadar.snapshot().markers.find(m=>m.kind==="planet"&&m.reference.body===4)')
        click_radar(marker);page.wait_for_function('()=>nativeNavigation.call("map-selection").selection.body===4')
        assert page.evaluate('vexedSolFlight.targetId')==flight_target
        open_map();assert page.evaluate('nativeGalaxyMap.inspect().selected')=={'system':1,'body':4}
        assert page.locator('.map-destination-info h3').inner_text()=='Moon'
        page.locator('.map-asteroid-toggle').click();page.locator('[data-survey-scan]').click()
        after_scan=page.evaluate('JSON.stringify(__linked)')
        rock=page.locator('.map-survey-rock').first;rock_id=int(rock.get_attribute('data-asteroid'));rock.dispatch_event('keydown',{'key':'Enter'})
        close_map();asteroid=wait_radar('asteroid',rock_id)
        assert asteroid['icon']=='asteroid' and ring_pixels()>3
        assert page.evaluate('__linked.asteroidSurvey.target') is None
        assert page.evaluate('JSON.stringify(__linked)')==after_scan
        page.screenshot(path=str(OUT/'asteroid-radar.png'))
        other=page.evaluate('id=>nativeRadar.snapshot().markers.find(m=>m.kind==="asteroid"&&m.reference.asteroid!==id)',rock_id)
        assert other,'The radar needs another scanned contact for the reverse-selection check'
        click_radar(other);page.wait_for_function('id=>nativeNavigation.call("map-selection").selection.asteroid===id',arg=other['reference']['asteroid'])
        open_map();assert page.evaluate('nativeGalaxyMap.inspect().selected.asteroid')==other['reference']['asteroid']
        assert page.locator(f'[data-asteroid="{other["reference"]["asteroid"]}"]').get_attribute('aria-pressed')=='true'
        assert page.evaluate('JSON.stringify(__linked)')==after_scan
        for width,height in [(390,844),(700,420)]:
            close_map();frames=page.evaluate('nativeRadar.snapshot().frames');page.set_viewport_size({'width':width,'height':height})
            page.wait_for_function('frames=>nativeRadar.snapshot().frames>frames+1',arg=frames)
            wait_radar('asteroid',other['reference']['asteroid'])
            assert ring_pixels()>0;page.screenshot(path=str(OUT/f'radar-{width}.png'));open_map()
            assert page.evaluate('nativeGalaxyMap.inspect().selected.asteroid')==other['reference']['asteroid']
        close_map();page.set_viewport_size({'width':1440,'height':950})
        frames=page.evaluate('nativeRadar.snapshot().frames');page.wait_for_function('frames=>nativeRadar.snapshot().frames>frames+1',arg=frames)
        heavy=page.evaluate('nativeRadar.snapshot().markers.find(m=>m.reference.station==="earth-heavy-shipyard")')
        assert heavy
        click_radar(heavy);page.wait_for_function('()=>nativeNavigation.call("map-selection").selection.station==="earth-heavy-shipyard"')
        page.evaluate('nativeShipConstructionUI.close()');open_map()
        assert page.evaluate('nativeGalaxyMap.inspect().selected.station')=='earth-heavy-shipyard'
        page.locator('[data-action="out"]').click();page.locator('[data-action="out"]').click()
        page.locator('[data-station="earth-heavy-shipyard"]').wait_for()
        assert page.locator('[data-station="earth-heavy-shipyard"]').get_attribute('aria-pressed')=='true'
        # A shared edge highlight must not reveal an undiscovered system's name.
        page.evaluate('()=>{__linked.devMode=false;__linked.discovered=[1];nativeGalaxyMap.refresh();}')
        page.locator('[data-map-view="galaxy"]').dispatch_event('click')
        page.locator('.map-destination-node[data-system="31"]:not([data-body])').dispatch_event('keydown',{'key':'Enter'})
        close_map();unknown=wait_radar('system',31)
        assert unknown['name'].startswith('Unknown system') and 'Romulus' not in unknown['name']
        assert not errors,errors
        result={'passed':True,'sharedSelection':True,'planet':moon['name'],'remoteStation':yard['name'],'stationEdgeIndicator':True,'asteroid':rock_id,'reversePlanetAndAsteroidClicks':True,'reverseStationClick':True,'fogRespected':True,'selectionPixels':True,'noAutomaticNavigation':True,'responsiveLayouts':2,'errors':errors}
        (OUT/'results.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result,indent=2));browser.close()
finally:server.shutdown();server.server_close()
