"""Buy, fit, cloak, reload and reveal through the real game UI and renderer."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright
from shipyard_test_support import dock_equipment_fixture,leave_equipment_fixture

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/ship-cloak'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'passed':False,'errors':[]}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
        page=browser.new_page(viewport={'width':1440,'height':1000})
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        page.on('response',lambda r:report['errors'].append(f'{r.status} {r.url}') if r.status>=400 else None)
        def ready():
            page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html');ready()
        page.locator('[data-menu="dev"]').click()
        page.wait_for_function('()=>!!nativeNpcDev.getState()')
        page.evaluate('''()=>{
          const s=window.__cloakState=nativeNpcDev.getState();window.__cloakBlocked=nativeSimulation.blocked;
          window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          Object.assign(s,{devMode:false,shipType:7,shipName:'ISS Cloak Test',latinum:100000,antimatter:80,deuranium:0,dilithium:0,minerals:{},solFreightHold:{},localContracts:[],weapons:[1],weaponInventory:[],miningTool:false});
          for(const key of ['shipEquipment','weaponLoadout','repairBay','inventoryLayout','shipRefit','miningTier','cloak'])delete s[key];
          nativeShipEquipment.ensure(s);const spec=nativeShipDefinitions.forEntity(s);s.hull=spec.hull;s.shields=spec.shields;s.vitalsVersion=2;
        }''')
        dock_equipment_fixture(page,'__cloakState')
        page.locator('[data-yard-tab="tools"]').click()
        for ident,price in [(22,13500),(24,8000),('phase-cloak',48000)]:
            button=page.locator(f'[data-yard-action="buy"][data-model="{ident}"]')
            wallet=page.evaluate('__cloakState.latinum')
            button.click()
            assert page.evaluate('__cloakState.latinum')==wallet-price
        page.screenshot(path=str(OUT/'purchased-tools.png'))
        leave_equipment_fixture(page,'__cloakState')
        page.locator('#inventoryBtn').click()
        page.wait_for_selector('#ship-inventory canvas.ready')
        for index,name in [(0,'Cloaking Device'),(1,'Tachyon Field Generator')]:
            item=page.locator(f'#ship-inventory [data-equipment-place="locker"][aria-label="Stored {name}"]')
            slot=page.locator(f'#ship-inventory [data-equipment-kind="ability"][data-equipment-place="slot"][data-equipment-index="{index}"]')
            item.drag_to(slot)
        fitted=page.evaluate('''()=>{const s=__cloakState,eq=s.shipEquipment;return eq.slots.ability.map(id=>({id,model:eq.instances[id].modelId}));}''')
        assert [entry['model'] for entry in fitted]==[22,24],fitted
        assert page.evaluate('nativeSaveStorage.read("normal").shipEquipment.slots.ability')==[entry['id'] for entry in fitted]
        page.screenshot(path=str(OUT/'fitted-inventory.png'))
        page.locator('.inventory-close').click()
        page.evaluate('''()=>{
          const s=__cloakState;Object.assign(s,{system:1,localBody:3,localBodySystem:1,x:-10000,y:-10000,phase:'flight',landed:false,localCruise:null,arrivalApproach:null});
          nativeShipMotion.stop(s);nativeShipSystems.invalidate(s);
          window.__cloakPaint=[];window.__cloakFrames=[];const draw=vexedFlightAssets.drawShip,render=CinematicCloakRenderer.render;
          window.vexedFlightAssets={...vexedFlightAssets,drawShip(ctx,art,x,y,width,angle,at,options){if(options.owner===__cloakState)__cloakPaint.push({canvas:ctx.canvas.id,canvasOnly:options.canvasOnly});return draw(ctx,art,x,y,width,angle,at,options);}};
          window.CinematicCloakRenderer={...CinematicCloakRenderer,render(ctx,options){const frame=CinematicCloakRenderer.snapshot(options.owner,options.time);if(ctx.canvas.id==='space')__cloakFrames.push({phase:frame.phase,profile:frame.signature?.id,color:frame.signature?.color,enhanced:options.enhanced,visibility:options.visibility});return render(ctx,options);}};
          window.nativeSimulation={...nativeSimulation,blocked:__cloakBlocked};nativeSimulationHost.checkpoint();
        }''')
        page.locator('#space').focus()
        page.wait_for_function('()=>!document.querySelector("#cloak-toggle").hidden&&!document.querySelector("#cloak-toggle").disabled')
        shield=page.evaluate('__cloakState.shields')
        page.keyboard.press('k')
        page.wait_for_function('()=>nativeShipCloak.active(__cloakState)')
        assert page.evaluate('__cloakState.shields')==0
        assert page.locator('#cloak-toggle').get_attribute('aria-pressed')=='true'
        page.wait_for_function('()=>nativeShipCloak.amount(__cloakState,__cloakState)>.999')
        page.wait_for_function('()=>__cloakPaint.some(p=>!p.canvas&&p.canvasOnly===true)&&__cloakFrames.some(f=>f.phase==="cloaked"&&f.profile===7&&f.color==="#83d9ff"&&f.enhanced&&f.visibility===.16)')
        page.screenshot(path=str(OUT/'cloaked-flight.png'))
        saved=page.evaluate('''()=>{const s=__cloakState,result=nativeSaveStorage.write(s);if(!result.ok)throw Error(result.error);return {fuel:s.antimatter,at:nativeSimulation.seconds(s),ids:s.shipEquipment.slots.ability,shield:s.cloak.shieldReserve};}''')
        assert 70<saved['fuel']<75
        page.reload();ready()
        page.evaluate('''()=>{const ensure=nativeShipEquipment.ensure;window.nativeShipEquipment={...nativeShipEquipment,ensure(s,h=s,...args){if(s?.captain&&h===s)window.__cloakState=s;return ensure(s,h,...args);}};}''')
        page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>!!window.__cloakState&&nativeShipCloak.active(__cloakState)')
        reloaded=page.evaluate('''()=>({fuel:__cloakState.antimatter,at:nativeSimulation.seconds(__cloakState),ids:__cloakState.shipEquipment.slots.ability,shield:__cloakState.shields})''')
        assert reloaded['ids']==saved['ids'] and reloaded['shield']==0
        assert abs((saved['fuel']-reloaded['fuel'])-(reloaded['at']-saved['at']))<.15,(saved,reloaded)
        page.wait_for_function('()=>!document.querySelector("#cloak-toggle").disabled')
        page.locator('#cloak-toggle').click()
        page.wait_for_function('()=>document.querySelector("#cloak-toggle").getAttribute("aria-pressed")==="false"')
        assert page.evaluate('nativeShipCloak.active(__cloakState)') is False
        assert page.evaluate('__cloakState.shields')==shield
        assert page.locator('#cloak-toggle').is_disabled()
        # Reuse one real NPC for the detection test; no population is fabricated.
        enemy=page.evaluate('''()=>{
          const s=__cloakState,h=s.civilianTraffic.ships.find(h=>!h.playerOwned&&h.shipType===6&&h.hull>0&&h.phase!=='disabled');
          if(!h)throw Error('No existing Saber available');nativeNpcLives.interrupt(s,h,'Cloak detection fixture');
          for(const key of ['journey','travelResume','destinationSystem','localLeg','dockingMove'])delete h[key];
          Object.assign(h,{system:s.system,x:s.x+200,y:s.y,heading:Math.PI,phase:'flight',antimatter:80});nativeShipMotion.stop(h);
          const grant=nativeShipEquipment.grant(s,22,{holder:h,location:'slot',slot:0});if(!grant.ok)throw Error(grant.error);
          nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);window.__cloakEnemy=h;
          const result=nativeShipCloak.toggle(s,h);if(!result.ok)throw Error(result.error);return h.id;
        }''')
        assert page.evaluate('nativeCombatShots.firingStatus(__cloakState,nativeShipDefinitions.describe(__cloakState),nativeShipDefinitions.describe(__cloakState,__cloakEnemy)).reason')=='cloaked'
        page.keyboard.press('j')
        page.wait_for_function('()=>!nativeShipCloak.active(__cloakEnemy)')
        assert page.locator('#tachyon-pulse').is_disabled()
        assert page.evaluate('nativeShipCloak.status(__cloakState,__cloakEnemy).remaining')>6
        page.wait_for_function('()=>!document.querySelector("#cloak-toggle").disabled')
        page.keyboard.press('k');page.wait_for_function('()=>nativeShipCloak.active(__cloakState)')
        page.evaluate('()=>{nativeSolEconomy.select(null);nativeAsteroidCombat.deselect();nativeCivilianTraffic.select(__cloakEnemy.id);}')
        page.keyboard.press('Space')
        page.wait_for_function('()=>!nativeShipCloak.active(__cloakState)')
        assert 'Weapons fire' in page.evaluate('__cloakState.cloak.reason')
        # A soft overlap uses the actual ship contact owner and reveals the regular cloak.
        ordinary=page.evaluate('''()=>{
          const s=__cloakState,h=__cloakEnemy;nativeShipSystems.relocate(s,s,'player',{x:1000000,y:0});
          nativeShipSystems.relocate(s,h,'civilian',{x:1000001,y:0});h.phase='flight';
          s.shipEquipment.instances[s.shipEquipment.slots.ability[0]].readyAt=0;s.antimatter=80;
          const hull=s.hull;nativeShipCloak.toggle(s);nativeShipTraffic.collide(s,1/60);
          const result={active:nativeShipCloak.active(s),reason:s.cloak.reason,hull:s.hull,oldHull:hull};
          window.__phaseBlocked=nativeSimulation.blocked;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();return result;
        }''')
        assert ordinary['active'] is False and ordinary['hull']==ordinary['oldHull'] and 'Ship contact' in ordinary['reason'],ordinary
        page.locator('#inventoryBtn').click();page.wait_for_selector('#ship-inventory canvas.ready')
        phase_item=page.locator('#ship-inventory [data-equipment-place="locker"][aria-label="Stored Phase Cloaking Device"]')
        phase_slot=page.locator('#ship-inventory [data-equipment-kind="ability"][data-equipment-place="slot"][data-equipment-index="0"]')
        phase_item.drag_to(phase_slot)
        assert page.evaluate('__cloakState.shipEquipment.instances[__cloakState.shipEquipment.slots.ability[0]].modelId')=='phase-cloak'
        page.screenshot(path=str(OUT/'phase-fitted-inventory.png'));page.locator('.inventory-close').click()
        page.evaluate('''()=>{
          const s=__cloakState,h=__cloakEnemy,rock=nativeSolAsteroids.forSystem(1).find(r=>!s.minedAsteroids?.includes(r.slotId)&&!s.destroyedAsteroids?.includes(r.slotId));
          window.__phaseRock=rock;nativeSolAsteroids.relocate(rock,{x:1000000,y:0,angle:0});
          nativeShipSystems.relocate(s,s,'player',{x:999800,y:0},{heading:0});
          nativeShipSystems.relocate(s,h,'civilian',{x:1000350,y:0});h.phase='docked';
          nativeShipSystems.invalidate(s);s.antimatter=80;
          window.nativeSimulation={...nativeSimulation,blocked:__phaseBlocked};nativeSimulationHost.checkpoint();
        }''')
        page.locator('#space').focus();page.wait_for_function('()=>!document.querySelector("#cloak-toggle").disabled')
        page.keyboard.press('k');page.wait_for_function('()=>nativeShipCloak.collisionPhased(__cloakState)')
        # Run the same authoritative flight/contact dispatch used by live flight.
        phase=page.evaluate('''()=>{
          const s=__cloakState,h=__cloakEnemy,rock=__phaseRock,hull=s.hull;
          for(const key of ['localLeg','lifeLeg','combatAI','dockingMove'])delete h[key];
          nativeShipSystems.relocate(s,h,'civilian',{x:1000350,y:0});h.phase='docked';nativeNpcLives.observeMotion(s,h);
          nativeShipSystems.move(s,s,'player',{velocity:{x:700,y:0},manualFlight:true},{maxSpeed:700,acceleration:1e9,braking:1e9,turnRate:1,damping:0},1);
          nativeAsteroidMotion.collide(s,1);nativeShipTraffic.collide(s,1);
          const p=nativeShipDefinitions.describe(s),result={x:p.x,y:p.y,hull:s.hull,oldHull:hull,active:nativeShipCloak.active(s),phased:p.collisionPhased,enemyX:h.x,lock:nativeCombatShots.firingStatus(s,nativeShipDefinitions.describe(s,h),p).reason};
          nativeShipSystems.relocate(s,s,'player',{x:rock.x,y:rock.y});
          s.asteroidMotion.rocks[rock.slotId]={x:rock.x,y:rock.y,angle:rock.angle||0,vx:0,vy:0,spin:0,at:nativeSimulation.seconds(s),system:1};
          const saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);return result;
        }''')
        assert phase['active'] and phase['phased'] and phase['hull']==phase['oldHull'] and phase['enemyX']==1000350 and phase['lock']=='cloaked',phase
        assert phase['x']>1000400,phase
        page.screenshot(path=str(OUT/'phase-flight.png'))
        page.reload();ready()
        page.evaluate('''()=>{const ensure=nativeShipEquipment.ensure;window.nativeShipEquipment={...nativeShipEquipment,ensure(s,h=s,...args){if(s?.captain&&h===s)window.__cloakState=s;return ensure(s,h,...args);}};}''')
        page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>window.__cloakState&&nativeShipCloak.collisionPhased(__cloakState)')
        assert page.evaluate('__cloakState.shipEquipment.instances[__cloakState.cloak.instanceId].modelId')=='phase-cloak'
        page.wait_for_function('()=>!document.querySelector("#cloak-toggle").disabled');page.locator('#cloak-toggle').click()
        page.wait_for_function('()=>document.querySelector("#cloak-toggle").getAttribute("aria-pressed")==="false"')
        assert page.evaluate('nativeShipCloak.active(__cloakState)') is False
        emerged=page.evaluate('''()=>{const s=__cloakState,p=nativeShipDefinitions.describe(s),rock=nativeSolAsteroids.forSystem(1).find(r=>Math.abs(r.x-1000000)<1&&Math.abs(r.y)<1);if(!rock)throw Error('Saved displaced rock missing');return {distance:Math.hypot(p.x-rock.x,p.y-rock.y),minimum:rock.size*.5+nativeShipMotion.shipRadius(p),phased:p.collisionPhased,remaining:nativeShipCloak.status(s).remaining};}''')
        assert emerged['distance']>emerged['minimum'] and emerged['phased'] is False and emerged['remaining']>9,emerged
        assert not report['errors'],report['errors']
        report.update(passed=True,prices=[13500,8000,48000],realPurchasesAndFitting=True,inventoryEvidence=True,keyboardCloak=True,showcaseDistortionRenderer=True,shipSignature='Engine phase veil',shieldsDownAndRestored=True,normalContinueRetainsCloakAndEquipment=True,noSecondActivationCharge=True,tachyonRevealsExistingNpc=enemy,enemyLocksBlocked=True,firingRevealsPlayer=True,regularContactReveals=True,phasePassesShipsAndAsteroids=phase,phaseContinueAndSafeReentry=emerged)
        browser.close()
finally:
    server.shutdown()
    (OUT/'browser.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
