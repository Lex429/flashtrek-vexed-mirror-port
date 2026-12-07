"""Selective site migration, current clues, and real normal-mode warp to a revised site."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/collectible-sites';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce');page.on('pageerror',lambda e:errors.append(str(e)))
        url=f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html?devFleet=off';page.goto(url)
        page.wait_for_function('()=>nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()');page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length===nativeCivilianPopulation.total',timeout=120000)
        page.wait_for_function('()=>!nativeMenuTransition?.snapshot().active&&!vexedWarp?.active&&!nativeOpeningCinematic?.active',timeout=60000)
        migrated=page.evaluate('''()=>{
          const s=JSON.parse(JSON.stringify(nativeNpcDev.getState()));Object.assign(s,{devMode:false,nav:0,antimatter:1000000,system:1,landed:false,phase:'flight',localCruise:null,arrivalApproach:null});nativeShipMotion.stop(s);
          s.discovered=VexedMirrorWorld.systems.filter(row=>row.charted).map(row=>row.id);
          s.collectables=[{id:'earth-ares-iv',name:'Saved Ares IV',collectedAt:{system:34,day:2}}];
          s.collectableMotion.layout=1;
          for(const [id,system,body,dx,dy] of [['earth-vanguard-1',52,304,380,-340],['earth-voyager',51,1,-520,-300],['earth-friendship-1',33,303,420,360]]){
            const anchor=nativeManualFlight.anchor(system),local=vexedSolFlight.bodyPosition(nativeSystemCatalog.bodies(system).find(row=>row.id===body));Object.assign(s.collectableMotion.items[id],{x:anchor.x+local.x+dx,y:anchor.y+local.y+dy,at:s.shipSimulation.seconds});
          }
          const roadster=s.collectableMotion.items['earth-roadster'];Object.assign(roadster,{x:roadster.x+123,y:roadster.y-234,vx:0,vy:0,angularVelocity:0,settling:true});
          window.__siteRoadster={x:roadster.x,y:roadster.y};window.__siteManifest=JSON.stringify(s.collectables);
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(state){window.__siteState=state;return restore(state);};
          const storage=nativeSaveStorage;window.nativeSaveStorage={...storage,async writeAsync(state,...args){window.__siteState=state;return storage.writeAsync(state,...args);}};
          if(!nativeSaveStorage.write(s).ok)throw Error('Legacy fixture save failed');resumeNativeGame('normal');
          window.__siteBlocked=nativeSimulation.blocked;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          return {layout:__siteState.collectableMotion.layout,manifest:JSON.stringify(__siteState.collectables),roadster:__siteState.collectableMotion.items['earth-roadster'],relocated:['earth-vanguard-1','earth-voyager','earth-friendship-1'].map(id=>({id,pose:__siteState.collectableMotion.items[id],seed:nativeCollectables.spawn(id)}))};
        }''')
        assert migrated['layout']==2 and migrated['manifest']==page.evaluate('__siteManifest')
        assert {k:migrated['roadster'][k] for k in ['x','y']}==page.evaluate('__siteRoadster')
        for row in migrated['relocated']:
            assert row['pose']['x']==row['seed']['x'] and row['pose']['y']==row['seed']['y'],row
        quotes=page.evaluate('''()=>nativeCollectables.catalog.map(item=>{const s=item.site,q=nativeNavigation.call('state',{system:s.system,body:s.body}).selected;return {id:item.id,system:s.system,canTravel:q.canTravel,error:q.error};})''')
        assert all(row['canTravel'] for row in quotes),quotes
        assert all(row['system'] not in [29,32,33,34,51,52] for row in quotes)
        assert page.evaluate('nativeCollectables.clues(__siteState,"earth-vanguard-1").reference.system===nativeSystemCatalog.name(25)')
        assert page.evaluate('nativeCollectables.clues(__siteState,"earth-voyager").reference.system')=='Trill'
        page.locator('#mapBtn').click();page.locator('.map-collectible-toggle').click();page.locator('[data-map-view="galaxy"]').dispatch_event('click')
        page.locator('[data-collectible="earth-vanguard-1"]').wait_for();page.locator('[data-collectible="earth-vanguard-1"]').dispatch_event('keydown',{'key':'Enter'})
        assert page.evaluate('nativeGalaxyMap.inspect().selected.system')==25
        assert 'Andoria' in page.locator('.map-destination-meta').inner_text()
        assert 'Andoria' in page.locator('.map-system-facts dd').nth(1).get_attribute('title')
        page.screenshot(path=str(OUT/'accessible-vanguard-lead.png'))
        page.locator('#galaxy-map .map-close').click()
        # Launch the real warp owner to Andoria's landmark, with ordinary fuel rules.
        warp=page.evaluate('''()=>{window.nativeSimulation={...nativeSimulation,blocked:__siteBlocked};nativeSimulationHost.checkpoint();const quote=nativeNavigation.call('state',{system:25,body:0}).selected,before=__siteState.antimatter,beforeNav=__siteState.nav;return {quote:{canTravel:quote.canTravel,fuel:quote.fuel},before,beforeNav,result:nativeNavigation.call('course',{system:25,body:0})};}''')
        assert warp['quote']['canTravel'] and warp['result']['ok'] and warp['beforeNav']==0,warp
        page.wait_for_function('()=>vexedWarp.assetsReady||vexedWarp.phase==="error"',timeout=120000)
        assert page.evaluate('vexedWarp.assetsReady'),page.evaluate('vexedWarp.snapshot()')
        page.locator('.warp-continue').click()
        page.wait_for_function('()=>__siteState.system===25&&!vexedWarp.active&&!__siteState.journey',timeout=60000)
        assert page.evaluate('__siteState.antimatter')==warp['before']-warp['quote']['fuel']
        assert page.evaluate('JSON.stringify(__siteState.collectables)')==migrated['manifest']
        assert page.evaluate('nativeCollectables.available(__siteState).some(item=>item.id==="earth-vanguard-1")')
        assert page.evaluate('nativeCollectables.target(__siteState,"earth-ares-iv")') is None
        page.screenshot(path=str(OUT/'ordinary-warp-to-andoria.png'))
        page.evaluate('''()=>{window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();if(!nativeSaveStorage.write(__siteState).ok)throw Error('Migration save failed');}''')
        page.reload();page.wait_for_function('()=>nativeCombatShots?.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('''()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(state){window.__siteState=state;return restore(state);};}''')
        page.locator('[data-menu="continue"]').click(timeout=120000);page.wait_for_function('()=>__siteState?.collectableMotion?.layout===2')
        assert page.evaluate('__siteState.system')==25 and page.evaluate('JSON.stringify(__siteState.collectables)')==migrated['manifest']
        assert page.evaluate('({x:__siteState.collectableMotion.items["earth-roadster"].x,y:__siteState.collectableMotion.items["earth-roadster"].y})')=={k:migrated['roadster'][k] for k in ['x','y']}
        assert not errors,errors
        result={'passed':True,'allSitesWarpAccessible':len(quotes),'zeroNavigationExperience':True,'noPiratesHavenOrUnchartedSystems':True,'selectiveMigration':True,'collectedItemsPreserved':True,'otherMotionPreserved':True,'updatedCluesAndMap':True,'realNormalWarpToAndoria':True,'fuelChargedNormally':True,'continueRetainsMigration':True,'errors':errors}
        (OUT/'report.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result,indent=2));browser.close()
finally:server.shutdown();server.server_close()
