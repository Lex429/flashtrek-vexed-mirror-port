"""Real threat offers, repeated extortion, durable free transfers and armed retaliation."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results'/'ship-extortion'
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
        page.emulate_media(reduced_motion='reduce')
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>nativeNpcDev.getState()&&nativeSolAsteroids.placements.length',timeout=120000)
        page.evaluate('''()=>{
          const s=JSON.parse(JSON.stringify(nativeNpcDev.getState()));
          Object.assign(s,{devMode:false,captain:'Hail browser check',shipName:'Wayfarer',shipType:7,system:1,x:9000,y:9000,hull:50,shields:50,
            phase:'flight',landed:false,localCruise:null,arrivalApproach:null,journey:null,localContracts:[],minerals:{trellium:20},
            solFreightHold:{5:3},antimatter:60,dilithium:25,deuranium:0,food:12,latinum:10000,speed:0,angle:0,weapons:[1],weaponInventory:[],miningTool:false});
          for(const k of ['shipEquipment','weaponLoadout','repairBay','inventoryLayout','shipCommunications'])delete s[k];
          nativeShipEquipment.ensure(s);
          const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(value){window.__hailState=value;return restore(value);};
          if(!nativeSaveStorage.write(s).ok)throw Error('Fixture save failed');resumeNativeGame('normal');
          const live=__hailState,h=live.civilianTraffic.ships.find(v=>v.hull>0&&!v.playerOwned);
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
        }''')
        page.evaluate("""()=>{
          const s=__hailState,h=__hailShip,bank=nativeShipEquipment.ensure(s,h);
          h.hull=nativeShipDefinitions.forEntity(s,h).hull*.3;h.shields=0;h.npcRole='civilian';h.role='trading';h.crewTraits={version:1,caution:.95,aggression:.05};
          for(const id of bank.slots.weapon.filter(Boolean))nativeShipEquipment.move(s,{holder:h,category:'weapon',fromType:'slot',fromIndex:bank.slots.weapon.indexOf(id),toType:'locker',toIndex:bank.locker.length});
          nativeShipSystems.refreshShip(s,h,'civilian');window.__hailRef=nativeShipComms.reference(nativeShipSystems.resolve(s,h.id,1));
          s.shipCommunications={version:1,contacts:{[`${__hailRef.category}:${__hailRef.id}:${__hailRef.generation}`]:{threatSeed:0}},history:[]};
        }""")
        page.locator('#space').focus();page.keyboard.press('ShiftLeft')
        page.wait_for_function('()=>nativeTargetingActions.snapshot().lock==="civilian:"+__hailId')
        page.keyboard.press('ControlLeft');page.wait_for_selector('#ship-comms')
        def positions(include_offer=False):
            return page.locator('#ship-comms').evaluate('(root,include)=>{const selectors=["[data-comms-action]","[data-comms-close]"];if(include)selectors.push("[data-comms-take-offer]");return Object.fromEntries([...document.querySelectorAll(selectors.map(s=>"#ship-comms "+s).join(","))].map(n=>{const r=n.getBoundingClientRect();return [n.dataset.commsAction||("commsTakeOffer" in n.dataset?"take":"close"),[r.x,r.y,r.width,r.height]];}));}',include_offer)
        def stable(expected,include_offer=False):
            actual=positions(include_offer)
            assert expected.keys()==actual.keys()
            for name,rectangle in expected.items():
                assert all(abs(a-b)<=.5 for a,b in zip(rectangle,actual[name])),{'button':name,'before':rectangle,'after':actual[name]}
        def seed_offer(refuse=False):
            page.evaluate('refuse=>{const ref=__hailRef,c=__hailState.shipCommunications.contacts[`${ref.category}:${ref.id}:${ref.generation}`];c.threatSeed=0;if(refuse)for(let seed=0;seed<10000;seed++){if(((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296>.999){c.threatSeed=seed;break;}}}',refuse)
        # Button targets must stay put through longer replies, appearing offers,
        # refusal, label changes, and repeated threats at every supported size.
        for width,height in [(1440,1000),(800,600),(360,640),(740,420)]:
            page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(100)
            seed_offer(True);page.locator('[data-comms-action="threaten"]').click()
            assert page.locator('.comms-offer').is_hidden()
            baseline=positions()
            page.locator('[data-comms-action="greet"]').click();stable(baseline)
            page.locator('[data-comms-action="work"]').click();stable(baseline)
            seed_offer();page.locator('[data-comms-action="threaten"]').click()
            page.wait_for_selector('.comms-offer');stable(baseline)
            with_offer=positions(True)
            page.locator('[data-comms-action="greet"]').click();stable(with_offer,True)
            page.locator('[data-comms-action="work"]').click();stable(with_offer,True)
        page.set_viewport_size({'width':1440,'height':1000});page.wait_for_timeout(100)
        seed_offer()
        page.locator('[data-comms-action="threaten"]').click()
        page.wait_for_selector('.comms-offer')
        offer=page.evaluate('nativeShipComms.offerStatus(__hailState,__hailRef).offer')
        before=page.evaluate('({money:__hailState.latinum,npcMoney:__hailShip.credits,ore:__hailState.solFreightHold[0]||0,cargo:__hailShip.cargo.tons})')
        assert page.locator('[data-comms-take-offer]').is_enabled()
        assert 'pay nothing' in page.locator('[data-comms-offer-status]').inner_text()
        page.screenshot(path=str(OUT/'01-surrender-offer.png'))
        offered_positions=positions(True)
        fixed_positions=positions()
        # Offers fit the same compact console without scrollbars.
        for width,height in [(1440,1000),(800,600),(360,640),(740,420)]:
            page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(100)
            issues=page.locator('#ship-comms').evaluate('root=>{const box=root.querySelector(".comms-console").getBoundingClientRect(),errors=[];for(const n of root.querySelectorAll("button,.comms-conversation,.comms-log,.comms-offer,main")){if(!n.getClientRects().length)continue;const r=n.getBoundingClientRect(),css=getComputedStyle(n);if(r.top<box.top-1||r.bottom>box.bottom+1||r.left<box.left-1||r.right>box.right+1||n.scrollHeight>n.clientHeight+2||n.scrollWidth>n.clientWidth+2||/auto|scroll/.test(css.overflowX+css.overflowY))errors.push({class:n.className,text:n.textContent.slice(0,35),client:[n.clientWidth,n.clientHeight],scroll:[n.scrollWidth,n.scrollHeight]});}return errors;}')
            assert not issues,(width,height,issues)
            page.screenshot(path=str(OUT/f'offer-{width}x{height}.png'))
        page.set_viewport_size({'width':1440,'height':1000})
        # A rejected verified write leaves the offer and both actual holders alone.
        snapshot=page.evaluate('({h:__hailShip,freight:__hailState.solFreightHold,money:__hailState.latinum,contacts:__hailState.shipCommunications})')
        page.evaluate('()=>{window.__offerStorage=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Offer save rejected"})};}')
        page.locator('[data-comms-take-offer]').click()
        assert 'Offer save rejected' in page.locator('.comms-notice').inner_text()
        stable(offered_positions,True)
        assert page.evaluate('({h:__hailShip,freight:__hailState.solFreightHold,money:__hailState.latinum,contacts:__hailState.shipCommunications})')==snapshot
        page.evaluate('window.nativeSaveStorage=__offerStorage')
        page.locator('[data-comms-take-offer]').click()
        assert page.locator('.comms-offer').is_hidden()
        stable(fixed_positions)
        assert page.evaluate('__hailState.latinum')==before['money']+offer['credits']
        assert page.evaluate('__hailShip.credits')==before['npcMoney']-offer['credits']
        assert abs(page.evaluate('__hailState.solFreightHold[0]')-before['ore']-offer['item']['quantity'])<1e-9
        assert abs(page.evaluate('__hailShip.cargo.tons+__hailState.solFreightHold[0]')-before['cargo']-before['ore'])<1e-9
        assert page.locator('[data-comms-threat-label]').inner_text()=='Demand more'
        assert not page.evaluate('id=>nativeNpcLives.takeCommsOffer(__hailState,__hailRef,id,()=>({ok:true})).ok',offer['id'])
        page.locator('[data-comms-action="threaten"]').click()
        page.wait_for_selector('.comms-offer')
        second=page.evaluate('nativeShipComms.offerStatus(__hailState,__hailRef).offer')
        assert second['id']!=offer['id']
        stable(offered_positions,True)
        page.screenshot(path=str(OUT/'02-demand-more.png'))
        # Save/Continue keeps the same outstanding offer, not a regenerated reward.
        page.keyboard.press('Escape');page.reload()
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(s){window.__hailState=s;return restore(s);};}')
        page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>window.__hailState?.shipCommunications?.history?.length>0')
        page.evaluate("""()=>{
          window.__hailShip=__hailState.civilianTraffic.ships.find(h=>h.name==='SS Meridian');window.__hailId=__hailShip.id;
          window.__hailRef=nativeShipComms.reference(nativeShipSystems.resolve(__hailState,__hailId,1));
          nativeCivilianTraffic.select(__hailId);nativeShipSystems.refreshShip(__hailState,__hailShip,'civilian');
        }""")
        page.locator('#space').focus();page.keyboard.press('ControlRight');page.wait_for_selector('.comms-offer')
        assert page.locator('[data-comms-take-offer]').get_attribute('data-offer-id')==second['id']
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'offerStands')") in page.locator('.comms-log').inner_text()
        page.locator('[data-comms-take-offer]').click()
        assert abs(page.evaluate('(__hailShip.cargo?.tons||0)+__hailState.solFreightHold[0]')-before['cargo']-before['ore'])<1e-9
        # A healthy, stronger armed crew can instead end the channel and shoot
        # through the existing shared weapon/recharge/combat owners.
        page.evaluate("""()=>{
          const s=__hailState,h=__hailShip,bank=nativeShipEquipment.ensure(s,h),gun=nativeShipEquipment.grant(s,1,{holder:h}).instance;
          const result=nativeShipEquipment.move(s,{holder:h,category:'weapon',fromType:'locker',fromIndex:bank.locker.indexOf(gun.id),toType:'slot',toIndex:0});if(!result.ok)throw Error(result.error);
          h.hull=nativeShipDefinitions.forEntity(s,h).hull;h.shields=nativeShipDefinitions.forEntity(s,h).shields;h.crewTraits={version:1,caution:.05,aggression:.95};s.hull=20;s.shields=0;
          s.shipCommunications.contacts[`${__hailRef.category}:${__hailRef.id}:${__hailRef.generation}`].threatSeed=0;
          nativeShipSystems.refreshShip(s,h,'civilian');nativeShipSystems.refreshShip(s,s,'player');window.__attackWeapon=gun.id;
          if(nativeShipComms.threatAssessment(s,__hailRef).attackChance<=.2361)throw Error('Attack fixture is not sufficiently confident');
        }""")
        page.locator('[data-comms-action="threaten"]').click()
        page.wait_for_selector('#ship-comms',state='hidden')
        assert not page.locator('#game').evaluate('n=>n.inert')
        page.wait_for_function('()=>__hailShip.combatAI?.shots>0',timeout=30000)
        assert page.evaluate('__hailShip.retaliationTargetId')=='player'
        assert page.evaluate('__hailShip.shipEquipment.instances[__attackWeapon].readyAt')>0
        page.screenshot(path=str(OUT/'03-threat-retaliation.png'))
        page.locator('#space').focus();page.keyboard.press('ControlLeft')
        page.wait_for_selector('#ship-comms')
        assert page.locator('[data-comms-threat-label]').inner_text()=='Apologize'
        assert page.locator('[data-comms-action="trade"]').is_disabled()
        apology_positions=positions()
        page.evaluate("""()=>{
          const s=__hailState,h=__hailShip;h.ownerGovernmentId=1;s.hull=nativeShipDefinitions.forEntity(s).hull;s.shields=nativeShipDefinitions.forEntity(s).shields;
          for(const [id,government,dy]of [[910001,1,100],[910002,2,-100]]){
            const other=JSON.parse(JSON.stringify(h));Object.assign(other,{id,name:'Hail squad '+id,x:s.x+220,y:s.y+dy,ownerGovernmentId:government,phase:'docked',timer:100000,crewTraits:{version:1,caution:.1,aggression:.9}});
            for(const key of ['shipEquipment','weaponLoadout','repairBay','equipmentOwner','inventoryLayout','retaliationId','retaliationTargetId','retaliationUntil','combatAI','commsHostility','factionResponse','combatInterruption','journey','localLeg'])delete other[key];
            s.civilianTraffic.ships.push(other);
          }
          nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidateShips(s);
          window.__apologyAlly=nativeNpcLives.find(s,910001);window.__apologyForeign=nativeNpcLives.find(s,910002);
          for(const actor of [__apologyAlly,__apologyForeign]){nativeShipEquipment.ensure(s,actor);nativeCivilianTraffic.retaliate(s,actor,'player');}
          window.__apologyStanding=JSON.stringify(s.localPrestige);
        }""")
        def apology_seed(high=False):
            page.evaluate('high=>{const ref=__hailRef,c=__hailState.shipCommunications.contacts[`${ref.category}:${ref.id}:${ref.generation}`];for(let seed=0;seed<10000;seed++){const roll=((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;if(high?roll>.999:roll<.001){c.apologySeed=seed;break;}}}',high)
        apology_seed(True)
        page.locator('[data-comms-action="threaten"]').click()
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'rejected')") in page.locator('.comms-log').inner_text()
        assert page.locator('[data-comms-threat-label]').inner_text()=='Apologize'
        page.locator('#ship-comms-title').hover()
        page.locator('[data-comms-action="threaten"]').hover()
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'challenge')") in page.locator('.comms-notice').inner_text()
        assert page.locator('[data-comms-action="trade"]').is_disabled()
        assert page.evaluate('__hailShip.retaliationTargetId')=='player'
        assert page.evaluate('__apologyAlly.retaliationTargetId')=='player'
        stable(apology_positions)
        page.screenshot(path=str(OUT/'04-apology-rejected.png'))
        apology_seed()
        snapshot=page.evaluate('({contacts:__hailState.shipCommunications,retaliations:__hailState.civilianTraffic.retaliations,ship:__hailShip,ally:__apologyAlly})')
        page.evaluate('()=>{window.__peaceStorage=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Ceasefire save rejected"})};}')
        page.locator('[data-comms-action="threaten"]').click()
        assert 'Ceasefire save rejected' in page.locator('.comms-notice').inner_text()
        assert page.evaluate('({contacts:__hailState.shipCommunications,retaliations:__hailState.civilianTraffic.retaliations,ship:__hailShip,ally:__apologyAlly})')==snapshot
        page.evaluate('window.nativeSaveStorage=__peaceStorage')
        page.locator('[data-comms-action="threaten"]').click()
        assert page.evaluate("nativeCaptainVoices.speak(__hailRef,'accepted')") in page.locator('.comms-log').inner_text()
        assert page.locator('[data-comms-threat-label]').inner_text()!='Apologize'
        assert page.locator('[data-comms-action="trade"]').is_enabled()
        assert page.evaluate('__hailShip.retaliationTargetId??null') is None
        assert page.evaluate('__apologyAlly.retaliationTargetId??null') is None
        assert page.evaluate('__apologyForeign.retaliationTargetId')=='player'
        assert page.evaluate('JSON.stringify(__hailState.localPrestige)===__apologyStanding')
        stable(apology_positions)
        page.screenshot(path=str(OUT/'05-apology-fleet-ceasefire.png'))
        page.keyboard.press('Escape');page.wait_for_timeout(500)
        assert page.evaluate('__hailShip.retaliationTargetId??null') is None
        assert page.evaluate('__apologyAlly.retaliationTargetId??null') is None
        page.evaluate('()=>{if(!nativeSaveStorage.write(__hailState).ok)throw Error("Ceasefire save failed");}')
        page.reload()
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('()=>{const restore=nativeCombatShots.restore;nativeCombatShots.restore=function(s){window.__hailState=s;return restore(s);};}')
        page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>window.__hailState?.shipCommunications?.ceasefires?.length>0')
        assert page.evaluate("""()=>{const h=__hailState.civilianTraffic.ships.find(h=>h.name==='SS Meridian');return h&&!nativeShipComms.fighting(__hailState,h)&&h.retaliationTargetId!=='player';}""")
        assert not errors,errors
        print(json.dumps({'ok':True,'freeOffer':True,'repeatDemands':True,'savedOffer':True,'rollback':True,'realArmedResponse':True,'apologyRejected':True,'fleetCeasefire':True,'ceasefireContinue':True,'errors':errors,'screenshots':str(OUT)}))
        browser.close()
finally:
    server.shutdown()
