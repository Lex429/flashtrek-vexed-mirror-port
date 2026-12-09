"""Select a real ship, hail with Ctrl, converse and settle conserved trades."""
import functools
import http.server
import json
import os
import sys
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'ship-comms'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
errors=[]
try:
    with sync_playwright() as p:
        channel=os.environ.get('BROWSER_CHANNEL','msedge')
        chat_test='--captain-chat' in sys.argv
        touch=chat_test and '--webkit' in sys.argv
        if touch:
            browser=p.webkit.launch(executable_path=p.webkit.executable_path)
            page=browser.new_page(**p.devices['iPhone 13'])
        else:
            browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
            page=browser.new_page(viewport={'width':1440,'height':1000})
        page.emulate_media(reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>nativeNpcDev.getState()&&nativeSolAsteroids.placements.length',timeout=120000)
        page.evaluate('''voice=>{
          const s=JSON.parse(JSON.stringify(nativeNpcDev.getState()));
          Object.assign(s,{devMode:false,captain:'Hail browser check',shipName:'Wayfarer',shipType:7,system:1,x:9000,y:9000,hull:50,shields:50,
            phase:'flight',landed:false,localCruise:null,arrivalApproach:null,journey:null,localContracts:[],minerals:{trellium:20},
            solFreightHold:{5:3},antimatter:60,dilithium:25,deuranium:0,food:12,latinum:10000,speed:0,angle:0,weapons:[1],weaponInventory:[],miningTool:false});
          for(const k of ['shipEquipment','weaponLoadout','repairBay','inventoryLayout','shipCommunications'])delete s[k];
          nativeShipEquipment.ensure(s);
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(value){window.__hailState=value;return restore(value);};
          if(!nativeSaveStorage.write(s).ok)throw Error('Fixture save failed');resumeNativeGame('normal');
          const live=__hailState,h=live.civilianTraffic.ships.find(v=>v.hull>0&&!v.playerOwned&&(voice===null||nativeCaptainVoices.profile({category:"civilian",id:v.id,generation:v.lifeGeneration})===voice));
          window.__hailShip=h;window.__hailId=h.id;
          Object.assign(h,{system:1,shipType:7,name:'SS Meridian',x:9130,y:9000,heading:0,phase:'docked',timer:100000,scriptedDemo:true,
            hull:50,shields:50,credits:5000,cargo:{good:0,tons:2},oreHold:0,repairDeuranium:2,fleetStores:{version:1,stacks:{'freight:5':8}},
            task:{id:'hail-delivery',status:'active',kind:'freight',reason:'Deliver ore to Earth',phase:'delivery',requirements:{}}});
          for(const k of ['localLeg','lifeLeg','journey','retaliationId','retaliationTargetId','combatAI','factionResponse','shipEquipment','weaponLoadout','repairBay','inventoryLayout','weapons','weaponInventory','cloak'])delete h[k];
          nativeShipEquipment.ensure(live,h);const spare=nativeShipEquipment.grant(live,'standard-engine',{holder:h}).instance;
          Object.assign(spare,{condition:31,readyAt:123.75,upgrades:{level:2}});window.__hailSpare=spare.id;
          nativeNpcLives.refreshLocation(live,h);nativeShipSystems.refreshShip(live,h,'civilian');nativeShipSystems.refreshShip(live,live,'player');
          window.__hailRef=nativeShipComms.reference(nativeShipSystems.resolve(live,h.id,1));
          if(!__hailRef)throw Error('Missing hail subject');
        }''', (2 if touch else 1) if chat_test else None)
        page.locator('#space').focus()
        if page.evaluate('nativeTargetingActions.snapshot().lock')!=page.evaluate('"civilian:"+__hailId'):
            page.keyboard.press('ShiftLeft')
        page.wait_for_function('()=>nativeTargetingActions.snapshot().lock==="civilian:"+__hailId')
        if touch:
            page.locator('#hailBtn').tap()
        else:
            page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        assert page.locator('#ship-comms-title').inner_text()=='SS Meridian'
        if chat_test:
            from captain_chat_scenario import run
            if not touch:
                page.context.new_cdp_session(page).send('Emulation.setCPUThrottlingRate',{'rate':4})
            run(page, page.context, OUT, touch=touch, model='--captain-model' in sys.argv)
            assert not errors, errors
            print(json.dumps({'captainChat': 'passed', 'errors': errors}))
            browser.close()
            sys.exit(0)
        assert page.locator('[data-comms-help]').is_hidden()
        assert page.locator('[data-comms-raid]').is_hidden()
        before=page.evaluate('nativeSimulation.seconds(__hailState)')
        page.wait_for_timeout(250)
        assert page.evaluate('nativeSimulation.seconds(__hailState)')==before
        assert page.locator('#game').evaluate('n=>n.inert')
        page.locator('[data-comms-action="greet"]').click()
        greeting=page.locator('.comms-log span').inner_text()
        assert greeting==page.evaluate('nativeShipHailDialogue.greeting(__hailState,__hailRef)')
        page.keyboard.press('Escape')
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        page.locator('[data-comms-action="greet"]').click()
        assert page.locator('.comms-log span').inner_text()==greeting
        page.locator('[data-comms-action="work"]').click()
        assert 'Deliver ore to Earth' in page.locator('.comms-log').inner_text()
        page.locator('[data-comms-action="trade"]').click()
        page.wait_for_selector('.comms-trade')
        assert page.locator('.comms-conversation').is_hidden()
        assert page.locator('.comms-trade input').count()==0
        assert page.locator('[data-chat-input]').is_hidden()
        assert page.locator('[data-comms-key="freight:hold"]').count()==0
        assert page.locator('[data-comms-key="supply:deuranium"][data-comms-trade="buy"]').count()==0
        def find_trade(key,direction):
            previous=page.locator('[data-comms-page="previous"]')
            while previous.is_enabled(): previous.click()
            for _ in range(50):
                button=page.locator(f'[data-comms-key="{key}"][data-comms-trade="{direction}"]')
                if button.count(): return button
                following=page.locator('[data-comms-page="next"]')
                assert following.is_enabled(),(key,direction,page.locator('.comms-items').inner_text())
                following.click()
            raise AssertionError('Item missing from paged market: '+key)
        def fits():
            return page.locator('#ship-comms').evaluate('root=>{const problems=[],box=root.querySelector(".comms-console").getBoundingClientRect();for(const n of root.querySelectorAll("button,.comms-trade,.comms-items,.comms-body,main,.comms-market-tools,.comms-conversation,.comms-log,footer")){if(!n.getClientRects().length)continue;const r=n.getBoundingClientRect(),css=getComputedStyle(n);if(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1)problems.push({class:n.className,text:n.textContent.slice(0,40),why:"clipped"});if(n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2)problems.push({class:n.className,why:"overflow",client:[n.clientWidth,n.clientHeight],scroll:[n.scrollWidth,n.scrollHeight]});if(/auto|scroll/.test(css.overflowX+css.overflowY))problems.push({class:n.className,why:"scroll area"});}return problems;}')
        total=page.evaluate('__hailState.latinum+__hailShip.credits')
        page.locator('[data-comms-quantity="5"]').click()
        buy=find_trade('freight:5','buy')
        assert 'Buy 5' in buy.inner_text() and '95 L' in buy.inner_text()
        buy.hover()
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'hoverSell','8','Food','19')") == page.locator('.comms-notice').inner_text()
        page.locator('#ship-comms-title').hover()
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'busy')") in page.locator('.comms-notice').inner_text()
        # Buying and selling are visible together on the same item row.
        assert buy.locator('..').locator('[data-comms-trade="sell"]').count()==1
        buy.click()
        assert 'Bought 5 t Food' in page.locator('.comms-notice').inner_text()
        assert page.evaluate('__hailState.solFreightHold[5]')==8
        assert page.evaluate('__hailShip.fleetStores.stacks["freight:5"]')==3
        assert page.evaluate('__hailState.latinum+__hailShip.credits')==total
        find_trade('mineral:trellium','sell').click()
        assert page.evaluate('__hailState.minerals.trellium')==15
        assert page.evaluate('__hailShip.fleetStores.stacks["mineral:trellium"]')==5
        assert page.evaluate('__hailShip.cargo.tons')==2
        assert page.evaluate('__hailState.latinum+__hailShip.credits')==total
        snapshot=page.evaluate('({s:__hailState.minerals,h:__hailShip,latinum:__hailState.latinum,layout:__hailState.inventoryLayout})')
        page.evaluate('()=>{window.__hailStorage=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Trade save rejected"})};}')
        find_trade('mineral:trellium','sell').click()
        assert 'Trade save rejected' in page.locator('.comms-notice').inner_text()
        after=page.evaluate('({s:__hailState.minerals,h:__hailShip,latinum:__hailState.latinum,layout:__hailState.inventoryLayout})')
        assert after==snapshot,{k:{'before':snapshot[k],'after':after[k]} for k in snapshot if snapshot[k]!=after[k]}
        page.evaluate('window.nativeSaveStorage=__hailStorage')
        page.locator('[data-comms-category="equipment"]').click()
        assert page.locator('.encounter-trade-quantity').is_hidden()
        spare=page.evaluate('__hailSpare')
        find_trade('equipment:'+spare,'buy').click()
        assert page.evaluate('id=>__hailState.shipEquipment.instances[id]?.condition',spare)==31
        assert page.evaluate('id=>__hailState.shipEquipment.instances[id]?.readyAt',spare)==123.75
        assert page.evaluate('id=>__hailState.shipEquipment.instances[id]?.upgrades.level',spare)==2
        # Max uses the real remaining capacity, including a fractional load.
        page.evaluate('()=>{__hailState.deuranium=nativeShipDefinitions.forEntity(__hailState).cargo-nativeShipEquipment.cargoUsed(__hailState)-1.25;}')
        page.locator('[data-comms-category="goods"]').click()
        page.locator('[data-comms-quantity="max"]').click()
        buy=find_trade('freight:5','buy')
        assert 'Buy 1.25' in buy.inner_text(),buy.inner_text()
        buy.click()
        assert page.evaluate('__hailState.solFreightHold[5]')==9.25
        assert page.evaluate('__hailShip.fleetStores.stacks["freight:5"]')==1.75
        page.evaluate('__hailState.deuranium=0')
        page.locator('[data-comms-quantity="1"]').click()
        assert not fits(),fits()
        page.screenshot(path=str(OUT/'desktop-conversation-trade.png'))
        # A large inventory stays paged. Every viewport has fully visible controls
        # and no scrolling element, including after changing page and quantity.
        page.evaluate('()=>{for(let i=0;i<25;i++){const item=nativeShipEquipment.grant(__hailState,"standard-engine",{holder:__hailShip}).instance;item.condition=50+i;}}')
        viewports=[(1440,1000),(1050,740),(800,600),(390,844),(360,640),(740,420)]
        for width,height in viewports:
            page.set_viewport_size({'width':width,'height':height})
            page.wait_for_timeout(150)
            for category in ['goods','equipment']:
                page.locator(f'[data-comms-category="{category}"]').click()
                assert not fits(),(width,height,category,fits())
                assert page.locator('.comms-items article').count()<=5
                following=page.locator('[data-comms-page="next"]')
                assert following.is_enabled()
                following.click()
                assert not fits(),(width,height,category,'page 2',fits())
            page.screenshot(path=str(OUT/f'trade-{width}x{height}.png'))
        page.set_viewport_size({'width':1440,'height':1000})
        page.locator('[data-comms-back]').click()
        for _ in range(12): page.locator('[data-comms-action="work"]').click()
        assert page.locator('.comms-log p').count()==1
        assert not fits(),fits()
        page.screenshot(path=str(OUT/'streamlined-conversation.png'))
        page.evaluate('()=>{const ref=__hailRef;__hailState.shipCommunications.contacts[`${ref.category}:${ref.id}:${ref.generation}`].threatSeed=1000;}')
        page.locator('[data-comms-action="threaten"]').click()
        assert page.locator('.comms-trade').is_hidden()
        page.locator('[data-comms-action="trade"]').click()
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'tradeThreat')") in page.locator('.comms-log').inner_text()
        assert page.locator('.comms-trade').is_hidden()
        page.screenshot(path=str(OUT/'threat-refused.png'))
        page.keyboard.press('Escape')
        page.wait_for_selector('#ship-comms',state='hidden')
        assert not page.locator('#game').evaluate('n=>n.inert')
        page.wait_for_function('before=>nativeSimulation.seconds(__hailState)>before',arg=before,timeout=15000)
        page.keyboard.press('ControlRight')
        page.wait_for_selector('#ship-comms')
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'threatOpen')") in page.locator('.comms-log').inner_text()
        # Continue restores trades and the ship's remembered response.
        page.keyboard.press('Escape')
        page.evaluate('()=>{if(!nativeSaveStorage.write(__hailState).ok)throw Error("Save failed");}')
        page.reload()
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(s){window.__hailState=s;return restore(s);};}')
        page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>window.__hailState?.shipCommunications?.history?.length>0')
        assert page.evaluate('__hailState.solFreightHold[5]')==9.25
        assert page.evaluate('__hailState.minerals.trellium')==15
        assert page.evaluate('Object.values(__hailState.shipEquipment.instances).some(i=>i.condition===31&&i.upgrades?.level===2&&i.readyAt===123.75)')
        assert page.evaluate('Object.values(__hailState.shipCommunications.contacts).some(c=>c.threatUntil>nativeSimulation.seconds(__hailState))')
        # Disabled ships expose help and raiding in the same Ctrl hail console.
        page.wait_for_function('()=>document.body.classList.contains("playing")&&!nativeMenuTransition.snapshot().active')
        page.evaluate('''()=>{
          const s=__hailState,h=s.civilianTraffic.ships.find(v=>v.name==='SS Meridian');window.__hailShip=h;window.__hailId=h.id;
          Object.assign(s,{deuranium:20,hull:50,phase:'flight',speed:0,vx:0,vy:0});
          Object.assign(h,{system:s.system,x:s.x+130,y:s.y,hull:10,shields:0,phase:'disabled',repairDeuranium:0,cargo:{good:5,tons:2},oreHold:0});
          for(const k of ['localLeg','lifeLeg','journey','commsHostility','retaliationTargetId','factionResponse'])delete h[k];
          s.shipCommunications={version:1,contacts:{},history:[]};s.shipRepairs.nextPollAt=nativeSimulation.seconds(s)+10000;
          nativeNpcLives.refreshLocation(s,h);nativeShipSystems.refreshShip(s,h,'civilian');nativeShipSystems.refreshShip(s,s,'player');nativeCivilianTraffic.select(h.id);
        }''')
        page.locator('#space').focus()
        page.wait_for_function('()=>nativeTargetingActions.snapshot().lock==="civilian:"+__hailId')
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        assert page.locator('[data-comms-help]').is_visible()
        assert page.locator('[data-comms-raid]').is_enabled()
        page.locator('[data-comms-help]').click()
        assert '8 deuranium' in page.locator('[data-comms-help-cost]').inner_text()
        assert page.evaluate('__hailState.deuranium')==20
        for width,height in viewports:
            page.set_viewport_size({'width':width,'height':height})
            page.wait_for_timeout(100)
            assert not fits(),('disabled-help',width,height,fits())
            page.screenshot(path=str(OUT/f'disabled-help-{width}x{height}.png'))
        page.set_viewport_size({'width':1440,'height':1000})
        # Viewing or cancelling a help offer never spends supplies.
        page.keyboard.press('Escape')
        assert page.evaluate('__hailState.deuranium')==20
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        page.evaluate('__hailState.deuranium=0')
        page.locator('[data-comms-help]').click()
        assert page.locator('[data-comms-confirm-help]').is_disabled()
        assert 'no repair deuranium' in page.locator('[data-comms-help-detail]').inner_text()
        page.evaluate('__hailState.deuranium=1')
        page.locator('[data-comms-help]').click()
        assert 'Partial repair' in page.locator('[data-comms-help-detail]').inner_text()
        page.evaluate('__hailState.deuranium=20')
        page.locator('[data-comms-help]').click()
        repair_before=page.evaluate('({supplies:__hailState.deuranium,repairs:__hailState.shipRepairs,dots:__hailState.repairBay})')
        page.evaluate('()=>{window.__hailStorage=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Help save rejected"})};}')
        page.locator('[data-comms-confirm-help]').click()
        assert 'Help save rejected' in page.locator('.comms-notice').inner_text()
        assert page.evaluate('({supplies:__hailState.deuranium,repairs:__hailState.shipRepairs,dots:__hailState.repairBay})')==repair_before
        page.evaluate('window.nativeSaveStorage=__hailStorage')
        page.locator('[data-comms-confirm-help]').click()
        page.wait_for_selector('#ship-comms',state='hidden')
        page.wait_for_function('()=>__hailShip.hull>10',timeout=30000)
        assert page.evaluate('__hailState.deuranium')<20
        page.evaluate('''()=>{
          const s=__hailState;for(let i=0;i<2400&&nativeShipRepairs.playerDronesDeployed(s);i++){
            nativeSimulation.advance(s,.25);nativeShipRepairs.advance(s,.25);
          }
        }''')
        repaired=page.evaluate('({hull:__hailShip.hull,material:__hailState.deuranium,missions:__hailState.shipRepairs.missions,dots:__hailState.repairBay})')
        assert abs(repaired['hull']-50)<1e-6,repaired
        assert abs(page.evaluate('__hailState.deuranium')-12)<1e-6
        assert not page.evaluate('nativeShipRepairs.playerDronesDeployed(__hailState)')
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        assert page.locator('[data-comms-help]').is_hidden()
        assert page.locator('[data-comms-raid]').is_hidden()
        page.keyboard.press('Escape')
        # Raids obey shield/range limits and use the existing inventory and Take all.
        page.evaluate('''()=>{
          const s=__hailState,h=__hailShip;
          Object.assign(h,{x:s.x+130,y:s.y,phase:'disabled',hull:10,shields:5,repairDeuranium:0,credits:125,
            cargo:{good:5,tons:2},fleetStores:{version:1,stacks:{'mineral:trellium':3,'freight:5':2}}});
          for(const k of ['localLeg','lifeLeg','journey'])delete h[k];
          s.deuranium=0;s.shipRepairs.nextPollAt=nativeSimulation.seconds(s)+10000;
          nativeNpcLives.refreshLocation(s,h);nativeShipSystems.refreshShip(s,h,'civilian');
        }''')
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        assert page.locator('[data-comms-raid]').is_disabled()
        assert 'shields' in page.locator('[data-comms-raid]').get_attribute('title')
        page.keyboard.press('Escape')
        page.evaluate('()=>{__hailShip.shields=0;__hailShip.x=__hailState.x+500;nativeShipSystems.refreshShip(__hailState,__hailShip,"civilian");}')
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        assert page.locator('[data-comms-raid]').is_disabled()
        page.locator('[data-comms-help]').click()
        assert '350' in page.locator('[data-comms-help-detail]').inner_text()
        page.keyboard.press('Escape')
        page.evaluate('()=>{__hailShip.x=__hailState.x+130;__hailState.deuranium=nativeShipDefinitions.forEntity(__hailState).cargo-nativeShipEquipment.cargoUsed(__hailState)-1.25;nativeShipSystems.refreshShip(__hailState,__hailShip,"civilian");}')
        page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        wallet=page.evaluate('__hailState.latinum')
        page.locator('[data-comms-raid]').click()
        page.wait_for_selector('#ship-loot')
        assert page.locator('#ship-comms').is_hidden()
        assert not page.locator('#game').evaluate('n=>n.inert')
        page.screenshot(path=str(OUT/'disabled-raid-inventory.png'))
        page.locator('[data-loot-take-all]').click()
        assert page.evaluate('__hailState.latinum')==wallet+125
        assert page.evaluate('__hailShip.credits')==0
        assert abs(page.evaluate('__hailShip.cargo.tons')-.75)<1e-6
        assert abs(page.evaluate('nativeShipEquipment.cargoUsed(__hailState)-nativeShipDefinitions.forEntity(__hailState).cargo'))<1e-6
        assert 'some cargo remains' in page.locator('.loot-message').inner_text()
        assert ' L' in page.locator('[data-owner="player"] .loot-grid').inner_text()
        page.screenshot(path=str(OUT/'disabled-raid-take-all.png'))
        page.keyboard.press('Escape')
        page.wait_for_selector('#ship-loot',state='hidden')
        assert not errors,errors
        print(json.dumps({'ok':True,'errors':errors,'screenshots':str(OUT)}))
        browser.close()
finally:
    server.shutdown()
