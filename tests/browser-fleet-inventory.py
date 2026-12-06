"""Paged Fleet and the selected vessel's real inventory, fitting and paid upgrades."""
from mars_shop_support import *
from fleet_inventory_support import commission_fleet

with shop('fleet-inventory') as (page,report,out):
 commission_fleet(page)
 page.locator('#ship-inventory [data-right-page="fleet"]').click()
 page.wait_for_timeout(400)
 def fits():
  return page.locator('#ship-inventory').evaluate('''root=>[root,...root.querySelectorAll('*')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&['auto','scroll'].includes(getComputedStyle(n).overflowY)&&n.scrollHeight>n.clientHeight+2).map(n=>({class:n.className,h:n.clientHeight,scroll:n.scrollHeight}))''')
 assert not fits(),fits()
 assert page.locator('#ship-inventory [data-fleet-select]').count()<12
 page.locator('#ship-inventory [data-fleet-roster-page="1"]').click();assert page.locator('#ship-inventory [data-fleet-roster-page="-1"]').is_enabled()
 page.locator('#ship-inventory [data-fleet-roster-page="-1"]').click()
 page.screenshot(path=str(out/'01-fleet-pages.png'))
 page.locator('#ship-inventory [data-fleet-inventory]').first.click();page.wait_for_function('()=>document.querySelector("#ship-inventory").dataset.fleetInventory===String(__fleetSubject)')
 assert page.locator('#ship-inventory h2').first.inner_text()=='USS Fleet 1'
 assert page.locator('#ship-inventory .fleet-holder-capacity').inner_text().startswith('7 / 50 t')
 assert page.locator('#ship-inventory .fleet-vessel-stats').inner_text().find('SPEED')>=0
 assert not fits(),fits()
 page.screenshot(path=str(out/'02-selected-inventory.png'))
 # A fitted weapon moves into this holder's grid and returns to this holder's bay.
 slot=page.locator('#ship-inventory [data-equipment-place="slot"][data-equipment-kind="weapon"][data-equipment-index="0"]');slot.click()
 assert 'Phaser' in page.locator('#ship-inventory .inventory-detail-heading strong').inner_text()
 page.locator('#ship-inventory [data-fleet-equip]').click()
 assert page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).shipEquipment.locker.includes(__fleetWeapon)')
 page.evaluate('''()=>{const h=nativeFleetOutfitting.find(__gearState,__fleetSubject),l=nativeShipEquipment.inventoryLayout(__gearState,h);window.__fleetCell=l.cells.indexOf('equipment:'+__fleetWeapon);}''')
 # Paging reaches the newly stored weapon using the same inventory grid.
 for _ in range(25):
  tile=page.locator(f'#ship-inventory [data-item-key="equipment:'+page.evaluate('__fleetWeapon')+'"]')
  if tile.count():break
  page.locator('#ship-inventory [data-fleet-cargo-page="1"]').click()
 tile.click();page.locator('#ship-inventory [data-fleet-fit]').select_option('0');page.locator('#ship-inventory [data-fleet-equip]').click()
 assert page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).shipEquipment.slots.weapon[0]===__fleetWeapon')
 assert page.evaluate('JSON.stringify(__gearState.shipEquipment)===__fleetPlayer')
 page.locator('#ship-inventory [data-fleet-tab="upgrades"]').click()
 assert page.locator('#ship-inventory .fleet-service-status').inner_text().startswith('Costs use your command resources')
 before=page.evaluate('nativeShipDefinitions.forEntity(__gearState,nativeFleetOutfitting.find(__gearState,__fleetSubject)).hull')
 page.locator('#ship-inventory [data-upgrade-card="hull"] .mars-shop-buy').click()
 assert page.evaluate('nativeShipDefinitions.forEntity(__gearState,nativeFleetOutfitting.find(__gearState,__fleetSubject)).hull')>before
 assert page.locator('.mars-install-fx[data-fleet-upgrade]').count()==1
 page.wait_for_timeout(500);page.screenshot(path=str(out/'04-install-animation.png'))
 page.evaluate('nativeMarsUpgradeEffects.stop(document.querySelector("#ship-inventory"))')
 for kind in ['shield','engine','equipment:'+page.evaluate('__fleetWeapon')]:
  for _ in range(25):
   target=page.locator(f'#ship-inventory [data-upgrade-card="{kind}"] .mars-shop-buy')
   if target.count():break
   page.locator('#ship-inventory [data-fleet-upgrade-page="1"]').click()
  assert target.count(),kind
  target.click();assert page.locator('.mars-install-fx[data-fleet-upgrade]').count()==1
  page.evaluate('nativeMarsUpgradeEffects.stop(document.querySelector("#ship-inventory"))')
 assert page.evaluate('nativeShipEquipment.weaponGrade(nativeFleetOutfitting.find(__gearState,__fleetSubject).shipEquipment.instances[__fleetWeapon])')==1
 assert page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).shipEquipment.instances[__fleetWeapon].readyAt')==111
 assert page.evaluate('JSON.stringify(__gearState.shipEquipment)===__fleetPlayer')
 page.screenshot(path=str(out/'03-weapon-upgrade.png'))
 # Failed verified writes leave both the hull and commander resources unchanged.
 before=page.evaluate('JSON.stringify({ship:nativeFleetOutfitting.find(__gearState,__fleetSubject),money:__gearState.latinum,minerals:__gearState.minerals})')
 page.evaluate('()=>{window.__fleetSave=nativeSaveStorage.write;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Fleet save rejected"})};}')
 target=page.locator('#ship-inventory [data-upgrade-card^="equipment:"] .mars-shop-buy').first;target.click()
 assert 'Fleet save rejected' in page.locator('#ship-inventory .fleet-vessel-note').inner_text()
 assert page.evaluate('JSON.stringify({ship:nativeFleetOutfitting.find(__gearState,__fleetSubject),money:__gearState.latinum,minerals:__gearState.minerals})')==before
 page.evaluate('()=>window.nativeSaveStorage={...nativeSaveStorage,write:__fleetSave}')
 # Every view fits the phone and small-window geometry with page controls.
 cases=[]
 for w,h in [(1440,1000),(800,600),(390,844),(360,640)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(350)
  assert not fits(),(w,h,fits())
  page.screenshot(path=str(out/f'upgrades-{w}x{h}.png'))
  page.locator('#ship-inventory [data-fleet-back]').click();page.wait_for_timeout(250);assert not fits(),(w,h,'roster',fits())
  page.screenshot(path=str(out/f'fleet-{w}x{h}.png'))
  page.locator('#ship-inventory [data-fleet-select]').first.click()
  stage=page.locator('#ship-inventory [data-fleet-stage="orders"]')
  if stage.is_visible():stage.click()
  assert page.locator('#ship-inventory .fleet-order-panel').evaluate('''n=>{const b=n.getBoundingClientRect();return [...n.querySelectorAll('button,select,.fleet-command-note')].filter(t=>t.getClientRects().length).every(t=>{const r=t.getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1;});}'''),(w,h,'fleet order controls clipped')
  confirm=page.locator('#ship-inventory [data-fleet-order-step="confirm"]')
  if confirm.is_visible():
   confirm.click()
   assert page.locator('#ship-inventory .fleet-order-panel').evaluate('''n=>{const b=n.getBoundingClientRect();return [...n.querySelectorAll('button,select,.fleet-command-note')].filter(t=>t.getClientRects().length).every(t=>{const r=t.getBoundingClientRect();return r.top>=b.top-1&&r.bottom<=b.bottom+1;});}'''),(w,h,'fleet confirmation clipped')
   page.screenshot(path=str(out/f'orders-{w}x{h}.png'))
  stage=page.locator('#ship-inventory [data-fleet-stage="ships"]')
  if stage.is_visible():stage.click()
  page.locator('#ship-inventory [data-fleet-inventory]').first.click();page.wait_for_timeout(250)
  page.locator('#ship-inventory [data-fleet-mobile="cargo"]').evaluate('(b)=>b.click()');page.wait_for_timeout(150)
  assert not fits(),(w,h,'cargo',fits())
  page.locator('#ship-inventory [data-fleet-tab="upgrades"]').click();page.wait_for_timeout(150);assert not fits(),(w,h,'upgrades',fits())
  assert page.locator('#ship-inventory .mars-tier-bars').first.evaluate('n=>n.getBoundingClientRect().height>=3&&n.getBoundingClientRect().width>=30')
  assert page.locator('#ship-inventory .mars-shop-card').first.evaluate('''n=>{const b=n.getBoundingClientRect();return [...n.querySelectorAll('h2,td,th,.mars-shop-buy')].every(t=>{const r=t.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1;});}'''),(w,h,'upgrade information clipped')
  cases.append({'width':w,'height':h})
 # Real Continue restores the same fleet identities, grades and fitting.
 subject=page.evaluate('__fleetSubject');weapon=page.evaluate('__fleetWeapon');page.set_viewport_size({'width':1440,'height':1000})
 page.evaluate('()=>{nativeShipInventory.close();if(!nativeSaveStorage.write(__gearState).ok)throw Error("Save failed");}')
 page.reload();page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
 page.evaluate('''()=>{const shots=nativeCombatShots;window.nativeCombatShots=Object.create(shots,{restore:{value:function(state,...args){window.__gearState=state;return shots.restore(state,...args);}}});resumeNativeGame('normal');}''')
 page.wait_for_function('()=>__gearState?.captain==="Equipment Test"')
 assert page.evaluate('''([id,key])=>{const h=nativeFleetOutfitting.find(__gearState,id);return h.shipEquipment.slots.weapon[0]===key&&nativeShipEquipment.weaponGrade(h.shipEquipment.instances[key])===1&&h.shipRefit.levels.engine===1&&h.shipRefit.levels.shield===1;}''',[subject,weapon])
 # An isolated real-time flight fixture exercises the same Follow command and host loop.
 page.evaluate('''id=>{
  nativeShipyardServices.close();const s=JSON.parse(JSON.stringify(__gearState)),h=s.civilianTraffic.ships.find(h=>h.id===id);
  s.civilianTraffic.ships=[h];s.civilianTraffic.disputes=[];s.civilianTraffic.retaliations=[];s.solEconomy.freighters=[];s.shipRepairs.calls=[];s.shipRepairs.missions=[];
  const earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);Object.assign(s,{x:4000-earth.x,y:-3000-earth.y,system:1,localBody:3,localBodySystem:1,landed:false,phase:'flight',vx:0,vy:0,speed:0});
  for(const key of ['shipyardDock','localCruise','arrivalApproach','pendingTransit'])delete s[key];
  Object.assign(h,{x:3000,y:-3000,heading:0,system:1,phase:'holding',cargo:null,oreHold:0,vx:0,vy:0,speed:0});
  for(const key of ['task','localLeg','journey','navigationRequest','dockingMove','combatInterruption','factionResponse'])delete h[key];
  if(!nativeSaveStorage.write(s).ok)throw Error('Follow fixture save failed');resumeNativeGame('normal');nativeShipInventory.open({page:'fleet'});
 }''',subject)
 page.locator(f'#ship-inventory [data-fleet-select="{subject}"]').click();page.locator('#ship-inventory [data-fleet-stage="orders"]').click();page.locator('#ship-inventory [data-fleet-mission="follow"]').click();page.locator('#ship-inventory [data-fleet-assign]').click()
 start=page.evaluate('''id=>{const s=__gearState,h=nativeFleetOutfitting.find(s,id);return {ship:{x:h.x,y:h.y},player:nativeManualFlight.position(s)};}''',subject)
 page.locator('#ship-inventory .inventory-close').click();page.locator('#space').focus()
 page.keyboard.down('ArrowUp');page.wait_for_timeout(4000);page.keyboard.up('ArrowUp');page.wait_for_timeout(2000)
 flight=page.evaluate('''([id,before])=>{const s=__gearState,h=nativeFleetOutfitting.find(s,id),p=nativeManualFlight.position(s);return {shipMoved:Math.hypot(h.x-before.ship.x,h.y-before.ship.y),flagshipMoved:Math.hypot(p.x-before.player.x,p.y-before.player.y),order:h.fleetOrder.mode,phase:h.task?.phase};}''',[subject,start])
 assert flight['shipMoved']>20 and flight['flagshipMoved']>20 and flight['order']=='follow',flight
 page.screenshot(path=str(out/'05-real-follow.png'))
 report.update(cases=cases,realHolderInventory=True,ownedFitting=True,commanderCharged=True,perCopyGrades=True,saveRollback=True,noScrolling=True,continueKeepsEquipment=True,actualFollow=flight)
