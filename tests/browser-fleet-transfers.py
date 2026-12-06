"""Real transport transactions, saved ownership and a 212-vessel paged roster."""
from mars_shop_support import *
from fleet_inventory_support import commission_fleet

with shop('fleet-transfers') as (page,report,out):
 commission_fleet(page)
 page.evaluate('''()=>{
  const s=__gearState;Object.assign(s,{minerals:{tritanium:12,trellium:3},solFreightHold:{5:3},localContracts:[],deuranium:5});
  const item=nativeShipEquipment.grant(s,1002).instance;nativeShipEquipment.advanceWeaponGrade(s,item.id);item.readyAt=777;item.condition=63;
  window.__transportWeapon=item.id;window.__transportOriginal=JSON.stringify(item);
 }''')
 page.locator('#ship-inventory [data-right-page="fleet"]').click()
 page.locator('#ship-inventory [data-fleet-inventory]').first.click()
 page.locator('#ship-inventory [data-equipment-place="slot"][data-equipment-kind="weapon"]').first.click()
 page.locator('[data-fleet-send-item]').click()
 assert page.locator('[data-transfer-confirm]').is_disabled()
 assert 'Unequip' in page.locator('.fleet-transport-feedback').inner_text()
 page.locator('[data-transfer-close]').click()
 page.locator('#ship-inventory [data-fleet-open-transfer]').click()
 def select(key,source=0):
  tab=page.locator(f'[data-transfer-tab="{source}"]')
  if tab.is_visible():tab.click()
  page.locator('[data-transfer-search]').fill('')
  panel=page.locator(f'[data-transfer-side="{source}"]')
  previous=panel.locator('[data-transfer-page="-1"]')
  while previous.is_enabled():previous.click()
  for _ in range(40):
   item=panel.locator(f'[data-transfer-item="{key}"]')
   if item.count():item.click();return
   following=panel.locator('[data-transfer-page="1"]');assert following.is_enabled(),key;following.click()
  raise AssertionError(key)
 def move(key,n=1,source=0):
  select(key,source)
  if not key.startswith('equipment:'):page.locator('[data-transfer-quantity]').fill(str(n))
  assert page.locator('[data-transfer-confirm]').is_enabled(),page.locator('.fleet-transport-feedback').inner_text()
  page.locator('[data-transfer-confirm]').click()
  assert not page.locator('.fleet-transport-feedback').evaluate('n=>n.classList.contains("is-error")')
 def fits():
  return page.locator('#ship-inventory').evaluate('''root=>{
   const problems=[];for(const n of root.querySelectorAll('.fleet-logistics button,.fleet-logistics input,.fleet-logistics select,.fleet-logistics .fleet-transport-feedback,.fleet-roster-panel button,.fleet-roster-panel select,.fleet-roster-panel input')){
    if(!n.getClientRects().length||getComputedStyle(n).visibility==='hidden')continue;
    const r=n.getBoundingClientRect();if(r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1)problems.push({text:n.textContent,why:'viewport'});
    const p=n.closest('.fleet-transport-items,.fleet-roster-list,.fleet-logistics,.fleet-roster-panel');if(p){const b=p.getBoundingClientRect();if(r.left<b.left-1||r.top<b.top-1||r.right>b.right+1||r.bottom>b.bottom+1)problems.push({text:n.textContent,why:'container'});}
   }
   for(const n of [root,...root.querySelectorAll('*')])if(n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&/auto|scroll/.test(getComputedStyle(n).overflowY)&&n.scrollHeight>n.clientHeight+2)problems.push({class:n.className,why:'scroll'});
   return problems;
  }''')
 key='equipment:'+page.evaluate('__transportWeapon')
 move(key)
 assert page.evaluate('''()=>{const h=nativeFleetOutfitting.find(__gearState,__fleetSubject);return JSON.stringify(h.shipEquipment.instances[__transportWeapon])===__transportOriginal&&!__gearState.shipEquipment.instances[__transportWeapon];}''')
 move('mineral:tritanium',4);move('mineral:trellium',2);move('supply:deuranium',3);move('freight:5',2)
 assert page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).repairDeuranium')==7
 move('mineral:tritanium',2,1);move('freight:hold',1.25,1)
 assert page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).cargo.tons')==1.75
 assert page.evaluate('__gearState.solFreightHold[5]')==2.25
 # The receiver lights up only after a successful durable transaction.
 assert page.locator('[data-transfer-capacity="0"].just-received').count()==1
 page.wait_for_timeout(100);page.screenshot(path=str(out/'01-transferred-materials.png'))
 # Fitted equipment stays protected and the reason sits next to the disabled action.
 page.locator('[data-transfer-filter]').select_option('equipment')
 fitted=page.evaluate('"equipment:"+__gearState.shipEquipment.slots.weapon[0]');select(fitted)
 assert page.locator('[data-transfer-confirm]').is_disabled()
 assert 'Unequip' in page.locator('.fleet-transport-feedback').inner_text()
 page.locator('[data-transfer-filter]').select_option('stored')
 # Storage failure rolls back both owners, all quantities, and item presentation.
 select('mineral:tritanium');page.locator('[data-transfer-quantity]').fill('1')
 before=page.evaluate('JSON.stringify({h:nativeFleetOutfitting.find(__gearState,__fleetSubject),minerals:__gearState.minerals,gear:__gearState.shipEquipment,layout:__gearState.inventoryLayout})')
 page.evaluate('()=>{window.__transportSave=nativeSaveStorage;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:"Transfer storage rejected"})};}')
 page.locator('[data-transfer-confirm]').click()
 assert 'Transfer storage rejected' in page.locator('.fleet-transport-feedback').inner_text()
 assert page.evaluate('JSON.stringify({h:nativeFleetOutfitting.find(__gearState,__fleetSubject),minerals:__gearState.minerals,gear:__gearState.shipEquipment,layout:__gearState.inventoryLayout})')==before
 assert not page.locator('.just-received').count()
 page.evaluate('window.nativeSaveStorage=__transportSave')
 # Capacity-aware All fills the available space; stale/manual over-capacity input rejects.
 page.evaluate('__gearState.minerals.tritanium=100')
 page.locator('[data-transfer-close]').click();page.locator('[data-fleet-open-transfer]').click();select('mineral:tritanium')
 maximum=page.evaluate('nativeFleetTransfers.quote(__gearState,__fleetSubject,{key:"mineral:tritanium"}).maximum')
 page.locator('[data-transfer-quantity]').fill(str(maximum+1));assert page.locator('[data-transfer-confirm]').is_disabled()
 page.locator('[data-transfer-all]').click();assert float(page.locator('[data-transfer-quantity]').input_value())==maximum
 page.locator('[data-transfer-confirm]').click();assert page.evaluate('nativeShipEquipment.cargoUsed(__gearState,nativeFleetOutfitting.find(__gearState,__fleetSubject))')==50
 # Free real cargo for the return trip and preserve the upgraded equipment instance.
 page.evaluate('__gearState.minerals.tritanium=0')
 move('mineral:tritanium',maximum,1)
 page.evaluate('__gearState.minerals.tritanium=5')
 move(key,1,1)
 assert page.evaluate('JSON.stringify(__gearState.shipEquipment.instances[__transportWeapon])===__transportOriginal')
 # Range is enforced by the transaction owner and displayed in the same window.
 page.locator('[data-transfer-close]').click();page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).x+=5000');page.locator('[data-fleet-open-transfer]').click()
 select('mineral:tritanium');assert page.locator('[data-transfer-confirm]').is_disabled();assert 'range' in page.locator('.fleet-transport-feedback').inner_text()
 page.locator('[data-transfer-close]').click();page.evaluate('nativeFleetOutfitting.find(__gearState,__fleetSubject).x-=5000')
 cases=[]
 for w,h in [(1440,1000),(1050,740),(800,600),(390,844),(360,640)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(250)
  page.locator('[data-fleet-mobile="cargo"]').evaluate('(b)=>b.click()')
  page.locator('[data-fleet-open-transfer]').click();page.wait_for_timeout(250)
  assert not fits(),(w,h,fits())
  select('mineral:tritanium');page.locator('[data-transfer-quantity]').fill('0');assert page.locator('[data-transfer-confirm]').is_disabled()
  assert not fits(),(w,h,'selected',fits())
  page.screenshot(path=str(out/f'transport-{w}x{h}.png'))
  page.locator('[data-transfer-close]').click();cases.append([w,h])
 # Build a large rendering fixture from the real commissioned vessel, with distinct saved owners.
 page.evaluate('''()=>{
  const s=__gearState,template=nativeFleetOutfitting.find(s,__fleetSubject);
  for(let i=0;i<200;i++){const h=JSON.parse(JSON.stringify(template));h.id=900000+i;h.name='USS Reserve '+String(i+1).padStart(3,'0');h.vesselId='roster-fixture:'+i;h.cargo=null;h.oreHold=0;h.repairDeuranium=0;delete h.fleetStores;
   for(const key of ['shipEquipment','weaponLoadout','repairBay','weaponInventory','equipmentOwner','inventoryLayout'])delete h[key];h.weapons=[1];nativeShipEquipment.ensure(s,h);s.civilianTraffic.ships.push(h);}
  nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidateShips(s);
 }''')
 page.locator('[data-fleet-back]').click();page.wait_for_timeout(200)
 for w,h in [(1440,1000),(800,600),(390,844),(360,640)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(250)
  assert page.locator('[data-fleet-select]').count()<=20
  assert '212 ships' in page.locator('.fleet-roster-pages').inner_text()
  assert not fits(),(w,h,'roster',fits())
  page.locator('[data-fleet-page-jump]').fill('10');page.locator('[data-fleet-page-jump]').press('Enter');page.locator('[data-fleet-page-jump]').blur()
  assert 'Page 10 /' in page.locator('.fleet-roster-pages').inner_text()
  page.locator('[data-fleet-search]').fill('Reserve 199');assert page.locator('[data-fleet-select]').count()==1
  page.locator('[data-fleet-select-all]').click();assert page.locator('[data-fleet-select][aria-checked="true"]').count()==1
  page.locator('[data-fleet-clear]').click();page.locator('[data-fleet-search]').fill('')
  page.locator('[data-fleet-status]').select_option('damaged');assert not page.locator('[data-fleet-select]').count()
  page.locator('[data-fleet-status]').select_option('all');page.locator('[data-fleet-sort]').select_option('condition');assert not fits(),(w,h,'filters',fits())
  page.screenshot(path=str(out/f'roster-212-{w}x{h}.png'))
 # Actual Continue retains stacks and equipment without creating a second copy.
 weapon=page.evaluate('__transportWeapon');subject=page.evaluate('__fleetSubject')
 page.evaluate('()=>{nativeShipInventory.close();if(!nativeSaveStorage.write(__gearState).ok)throw Error("Transport save failed");}')
 page.reload();page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
 page.evaluate('''()=>{const shots=nativeCombatShots;window.nativeCombatShots=Object.create(shots,{restore:{value:function(s,...args){window.__gearState=s;return shots.restore(s,...args);}}});resumeNativeGame('normal');}''')
 page.wait_for_function('()=>__gearState?.captain==="Equipment Test"')
 assert page.evaluate('''([id,key])=>{const s=__gearState,h=nativeFleetOutfitting.find(s,id);return h.fleetStores.stacks['mineral:trellium']===2&&h.fleetStores.stacks['mineral:tritanium']===2&&h.repairDeuranium===7&&s.shipEquipment.instances[key].readyAt===777&&nativeShipEquipment.weaponGrade(s.shipEquipment.instances[key])===1&&!h.shipEquipment.instances[key];}''',[subject,weapon])
 report.update(cases=cases,transfers=True,capacityLimits=True,protectedEquipment=True,rangeChecked=True,saveRollback=True,continuedOwnership=True,largeFleet=212,noScrolling=True)
