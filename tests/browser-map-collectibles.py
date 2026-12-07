"""Compact collectible toggle, clue gates, shared radar selection and real recovery."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/map-collectibles';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off')
        page.wait_for_function('()=>nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
        page.wait_for_function('()=>!nativeMenuTransition?.snapshot().active&&!vexedWarp?.active&&!nativeOpeningCinematic?.active',timeout=60000)
        page.evaluate('''()=>{window.__collectibleMap=nativeNpcDev.getState();window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();}''')
        baseline=page.evaluate('JSON.stringify(__collectibleMap)')
        def open_map(position=None):
            page.locator('#mapBtn').click(position=position);page.wait_for_selector('#galaxy-map:not([hidden])')
        def close_map():
            page.keyboard.press('Escape');page.wait_for_selector('#galaxy-map',state='hidden')
        def layout():
            return page.locator('.map-chart').bounding_box()
        def wait_radar(id):
            try:page.wait_for_function('id=>nativeRadar.snapshot().selection?.reference.collectible===id',arg=id)
            except Exception:
                print(json.dumps({'errors':errors,'selection':page.evaluate('nativeNavigation.call("map-selection")'),'radar':page.evaluate('nativeRadar.snapshot()')},indent=2));raise
            return page.evaluate('nativeRadar.snapshot().selection')
        open_map();before=layout();camera=page.evaluate('nativeGalaxyMap.inspect().camera')
        page.locator('.map-collectible-toggle').click()
        assert page.locator('.map-layer-rail').bounding_box()['width']==40
        assert page.locator('#map-collectible-content').bounding_box()['width']==174
        assert page.locator('#map-collectible-content input').count()==1
        assert page.locator('[data-collectible-count]').inner_text()=='6'
        total=page.evaluate('nativeCollectables.catalog.length')
        assert f'0 / {total} recovered' in page.locator('[data-collectible-progress]').inner_text()
        assert layout()==before and page.evaluate('nativeGalaxyMap.inspect().camera')==camera
        # Reuse the authored galaxy view to reach distant leads, without changing their filter.
        page.locator('[data-map-view="galaxy"]').dispatch_event('click')
        page.wait_for_function('()=>!nativeGalaxyMap.inspect().animating')
        page.wait_for_selector('[data-collectible="earth-roadster"]')
        assert page.locator('.map-collectible-node').count()==6
        assert page.locator('[data-collectible="earth-snoopy"]').count()==0
        before=layout();camera=page.evaluate('nativeGalaxyMap.inspect().camera')
        page.locator('[data-collectible="earth-roadster"]').click()
        assert page.locator('.map-destination-info h3').inner_text()=='Artifact lead 01'
        assert page.locator('.map-system-facts dd').nth(1).get_attribute('title')==page.evaluate('nativeCollectables.clues(__collectibleMap,"earth-roadster").text')
        assert page.locator('[data-action="cruise"]').is_hidden() and page.locator('[data-action="warp"]').is_hidden()
        assert page.locator('.map-travel-control').is_hidden()
        assert layout()==before and page.evaluate('nativeGalaxyMap.inspect().camera')==camera
        page.locator('[data-collectible-filter]').uncheck();page.wait_for_function('()=>!document.querySelector(".map-collectible-node")')
        assert page.evaluate('nativeGalaxyMap.inspect().selected.collectible')=='earth-roadster'
        assert layout()==before and page.evaluate('nativeGalaxyMap.inspect().camera')==camera
        page.locator('[data-collectible-filter]').check();page.wait_for_selector('.map-collectible-node.selected')
        # Menus are exclusive; controller focus can reach the third category.
        page.locator('.map-station-toggle').click();assert page.locator('#map-collectible-content').is_hidden()
        page.locator('.map-collectible-toggle').click();assert page.locator('#map-station-content').is_hidden()
        page.evaluate('''()=>{document.querySelector('.map-station-toggle').focus();nativeGalaxyMap.controller({direction:'down',pressed:[],held:[]},performance.now());}''')
        assert page.evaluate('document.activeElement.classList.contains("map-collectible-toggle")')
        page.screenshot(path=str(OUT/'collectible-map.png'))
        page.locator('[data-action="navigate"]').click();page.wait_for_selector('#galaxy-map',state='hidden')
        selected=wait_radar('earth-roadster');assert selected['edge'] and selected['icon']=='collectible'
        assert selected['color']==page.evaluate('nativeMapMarkers.colors.collectible')
        assert page.evaluate('JSON.stringify(__collectibleMap)')==baseline
        assert page.evaluate('performance.getEntriesByType("resource").filter(r=>r.name.includes("assets/collectables/")).length')==0
        page.screenshot(path=str(OUT/'collectible-edge-radar.png'))
        # Reopening retains the chosen lead. Narrow layouts keep one toggle and fit the chart.
        for width,height in [(390,844),(700,420)]:
            # The fixed controller badge overlaps the top of the phone's Map button.
            page.set_viewport_size({'width':width,'height':height});open_map({'x':12,'y':27})
            assert page.evaluate('nativeGalaxyMap.inspect().selected.collectible')=='earth-roadster'
            panel=page.locator('#map-collectible-content');assert panel.is_visible()
            box=panel.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width
            assert layout()['height']>60
            page.screenshot(path=str(OUT/f'collectibles-{width}.png'));close_map()
        page.set_viewport_size({'width':1440,'height':950})
        # Put the ship near a real uncollected lead to test reverse radar selection.
        page.evaluate('''()=>{const s=__collectibleMap,row=nativeCollectibleNavigation.snapshot(s).contacts[0],anchor=nativeManualFlight.anchor(row.system);s.system=row.system;s.x=row.x-anchor.x-700;s.y=row.y-anchor.y-400;nativeNavigation.call('map-select',{system:1,body:4});}''')
        page.wait_for_function('()=>nativeRadar.snapshot().markers.some(m=>m.reference.collectible==="earth-roadster")')
        marker=page.evaluate('nativeRadar.snapshot().markers.find(m=>m.reference.collectible==="earth-roadster")')
        box=page.locator('#native-radar').bounding_box();page.locator('#native-radar').click(position={'x':marker['x']/160*box['width'],'y':marker['y']/120*box['height']})
        wait_radar('earth-roadster');assert page.locator('#collectable-reveal').is_hidden()
        # A real verified recovery removes this marker and reveals exactly one next clue.
        result=page.evaluate('''()=>{const s=__collectibleMap,row=nativeCollectibleNavigation.snapshot(s).contacts[0],anchor=nativeManualFlight.anchor(s.system);s.x=row.x-anchor.x;s.y=row.y-anchor.y;return nativeCollectables.collect(s,row.id,{save:()=>nativeSaveStorage.write(s)});}''')
        assert result['ok'],result
        open_map();page.locator('[data-map-view="galaxy"]').dispatch_event('click')
        page.wait_for_selector('[data-collectible="earth-snoopy"]')
        assert page.locator('[data-collectible="earth-roadster"]').count()==0
        assert page.evaluate('nativeGalaxyMap.inspect().selected.collectible') is None
        assert f'1 / {total} recovered' in page.locator('[data-collectible-progress]').inner_text()
        assert page.locator('.map-collectible-node').count()==6
        assert not errors,errors
        result={'passed':True,'singleToggle':True,'fixedChartLayout':True,'clueGates':True,'sharedSelection':True,'reverseRadarSelection':True,'noAutomaticNavigation':True,'noRemoteArtwork':True,'verifiedRecovery':True,'responsiveLayouts':2,'errors':errors}
        (OUT/'results.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result,indent=2));browser.close()
finally:server.shutdown();server.server_close()
