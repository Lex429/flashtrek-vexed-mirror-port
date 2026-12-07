"""Real Shift/Ctrl recovery, protected target frame, save rollback and Continue."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/collectible-controls';OUT.mkdir(parents=True,exist_ok=True)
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
          const s=JSON.parse(JSON.stringify(nativeNpcDev.getState()));Object.assign(s,{devMode:false,system:1,x:9000,y:9000,angle:0,speed:0,landed:false,phase:'flight',localCruise:null,arrivalApproach:null});delete s.pendingTransit;nativeShipMotion.stop(s);
          const position=nativeManualFlight.position(s);for(const pose of Object.values(s.collectableMotion.items))Object.assign(pose,{x:position.x+1000000,y:position.y+1000000});
          Object.assign(s.collectableMotion.items['earth-roadster'],{x:position.x+900,y:position.y,vx:0,vy:0,angularVelocity:0,settling:true});
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(state){window.__collectibleControls=state;return restore(state);};
          if(!nativeSaveStorage.write(s).ok)throw Error('Fixture save failed');resumeNativeGame('normal');
          window.__flightBlocked=nativeSimulation.blocked;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          const draw=nativeAsteroidCombat.drawTargetFrame;window.__relicFrame=null;nativeAsteroidCombat.drawTargetFrame=function(ctx,model,...args){if(model.kind==='PROTECTED RELIC')__relicFrame=model;return draw(ctx,model,...args);};
          const fire=nativeCombatShots.fire;window.__relicFired=0;nativeCombatShots.fire=function(...args){__relicFired++;return fire(...args);};
        }''')
        def lock():return page.evaluate('nativeTargetingActions.snapshot().lock')
        def shift_select(key='ShiftLeft'):
            for _ in range(32):
                page.keyboard.press(key)
                if lock()=='collectible:earth-roadster':return
            raise AssertionError({'targeting':page.evaluate('nativeTargetingActions.snapshot()'),'errors':errors})
        def ctrl(key='ControlLeft'):
            page.evaluate('window.nativeSimulation={...nativeSimulation,blocked:__flightBlocked};nativeSimulationHost.checkpoint()')
            page.keyboard.press(key)
            page.evaluate('window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint()')
        def approach(distance=200):
            page.evaluate('''distance=>{const s=__collectibleControls,p=nativeManualFlight.position(s);Object.assign(s.collectableMotion.items['earth-roadster'],{x:p.x+distance,y:p.y,vx:0,vy:0,angularVelocity:0,settling:true});}''',distance)
        page.locator('#space').focus();before=page.evaluate('JSON.stringify(__collectibleControls.collectableMotion.items)')
        shift_select()
        assert page.locator('#collectable-reveal').is_hidden() and page.evaluate('(__collectibleControls.collectables||[]).length')==0
        ctrl();assert page.locator('#collectable-reveal').is_hidden() and lock()=='collectible:earth-roadster'
        assert page.evaluate('(__collectibleControls.collectables||[]).length')==0
        approach();page.wait_for_selector('[data-collectable-id="earth-roadster"][data-targeted="true"]')
        page.wait_for_function('()=>__relicFrame?.showVitals===false')
        assert page.locator('#collectable-transport-action').is_enabled()
        assert 'Indestructible' in page.locator('[data-collectable-id="earth-roadster"]').get_attribute('title')
        page.keyboard.down('Space');page.wait_for_timeout(650);page.keyboard.up('Space')
        assert page.evaluate('__relicFired')==0 and lock()=='collectible:earth-roadster'
        assert page.evaluate('nativeCollectables.available(__collectibleControls).some(i=>i.id==="earth-roadster")')
        page.screenshot(path=str(OUT/'protected-collectible-target.png'))
        # Shift hold clears; either Shift key can reacquire, without awarding the object.
        page.keyboard.down('ShiftRight');page.wait_for_timeout(650);page.keyboard.up('ShiftRight');assert lock() is None
        page.wait_for_selector('#collectable-transport-action',state='hidden')
        marker=page.locator('[data-collectable-id="earth-roadster"]');box=marker.bounding_box();page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
        assert lock()=='collectible:earth-roadster' and page.locator('#collectable-reveal').is_hidden()
        # Inventory shortcuts stay local to Inventory, rather than beaming an item.
        page.locator('#inventoryBtn').click();page.keyboard.press('ControlRight');page.keyboard.press('ShiftLeft');assert page.evaluate('(__collectibleControls.collectables||[]).length')==0
        page.locator('.inventory-close').click();page.locator('#space').focus()
        # Failed save retains target, item and the collection's clue gate.
        page.evaluate('window.__realStorage=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Test recovery write failure"})}')
        ctrl('ControlRight');assert page.locator('#collectable-reveal').is_hidden() and lock()=='collectible:earth-roadster'
        assert page.evaluate('(__collectibleControls.collectables||[]).length')==0
        page.evaluate('window.nativeSaveStorage=__realStorage')
        page.set_viewport_size({'width':390,'height':844});page.wait_for_selector('#collectable-transport-action:not([hidden])')
        page.screenshot(path=str(OUT/'collectible-phone-action.png'))
        ctrl('ControlRight');page.wait_for_selector('#collectable-reveal[data-phase="complete"]')
        assert page.evaluate('nativeSaveStorage.read("normal").collectables.some(i=>i.id==="earth-roadster")')
        assert not page.evaluate('nativeCollectables.available(__collectibleControls).some(i=>i.id==="earth-roadster")')
        assert page.evaluate('nativeCollectables.clues(__collectibleControls,"earth-snoopy").available')
        page.keyboard.press('Escape');assert lock() is None
        page.evaluate('resumeNativeGame("normal")');page.wait_for_function('()=>__collectibleControls?.collectables?.some(i=>i.id==="earth-roadster")')
        assert page.evaluate('nativeCollectables.target(__collectibleControls,"earth-roadster")') is None
        assert not errors,errors
        result={'passed':True,'shiftSelection':True,'shiftHoldClears':True,'clickOnlySelects':True,'bothCtrlKeys':True,'existingRange':700,'protectedFromWeapons':True,'noHealthBars':True,'saveRollback':True,'inventoryGuard':True,'phoneAction':True,'verifiedReload':True,'nextClueUnlocks':True,'errors':errors}
        (OUT/'report.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(json.dumps(result,indent=2));browser.close()
finally:server.shutdown();server.server_close()
