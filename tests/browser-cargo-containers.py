"""Actual inventory transport controls, floating container artwork, recovery and Continue."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'cargo-containers'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge')
        browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
        page=browser.new_page(viewport={'width':1440,'height':1000})
        page.add_init_script(path=str(ROOT/'tests/ore-discovery-ack.js'))
        page.emulate_media(reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>nativeNpcDev.getState()&&nativeSolAsteroids.placements.length',timeout=120000)
        page.evaluate("""()=>{
          const s=JSON.parse(JSON.stringify(nativeNpcDev.getState()));
          Object.assign(s,{devMode:false,captain:'Cargo transport check',shipType:7,system:1,x:9000,y:9000,hull:50,shields:50,
            phase:'flight',landed:false,localCruise:null,arrivalApproach:null,journey:null,localContracts:[],minerals:{trellium:20},
            solFreightHold:{5:8},antimatter:60,dilithium:25,deuranium:0,food:12,speed:0,weapons:[1],weaponInventory:[],miningTool:false});
          delete s.shipEquipment;delete s.weaponLoadout;delete s.repairBay;delete s.inventoryLayout;
          nativeShipEquipment.ensure(s);const item=nativeShipEquipment.grant(s,'standard-engine').instance;
          if(!item)throw Error('Missing stored equipment fixture');item.condition=31;item.upgrades={level:2};item.readyAt=123.75;
          window.__storedItem=item.id;
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(value){window.__cargoState=value;return restore(value);};
          if(!nativeSaveStorage.write(s).ok)throw Error('Fixture save failed');resumeNativeGame('normal');
          window.__flightBlocked=nativeSimulation.blocked;nativeSimulationHost.checkpoint();window.nativeSimulation={...nativeSimulation,blocked:()=>true};
          dispatchEvent(new Event('native-flightgatechange'));
        }""")
        def inventory():
            page.locator('#inventoryBtn').click()
            page.wait_for_selector('#ship-inventory canvas.ready',timeout=30000)
        def select(key):
            category='equipment' if key.startswith('equipment:') else 'freight' if key.startswith('freight:') else 'supplies'
            page.locator(f'[data-inventory-filter="{category}"]').click()
            while not page.locator(f'#ship-inventory [data-item-key="{key}"]').count():
                assert page.locator('[data-inventory-page="next"]').is_enabled(),{'missing':key,'inventory':page.locator('#ship-inventory').inner_text()[:1200]}
                page.locator('[data-inventory-page="next"]').click()
            page.locator(f'#ship-inventory [data-item-key="{key}"]').click()
        def drop(key,quantity=None):
            select(key)
            if quantity is not None:
                page.locator('[data-transport-quantity]').fill(str(quantity))
            page.locator('[data-transport-out]').click()
            assert 'transported out' in page.locator('.inventory-arrange-hint').inner_text()
            return page.evaluate('__cargoState.cargoContainers.items.at(-1).id')
        def recover_container(item_id):
            page.locator(f'[data-cargo-container="{item_id}"]').click()
            page.locator('#cargo-transport-action').click()
        inventory()
        select('mineral:trellium')
        page.locator('[data-transport-quantity]').fill('2')
        page.locator('[data-transport-all]').click()
        assert page.locator('[data-transport-quantity]').input_value()=='20'
        page.locator('[data-transport-quantity]').fill('5')
        page.screenshot(path=str(OUT/'inventory-transport-controls.png'))
        page.locator('[data-transport-out]').click()
        ore=page.evaluate('__cargoState.cargoContainers.items.at(-1).id')
        assert page.evaluate('__cargoState.minerals.trellium')==15
        food=drop('supply:food',4)
        stored_id=page.evaluate('__storedItem')
        hardware=drop('equipment:'+stored_id)
        page.locator('.inventory-close').click()
        page.wait_for_function('()=>document.querySelectorAll("[data-cargo-container]").length===3')
        page.wait_for_function('()=>[...document.querySelectorAll("[data-cargo-container] img")].every(i=>i.complete&&i.naturalWidth>0)')
        sources=page.locator('[data-cargo-container] img').evaluate_all('(images)=>images.map(i=>i.getAttribute("src"))')
        assert all('assets/cargo-containers/' in s for s in sources)
        assert len(set(sources))==2
        for marker in page.locator('[data-cargo-container]').all():
            assert marker.inner_text()==''
            assert marker.get_attribute('title')=='Unidentified object · Shift or click to select'
            assert marker.get_attribute('aria-label')=='Unidentified object. Select to identify.'
        page.wait_for_timeout(900)
        page.screenshot(path=str(OUT/'containers-floating.png'))
        # The manual containers are outside automatic ore pickup ownership.
        page.evaluate('()=>{__cargoState.miningTransport={version:1,owned:true,enabled:true,pending:[]};nativeMiningTransport.advance(__cargoState,1/60);}')
        assert page.evaluate('__cargoState.cargoContainers.items.length')==3
        # Save/Continue restores the same containers and exact equipment payload.
        page.evaluate('()=>{if(!nativeSaveStorage.write(__cargoState).ok)throw Error("Save failed");}')
        page.reload()
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate("""()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(s){window.__cargoState=s;return restore(s);};}""")
        try:page.locator('[data-menu="continue"]').click()
        except Exception:
            print(json.dumps({'continue':page.evaluate('''()=>({normal:!!nativeSaveStorage.read('normal'),dev:!!nativeSaveStorage.read('dev'),containers:nativeSaveStorage.read('normal')?.cargoContainers?.items?.length,normalDisabled:document.querySelector('[data-menu="continue"]').disabled,devDisabled:document.querySelector('[data-menu="continue-dev"]').disabled})'''),'errors':errors}));raise
        page.wait_for_function('()=>window.__cargoState?.cargoContainers?.items.length===3')
        page.evaluate("""()=>{window.__flightBlocked=nativeSimulation.blocked;nativeSimulationHost.checkpoint();window.nativeSimulation={...nativeSimulation,blocked:()=>true};dispatchEvent(new Event('native-flightgatechange'));}""")
        page.wait_for_selector(f'[data-cargo-container="{hardware}"]')
        recover_container(hardware)
        assert page.evaluate('id=>__cargoState.shipEquipment.instances[id]?.condition',stored_id)==31
        assert page.evaluate('Object.values(__cargoState.shipEquipment.instances).some(i=>i.condition===31&&i.upgrades.level===2&&i.readyAt===123.75)')
        recover_container(food)
        assert page.evaluate('__cargoState.food')==12
        # Partial capacity leaves the uncollected contents in the same container.
        page.evaluate('()=>{const s=__cargoState;s.deuranium=nativeShipDefinitions.forEntity(s).cargo-nativeShipEquipment.cargoUsed(s)-2;}')
        recover_container(ore)
        assert page.evaluate('__cargoState.minerals.trellium')==17
        assert page.evaluate('__cargoState.cargoContainers.items[0].amount')==3
        page.evaluate('__cargoState.deuranium-=3')
        recover_container(ore)
        page.wait_for_function('()=>__cargoState.cargoContainers.items.length===0')
        assert page.evaluate('__cargoState.minerals.trellium')==20
        # Real animation uses the ore renderer and shared game clock in both directions.
        page.emulate_media(reduced_motion='no-preference')
        page.evaluate("""()=>{window.__containerTransportDraws=0;const draw=nativeAsteroidCombat.drawTransport;nativeAsteroidCombat.drawTransport=function(...args){__containerTransportDraws++;return draw(...args);};}""")
        inventory()
        animated=drop('supply:food',1)
        page.locator('.inventory-close').click()
        page.evaluate("""()=>{nativeSimulationHost.checkpoint();window.nativeSimulation={...nativeSimulation,blocked:__flightBlocked};dispatchEvent(new Event('native-flightgatechange'));}""")
        def shimmer(direction):
            page.wait_for_function('''direction=>[...document.querySelectorAll('[data-cargo-transport]')].some(c=>c.dataset.transportDirection===direction&&Number(c.dataset.progress)>.3&&Number(c.dataset.progress)<.85)''',arg=direction,timeout=30000)
            pixels=page.locator(f'[data-transport-direction="{direction}"]').evaluate('''c=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let count=0;for(let i=3;i<p.length;i+=4)if(p[i]>30)count++;return count;}''')
            assert pixels>30,pixels
        shimmer('out')
        page.screenshot(path=str(OUT/'container-materializing.png'))
        page.locator('#pauseBtn').click()
        page.wait_for_function('nativePause.active')
        page.wait_for_timeout(100)
        paused_time=page.evaluate('nativeSimulation.seconds(__cargoState)')
        page.wait_for_timeout(300)
        assert page.evaluate('nativeSimulation.seconds(__cargoState)')==paused_time
        assert page.locator('#cargo-container-effects').is_hidden()
        page.keyboard.press('Escape')
        marker=page.locator(f'[data-cargo-container="{animated}"]')
        marker.wait_for(state='visible')
        marker.hover()
        assert marker.evaluate('b=>getComputedStyle(b).backgroundColor')=='rgba(0, 0, 0, 0)'
        assert marker.evaluate('b=>getComputedStyle(b).outlineStyle')=='none'
        page.screenshot(path=str(OUT/'container-hover.png'))
        # Actual Shift taps select the container; Ctrl uses the same transporter as clicking.
        page.evaluate('''id=>{const s=__cargoState,item=nativeCargoContainers.available(s).find(p=>p.id===id),ship=nativeShipDefinitions.describe(s,s,{category:'player'});s.angle=Math.atan2(item.y-ship.y,item.x-ship.x);nativeShipSystems.refreshShip(s,s,'player');}''',animated)
        page.locator('#space').focus()
        page.keyboard.press('ShiftLeft')
        page.wait_for_function('id=>nativeTargetingActions.snapshot().lock==="cargo-container:"+id',arg=animated)
        page.wait_for_function('id=>document.querySelector(`[data-cargo-container="${id}"]`)?.dataset.targeted==="true"',arg=animated)
        assert page.locator('#cargo-transport-action').inner_text()=='TELEPORT [CTRL]'
        assert 'Food × 1' in marker.get_attribute('aria-label')
        assert 'Food' in marker.get_attribute('title')
        page.keyboard.down('ShiftLeft')
        page.wait_for_timeout(550)
        page.keyboard.up('ShiftLeft')
        assert page.evaluate('nativeTargetingActions.snapshot().lock') is None
        page.wait_for_function('id=>document.querySelector(`[data-cargo-container="${id}"]`)?.getAttribute("aria-label")==="Unidentified object. Select to identify."',arg=animated)
        page.keyboard.press('ShiftRight')
        page.wait_for_function('id=>nativeTargetingActions.snapshot().lock==="cargo-container:"+id',arg=animated)
        # Inventory text fields consume modifier presses without transporting the lock.
        inventory()
        select('supply:food')
        page.locator('[data-transport-quantity]').focus()
        page.keyboard.press('ControlLeft')
        assert page.evaluate('__cargoState.food')==11
        assert page.evaluate('id=>__cargoState.cargoContainers.items.some(p=>p.id===id)',animated)
        page.locator('[data-equipment-action="cancel"]').click()
        page.locator('.inventory-close').click()
        page.locator('#space').focus()
        page.wait_for_function('id=>document.querySelector(`[data-cargo-container="${id}"]`)?.dataset.targeted==="true"',arg=animated)
        page.screenshot(path=str(OUT/'container-shift-selected.png'))
        page.keyboard.press('ControlRight')
        shimmer('in')
        page.screenshot(path=str(OUT/'container-dematerializing.png'))
        page.wait_for_function('()=>!document.querySelector("[data-cargo-transport]")')
        assert page.evaluate('__containerTransportDraws')>10
        assert page.evaluate('__cargoState.food')==12
        page.evaluate("""()=>{nativeSimulationHost.checkpoint();window.nativeSimulation={...nativeSimulation,blocked:()=>true};dispatchEvent(new Event('native-flightgatechange'));}""")
        # Phone controls and keyboard quantity entry use the same inventory action.
        page.set_viewport_size({'width':390,'height':844})
        page.emulate_media(reduced_motion='reduce')
        inventory()
        page.locator('[data-inventory-view="cargo"]').click()
        phone=drop('supply:food',1)
        select('supply:food')
        page.screenshot(path=str(OUT/'phone-transport-controls.png'))
        page.locator('[data-equipment-action="cancel"]').click()
        page.locator('.inventory-close').click()
        page.wait_for_selector(f'[data-cargo-container="{phone}"]')
        page.locator(f'[data-cargo-container="{phone}"]').focus()
        page.keyboard.press('Enter')
        page.locator('#cargo-transport-action').click()
        assert page.evaluate('__cargoState.food')==12
        # Failed durable writes retain both the original item and world container.
        page.set_viewport_size({'width':1440,'height':1000})
        inventory()
        page.evaluate('()=>{window.__write=nativeSaveStorage.write;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Test quota exhausted"})};}')
        select('supply:food')
        page.locator('[data-transport-quantity]').fill('1')
        page.locator('[data-transport-out]').click()
        assert 'Test quota exhausted' in page.locator('.inventory-arrange-hint').inner_text()
        assert page.evaluate('__cargoState.food')==12
        assert page.evaluate('__cargoState.cargoContainers.items.length')==0
        page.evaluate('window.nativeSaveStorage={...nativeSaveStorage,write:__write}')
        page.locator('[data-transport-out]').click()
        assert page.evaluate('__cargoState.cargoContainers.items.length')==1
        page.locator('.inventory-close').click()
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>window.__cargoState?.devMode===true')
        assert page.evaluate('nativeCargoContainers.available(__cargoState).length')==0
        assert page.evaluate('nativeSaveStorage.read("normal").cargoContainers.items.length')==1
        page.evaluate('resumeNativeGame("normal")')
        page.wait_for_function('()=>window.__cargoState?.devMode===false')
        assert page.evaluate('__cargoState.cargoContainers.items.length')==1
        # Ctrl retains its mining action when the current lock is an asteroid.
        mining_rock=page.evaluate('''()=>{
          const s=__cargoState,rock=nativeSolAsteroids.forSystem(1).find(r=>r.oreType==='trellium'&&!s.minedAsteroids?.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId));
          const base=vexedSolFlight.shipPosition({...s,x:0,y:0});
          Object.assign(s,{system:1,x:rock.x-base.x-180,y:rock.y-base.y,angle:0,speed:0,landed:false,phase:'flight',localCruise:null,arrivalApproach:null});
          nativeShipMotion.stop(s);nativeShipEquipment.grant(s,'mining-laser-quantum',{location:'slot',slot:0});
          nativeTargetingActions.clear();nativeAsteroidCombat.select(rock);nativeShipSystems.invalidate(s);
          nativeSimulationHost.checkpoint();window.nativeSimulation={...nativeSimulation,blocked:__flightBlocked};dispatchEvent(new Event('native-flightgatechange'));
          return rock.slotId;
        }''')
        page.locator('#space').focus()
        page.keyboard.press('ControlLeft')
        page.wait_for_function('id=>nativeAsteroidCombat.miningVisual(__cargoState)?.rock.slotId===id||__cargoState.minedAsteroids.includes(id)',arg=mining_rock)
        page.wait_for_function('id=>__cargoState.minedAsteroids.includes(id)',arg=mining_rock,timeout=20000)
        assert page.evaluate('__cargoState.cargoContainers.items.length')==1
        # The ordinary selection square identifies contents; real Space fire destroys them.
        page.evaluate('''()=>{const s=__cargoState;Object.assign(s,{x:9000,y:9000,angle:0,speed:0});nativeShipMotion.stop(s);nativeManualFlight.initializeRegion(s);nativeShipSystems.refreshShip(s,s,'player');
          const draw=nativeAsteroidCombat.drawTargetFrame;window.__containerFrame=null;nativeAsteroidCombat.drawTargetFrame=function(ctx,model,...args){if(model.kind==='STORAGE CONTAINER')window.__containerFrame=model;return draw(ctx,model,...args);};}''')
        inventory()
        destroyed=drop('equipment:'+stored_id)
        assert page.evaluate('id=>!__cargoState.shipEquipment.instances[id]',stored_id)
        page.locator('.inventory-close').click()
        dead_marker=page.locator(f'[data-cargo-container="{destroyed}"]')
        dead_marker.wait_for(state='visible')
        assert dead_marker.get_attribute('title')=='Unidentified object · Shift or click to select'
        page.evaluate('''id=>{const s=__cargoState,t=nativeCargoContainers.target(s,id),ship=nativeShipDefinitions.describe(s,s,{category:'player'});s.angle=Math.atan2(t.y-ship.y,t.x-ship.x);nativeShipSystems.refreshShip(s,s,'player');}''',destroyed)
        page.locator('#space').focus()
        page.keyboard.press('ShiftLeft')
        page.wait_for_function('id=>nativeTargetingActions.snapshot().lock==="cargo-container:"+id',arg=destroyed)
        page.wait_for_function('()=>window.__containerFrame?.name==="Standard warp engine × 1"&&__containerFrame.hull===1')
        page.screenshot(path=str(OUT/'container-normal-target-frame.png'))
        page.evaluate('''()=>{const fire=nativeCombatShots.fire;window.__containerFireRequests=0;nativeCombatShots.fire=function(...args){__containerFireRequests++;return fire(...args);};}''')
        page.keyboard.down('Space')
        page.wait_for_function('id=>!__cargoState.cargoContainers.items.some(p=>p.id===id)',arg=destroyed,timeout=15000)
        page.wait_for_timeout(300)
        page.keyboard.up('Space')
        assert page.evaluate('__containerFireRequests')==1
        assert page.evaluate('id=>!__cargoState.shipEquipment.instances[id]',stored_id)
        assert page.evaluate('id=>nativeSaveStorage.read("normal").cargoContainers.items.some(p=>p.id===id)',destroyed) is False
        page.screenshot(path=str(OUT/'container-destroyed.png'))
        page.evaluate('resumeNativeGame("normal")')
        page.wait_for_function('id=>!__cargoState.cargoContainers.items.some(p=>p.id===id)',arg=destroyed)
        assert page.evaluate('id=>!__cargoState.shipEquipment.instances[id]',stored_id)
        assert not errors,errors
        report={'passed':True,'actualInventoryDrop':True,'generatedContainerArt':sources,'continuePreservesContents':True,
                'equipmentConditionAndUpgrades':True,'partialCapacity':True,'manualRecovery':True,'phoneAndKeyboard':True,'failedSaveRollback':True,'normalDevSeparation':True,
                'oreTransportRenderer':True,'materializeAndDematerialize':True,'transparentHover':True,'sharedPauseClock':True,
                'shiftSelectAndHoldClear':True,'ctrlTeleport':True,'ctrlStillMinesAsteroids':True,'inventoryModifierGuard':True,
                'contentsHiddenUntilSelected':True,'sharedSelectionFrame':True,'spaceFiresRealWeapon':True,'destructionPersists':True,'heldFireStopsAtDestroyedTarget':True,'javascriptErrors':errors}
        (OUT/'report.json').write_text(json.dumps(report,indent=2))
        print(json.dumps(report))
        browser.close()
finally:
    server.shutdown()
