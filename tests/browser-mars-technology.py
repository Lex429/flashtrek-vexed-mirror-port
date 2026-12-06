"""Connected real upgrades, future inspection, per-copy weapons, saves and responsive UI."""
from mars_shop_support import *

def choose(page,kind,tier):
 back=page.locator('[data-tech-back]')
 if back.is_visible():back.click()
 node=page.locator(f'[data-tech-node="{kind}"][data-tech-tier="{tier}"]')
 node.scroll_into_view_if_needed();node.click()
 return page.locator('.mars-tech-detail')
def stop(page):page.evaluate('()=>nativeMarsUpgradeEffects.stop(document.querySelector("#shipyard-services"))')
def charges(before,after,q):
 assert after['latinum']==before['latinum']-q['price']
 for key,n in q['materials'].items():assert (after['dilithium'] if key=='dilithium' else after['minerals'][key])==(before['dilithium'] if key=='dilithium' else before['minerals'][key])-n

with shop('mars-technology',technology=True) as (page,report,out):
 assert page.locator('[data-tech-mode="tree"]').get_attribute('aria-pressed')=='true'
 assert page.locator('.mars-tech-branch').count()==10
 assert page.locator('.inventory-rig').count()==0
 assert page.locator('.mars-tech-summary').bounding_box()['height']<=80
 assert page.locator('.mars-tech-node').first.bounding_box()['height']<=44
 assert page.locator('.mars-tech-detail').bounding_box()['width']<=300
 assert page.locator('.mars-tech-node-value').count()==0
 compact=page.locator('.mars-tech-map').evaluate("""map=>{const b=map.getBoundingClientRect();return {visible:[...map.querySelectorAll('.mars-tech-branch')].filter(n=>{const r=n.getBoundingClientRect();return r.top>=b.top&&r.bottom<=b.bottom;}).length};}""")
 assert compact['visible']==10,compact
 page.evaluate('()=>nativeShipEquipment.inventoryLayout(__gearState)')
 before=snapshot(page);page.locator('[data-tech-equipment]').click()
 assert page.locator('.inventory-rig').is_visible() and snapshot(page)==before
 page.locator('[data-yard-tab="upgrades"]').click()
 assert page.locator('.mars-tech-summary').is_visible()
 page.screenshot(path=str(out/'00-compact-overview.png'))
 assert page.locator('[data-tech-node="hull"][data-tech-tier="1"]').get_attribute('data-state')=='available'
 original=snapshot(page)
 panel=choose(page,'hull',3)
 assert snapshot(page)==original and panel.locator('[data-tech-status]').get_attribute('data-tech-status')=='locked'
 assert page.locator('[data-ship-stat="hull"] i').count()==0
 assert 'Tier 2' in panel.locator('.mars-tech-prerequisite').inner_text()
 assert panel.locator('button').last.is_disabled()
 assert page.locator('.mars-install-fx').count()==0
 page.screenshot(path=str(out/'01-locked-tier.png'))
 # The reported billion-stock / seven-Gallicite shortage is a single fixed card.
 page.evaluate('()=>{Object.assign(__gearState,{latinum:1000000000,dilithium:1000000000,minerals:{...__gearState.minerals,gallicite:9}});nativeShipyardServices.render();}')
 panel=choose(page,'engine',1)
 assert panel.locator('[data-tech-message="shortage"]').inner_text()=='Need 7 more Gallicite.'
 assert panel.locator('h2').count()==1 and panel.locator('.mars-tech-costs tbody tr').count()==3
 assert panel.locator('.mars-shop-buy').is_disabled()
 assert 'Collect more' not in panel.inner_text() and 'Missing resources' not in panel.inner_text()
 assert panel.locator('[data-upgrade-cost="gallicite"]').get_attribute('data-held')=='9'
 assert panel.locator('[data-upgrade-cost="latinum"] td').last.get_attribute('title')=='1,000,000,000'
 button_before=panel.locator('.mars-shop-buy').bounding_box()
 panel.hover();page.mouse.wheel(0,1500);page.wait_for_timeout(100)
 assert panel.locator('.mars-shop-buy').bounding_box()==button_before
 assert panel.evaluate('e=>e.scrollTop===0&&e.scrollHeight<=e.clientHeight+1')
 page.locator('[data-tech-info]').first.click()
 assert page.locator('.mars-tech-information').is_visible() and 'Tune flight speed' in panel.inner_text()
 assert panel.evaluate('e=>e.scrollHeight<=e.clientHeight+1')
 panel.locator('.mars-tech-information [data-tech-info]').click()
 assert page.locator('.mars-tech-information').count()==0
 page.screenshot(path=str(out/'03-fixed-shortage-card.png'))
 # Every family buys through the existing verified transaction; no technology currency.
 page.evaluate('()=>{__gearState.latinum=0;nativeShipyardServices.render();}')
 panel=choose(page,'hull',1)
 assert panel.locator('.mars-shop-buy').is_disabled()
 assert 'Need' in panel.locator('.mars-tech-prerequisite').inner_text()
 rich(page);receipts=[]
 for kind in KINDS:
  q=quote(page,kind);panel=choose(page,kind,q['level']+1);before=snapshot(page)
  panel.locator('.mars-shop-buy').click();after=snapshot(page)
  charges(before,after,q);assert quote(page,kind)['level']==q['level']+1
  assert page.locator(f'[data-tech-node="{kind}"][data-tech-tier="{q["level"]+1}"]').get_attribute('data-state')=='installed'
  assert page.locator('.mars-install-fx').count()==1
  receipts.append(kind);stop(page)
 # Future tiers remain inspectable; purchases advance only the next tier.
 panel=choose(page,'hull',3);before=snapshot(page)
 assert 'Requires Tier 2' in panel.inner_text() and panel.locator('button').last.is_disabled()
 assert snapshot(page)==before
 panel=choose(page,'hull',2);q=quote(page,'hull');panel.locator('.mars-shop-buy').click();stop(page)
 assert quote(page,'hull')['level']==2
 assert page.locator('[data-tech-node="hull"][data-tech-tier="3"]').get_attribute('data-state')=='available'
 # A rejected save rolls back resources, equipment and node states.
 choose(page,'engine',2);before=snapshot(page)
 page.evaluate("()=>{window.__techWrite=nativeSaveStorage.write;window.nativeSaveStorage={...nativeSaveStorage,write:()=>({ok:false,error:'Technology save rejected'})};}")
 page.locator('.mars-tech-detail .mars-shop-buy').click()
 assert snapshot(page)==before and page.locator('.mars-install-fx').count()==0
 assert page.locator('[data-tech-node="engine"][data-tech-tier="2"]').get_attribute('data-state')=='available'
 assert 'Technology save rejected' in page.locator('.yard-note').inner_text()
 page.evaluate('()=>window.nativeSaveStorage={...nativeSaveStorage,write:__techWrite}')
 # Optional bay placement shares the same Inventory mounts.
 panel=choose(page,'dot',2);before=snapshot(page);panel.locator('.mars-shop-position').click()
 assert page.locator('.outfit-ghost').count()==1
 page.locator('[data-place-bay="5"][data-bay-zone="drones"]').click()
 page.locator('.mars-tech-detail .mars-shop-buy').click();stop(page)
 assert page.evaluate('()=>nativeShipEquipment.bayLayout(__gearState).bays.find(b=>b.category==="repairDrone"&&b.index===2).cell')==5
 # Owned copies keep their own stages and current recharge deadlines.
 page.locator('[data-yard-tab="weapons"]').click()
 for _ in range(2):page.locator('[data-yard-action="buy"][data-model="1002"]').click()
 copies=page.evaluate('()=>nativeShipEquipment.ownedWeapons(__gearState).filter(e=>e.instance.modelId===1002).map(e=>e.instance.id)')
 first,second=copies
 page.evaluate('ids=>{__gearState.shipEquipment.instances[ids[0]].readyAt=111;__gearState.shipEquipment.instances[ids[1]].readyAt=77;}',copies)
 page.locator('[data-yard-tab="upgrades"]').click();page.locator('[data-tech-filter="weapons"]').click()
 panel=choose(page,'equipment:'+first,3);assert panel.locator('button').last.is_disabled()
 for tier in [2,3]:
  panel=choose(page,'equipment:'+first,tier);panel.locator('.mars-shop-buy').click();stop(page)
 assert page.evaluate('ids=>ids.map(id=>nativeShipEquipment.weaponGrade(__gearState.shipEquipment.instances[id]))',copies)==[2,0]
 assert page.evaluate('ids=>ids.map(id=>__gearState.shipEquipment.instances[id].readyAt)',copies)==[111,77]
 # Branch filters, keyboard progression and the familiar list all read the same ship.
 page.locator('[data-tech-filter="engines"]').click()
 assert page.locator('.mars-tech-branch').count()==3
 choose(page,'thrusters',1)
 page.keyboard.press('ArrowRight')
 assert page.locator('[data-tech-node="thrusters"][data-tech-tier="2"]').get_attribute('aria-pressed')=='true'
 before=snapshot(page);page.locator('[data-tech-mode="list"]').click()
 assert page.locator('.mars-upgrade-choice').count()==9 and snapshot(page)==before
 page.locator('[data-tech-mode="tree"]').click();page.locator('[data-tech-filter="all"]').click()
 page.screenshot(path=str(out/'02-installed-tree.png'))
 # Inspect the full quote and purchase control at desktop, Classic and phone sizes.
 layouts=[]
 for width,height,classic in [(1440,1000,False),(1280,800,False),(1024,768,False),(1440,1000,True),(640,900,False),(390,844,False),(360,640,False),(320,568,False)]:
  page.evaluate('c=>nativeView.choose(c?"classic":"widescreen")',classic)
  page.set_viewport_size({'width':width,'height':height});page.wait_for_timeout(160)
  back=page.locator('[data-tech-back]')
  if back.is_visible():back.click()
  assert page.locator('.mars-tech-summary').bounding_box()['height']<=110
  summary=page.locator('.mars-tech-summary').evaluate('''summary=>{const b=summary.getBoundingClientRect(),stats=[...summary.querySelectorAll('[data-ship-stat]')],failures=[];for(const stat of stats){const r=stat.getBoundingClientRect();if(!stat.getClientRects().length||r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)failures.push(stat.dataset.shipStat);}return {count:stats.length,failures,bottom:b.bottom,catalogTop:document.querySelector('.yard-catalog').getBoundingClientRect().top};}''')
  assert summary['count']==4 and not summary['failures'],(width,height,classic,summary)
  assert summary['bottom']<=summary['catalogTop']+1,(width,height,classic,summary)
  assert page.locator('.inventory-rig').count()==0
  row=page.locator('.mars-tech-branch').first
  nodes=row.locator('.mars-tech-node').all()
  positions=[n.bounding_box() for n in nodes]
  assert max(b['y'] for b in positions)-min(b['y'] for b in positions)<1,positions
  assert all(b['height']<=44 for b in positions),positions
  for kind in KINDS:
   q=quote(page,kind);candidate=choose(page,kind,min(q['max'],q['level']+1))
   assert candidate.evaluate('e=>e.scrollHeight<=e.clientHeight+1'),(width,height,classic,kind)
   assert candidate.locator('.mars-tech-card').evaluate('e=>e.scrollHeight<=e.clientHeight+1'),(width,height,classic,kind)
   card_box=candidate.bounding_box();button_box=candidate.locator('.mars-shop-buy').bounding_box()
   assert button_box['y']>=card_box['y'] and button_box['y']+button_box['height']<=card_box['y']+card_box['height']+1,(width,height,kind,card_box,button_box)
  panel=choose(page,'hull',3)
  assert panel.evaluate('e=>e.scrollHeight<=e.clientHeight+1')
  assert panel.locator('.mars-tech-card').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
  failures=panel.evaluate('''panel=>{const failures=[];for(const e of panel.querySelectorAll('button,h2,h3,th,td,.mars-shop-actions')){if(!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')continue;const a=e.getBoundingClientRect(),b=panel.getBoundingClientRect();if(a.left<b.left-1||a.right>b.right+1||e.scrollWidth>e.clientWidth+1)failures.push(e.textContent);}return failures;}''')
  assert not failures,(width,height,classic,failures)
  box=panel.locator('.mars-shop-buy').bounding_box();assert box and box['y']>=0 and box['y']+box['height']<=height,(width,height,box)
  assert page.locator('.yard-catalog').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  page.screenshot(path=str(out/f'tree-{width}x{height}-{classic}.png'))
  assert page.locator('.yard-catalog').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
  if page.locator('[data-tech-back]').is_visible():
   assert page.locator('.mars-tech-map').is_hidden()
   page.locator('[data-tech-back]').click()
   assert page.locator('.mars-tech-map').is_visible() and panel.is_hidden()
  layouts.append([width,height,classic])
 # A four-resource bay card fits even on the smallest phone, including total shortage.
 page.evaluate('()=>{window.__techResources={latinum:__gearState.latinum,dilithium:__gearState.dilithium,minerals:{...__gearState.minerals}};Object.assign(__gearState,{latinum:0,dilithium:0,minerals:{}});nativeShipyardServices.render();}')
 panel=choose(page,'weapon',2)
 assert panel.locator('.mars-tech-costs tbody tr').count()==4 and panel.locator('.mars-shop-buy').is_disabled()
 assert panel.locator('.mars-tech-card').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
 page.evaluate('()=>{Object.assign(__gearState,__techResources);nativeShipyardServices.render();}')
 # On phones, mount selection gets the full fitting area before returning to the card.
 panel=choose(page,'weapon',2);before=snapshot(page);panel.locator('.mars-shop-position').click()
 assert page.locator('.inventory-rig').is_visible() and page.locator('.yard-catalog').is_hidden()
 page.locator('#shipyard-services footer [data-yard-action="cancel-preview"]').click()
 assert snapshot(page)==before
 panel=choose(page,'weapon',2);panel.locator('.mars-shop-position').click()
 mount=page.locator('[data-place-bay]').first;mount.scroll_into_view_if_needed();mount.click()
 assert page.locator('.yard-catalog').is_visible() and page.locator('.yard-vessel').is_hidden()
 panel=page.locator('.mars-tech-detail')
 assert panel.locator('.mars-tech-card').evaluate('e=>e.scrollHeight<=e.clientHeight+1')
 panel.locator('.mars-shop-position').click();assert snapshot(page)==before
 # Back restores the board's position and focused selected node.
 back=page.locator('[data-tech-back]')
 if back.is_visible():back.click()
 node=page.locator('[data-tech-node="dot"][data-tech-tier="2"]');node.scroll_into_view_if_needed()
 scroll_before=page.locator('.mars-tech-map').evaluate('e=>e.scrollTop')
 node.click();page.locator('[data-tech-back]').click()
 assert abs(page.locator('.mars-tech-map').evaluate('e=>e.scrollTop')-scroll_before)<1
 # A save/reload reconstructs installed and locked nodes from the existing hardware.
 page.evaluate('()=>{nativeView.choose("widescreen");if(!nativeSaveStorage.write(__gearState).ok)throw Error("Save failed");resumeNativeGame("normal");}')
 page.wait_for_function('()=>nativeShipyardServices.active&&nativeShipyardServices.docked')
 page.locator('[data-tech-filter="all"]').click()
 assert page.locator('[data-tech-node="hull"][data-tech-tier="2"]').get_attribute('data-state')=='installed'
 assert page.locator('[data-tech-node="hull"][data-tech-tier="3"]').get_attribute('data-state')=='available'
 page.emulate_media(reduced_motion='reduce');choose(page,'hull',3)
 assert page.locator('.mars-tech-node').first.evaluate('e=>getComputedStyle(e).transitionDuration')=='0s'
 report.update(realPurchases=receipts,lockedInspection=True,exactCharges=True,independentWeapons=True,saveRollback=True,bayPlacement=True,reload=True,compactOverview=compact,compactTiles=True,equipmentAccess=True,fixedCard=True,singleShortage=True,phoneBackNavigation=True,allFamiliesFit=True,smallPhonePlacement=True,boardPositionRetained=True,layouts=layouts)
