/* The same loadout, item tiles and inspector, scoped to one real fleet holder. */
(()=>{
 'use strict';
 let current=null,selection=null,fit=0,page=0,bay=0,rows=3,columns=4,gridRows=3,tab='cargo',mobile='loadout',upgradePage=0,upgradeSize=1,note='',failed=false,touch=null,suppressed=0,transferring=false;
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:2});
 const kinds=['hull','shield','engine','cargo','drive','thrusters','weapon','dot','utility'];
 function stop(root){window.nativeOutfittingView.stopPreview(root);window.nativeMarsUpgradeEffects?.stop(root);window.nativeFleetTransferView?.reset();transferring=false;delete root.dataset.transferring;if(touch)clearTimeout(touch.timer);touch?.ghost?.remove();touch=null;current=null;root.onpointermove=root.onpointerup=root.onpointercancel=null;}
 function render(root,s,id,bridge){
  const api=window.nativeFleetOutfitting,frame=api.frame(s,id);if(!frame){stop(root);bridge.back();return;}
  if(current!==String(id)){current=String(id);selection=null;page=bay=upgradePage=0;tab='cargo';mobile='loadout';note='';failed=false;transferring=false;}
  const {holder,eq,ship,subject,layout}=frame,tiles=new Map(frame.rows.map(v=>[v.key,v])),owner=window.nativeShipEquipment;
  const rerender=()=>bridge.render(),choose=value=>{selection=value;fit=0;rerender();};
  const openTransfer=key=>{selection=null;transferring=true;window.nativeFleetTransferView.begin(id,key,key?1:0);window.nativeOutfittingView.stopPreview(root);window.nativeMarsUpgradeEffects.stop(root);rerender();};
  const transact=result=>{note=result.message||result.error||'';failed=!result.ok;if(result.ok)selection=null;rerender();window.nativeMenuSounds?.inventory(result.ok?'equip':'reject');};
  const transfer=(from,to)=>transact(api.move(s,id,{from,to},bridge.save));
  const bays=owner.bayLayout(subject).bays,bayView=window.nativeEquipmentPanel.bayPages(bays,rows,bay);bay=bayView.page;
  const slot=(kind,key,index)=>window.nativeOutfittingView.slot(subject,ship,eq,kind,key,index,{selected:selection?.type==='slot'&&selection.category===kind&&selection.index===index,compatible:selection?.category===kind});
  const size=columns*gridRows,pages=Math.max(1,Math.ceil(layout.cells.length/size));page=Math.max(0,Math.min(page,pages-1));
  const cells=Array.from({length:size},(_,i)=>{const index=page*size+i,key=layout.cells[index]||'',tile=tiles.get(key);return window.nativeOutfittingView.inventoryCell(tile,{index,key,selected:selection?.key===key&&!!key,attributes:tile?.instance?`data-equipment-kind="${tile.category}" data-equipment-place="locker" data-equipment-index="${eq.locker.indexOf(tile.instance.id)}"`:''});}).join('');
  const upgrades=[...kinds.map(kind=>({kind,html:window.nativeMarsUpgrades.card(subject,kind)})),...owner.ownedWeapons(s,holder).map(entry=>({kind:'equipment:'+entry.instance.id,html:window.nativeMarsUpgrades.weaponCard(subject,entry)}))];
  const upgradePages=Math.max(1,Math.ceil(upgrades.length/upgradeSize));upgradePage=Math.min(upgradePage,upgradePages-1);
  const access=window.nativeShipyardRefits.serviceStatus(s,holder),allowed=api.permitted(s,id);
  const detail=window.nativeEquipmentPanel.inspect(subject,ship,eq,{selection,fitIndex:fit,note,tiles,prefix:'fleet-item',readOnly:true});fit=detail.fitIndex;
  const selected=eq.instances[selection?.key?.slice(10)],slots=selected?eq.slots[selected.category]:[],stored=selection?.type==='cell',repair=selected&&owner.condition(selected)!==null?window.nativeShipRepairs.deviceRepairQuote(s,selected.id,{holder}):null;
  let actions=selection?`<div class="inventory-detail-actions">${selected?`${stored?`<label>Fit into<select data-fleet-fit aria-label="Equipment destination bay">${slots.map((key,index)=>`<option value="${index}" ${index===fit?'selected':''}>${safe(window.nativeOutfittingView.labels[selected.category])} ${index+1} — ${safe(owner.forInstance(eq.instances[key])?.name||'Empty')}</option>`).join('')}</select></label>`:''}<button type="button" data-fleet-equip ${allowed.ok&&(!stored||slots.length)?'':'disabled'}>${stored?'Equip / Replace':'Unequip'}</button>${repair?`<div class="inventory-device-cost">${window.nativeOutfittingView.material(repair.currency,repair.cost,{held:repair.held})}</div><button type="button" data-fleet-repair ${repair.ok&&allowed.ok?'':'disabled'}>Repair device</button>`:''}`:''}<button type="button" data-fleet-cancel>Back</button></div>`:'';
  if(selection?.key)actions=actions.replace('<button type="button" data-fleet-cancel>','<button type="button" data-fleet-send-item>Transfer to your ship</button><button type="button" data-fleet-cancel>');
  const inspector=detail.html.replace('</section>',actions+'</section>');
  root.dataset.fleetInventory=String(id);root.dataset.rightPage='vessel';root.dataset.view=mobile;root.dataset.details=selection&&(innerWidth<=760||innerHeight<=650)?'overlay':'inline';root.dataset.visual='true';root.dataset.serviceTab=tab==='upgrades'?'upgrades':'';root.dataset.screen='fleet-inventory';
  root.dataset.prometheus='false';root.dataset.prometheusTab='';root.dataset.dragging='false';
  root.dataset.transferring=String(transferring);
  root.style.setProperty('--inventory-columns',columns);root.style.setProperty('--inventory-rows',gridRows);root.style.setProperty('--fleet-upgrade-rows',upgradeSize);
  root.innerHTML=`<div class="inventory-panel fleet-vessel-panel"><header class="inventory-header"><div class="inventory-heading"><button type="button" class="fleet-back" data-fleet-back>← Back to Fleet</button><span class="inventory-kicker">VIEWING FLEET SHIP</span><h2>${safe(holder.name)}</h2><p class="inventory-ship-caption">${safe(ship.name)} · ${safe(window.nativeFleetMissions.systemName(holder.system))}</p></div><div class="inventory-resources"><div class="inventory-resource inventory-money"><img src="startup/resources/latinum.png" alt=""><span><small>YOUR UPGRADE FUNDS</small><strong>${fmt(s.latinum)}</strong></span></div></div><button type="button" class="inventory-close" aria-label="Close ship inventory">×<small>ESC</small></button></header>
   <nav class="inventory-view-tabs" aria-label="Fleet ship pages"><button type="button" data-fleet-mobile="loadout" aria-pressed="${mobile==='loadout'}">Ship & loadout</button><button type="button" data-fleet-mobile="cargo" aria-pressed="${mobile==='cargo'}">Cargo & upgrades</button></nav>
   <div class="inventory-body"><section class="inventory-loadout yard-build" aria-label="Fleet ship equipment"><div class="fleet-vessel-stats yard-build-stats">${[['hull','HULL',holder.hull,ship.hull],['shield','SHIELDS',holder.shields,ship.shields],['cargo','CARGO',frame.used,ship.cargo],['engine','SPEED',ship.movement.maxSpeed,null]].map(([key,label,value,max])=>`<span data-ship-stat="${key}"><small>${label}</small><strong>${fmt(value)}${max!==null?' / '+fmt(max):''}${key==='cargo'?' t':''}</strong></span>`).join('')}</div>${bayView.html}${window.nativeOutfittingView.rig(subject,ship,eq,{renderSlot:slot,bayWindow:{page:bay,rows},hullSystems:window.nativeEquipmentPanel.hullSystem(ship,selection?.type==='hull')})}</section>
   <section class="inventory-cargo yard-catalog" aria-label="Fleet ship cargo and upgrades"><nav class="inventory-right-tabs"><button type="button" data-fleet-tab="cargo" aria-pressed="${tab==='cargo'}">Cargo & equipment</button><button type="button" data-fleet-tab="upgrades" aria-pressed="${tab==='upgrades'}">Upgrade this ship</button></nav>
   ${tab==='cargo'?`<div class="fleet-holder-capacity"><strong>${fmt(frame.used)} / ${fmt(ship.cargo)} t aboard</strong><span>${frame.rows.length} stored items ? Ship funds ${fmt(holder.credits)} L ? Paid to you ${fmt(holder.fleetStats?.earnings)} L</span><button type="button" class="fleet-open-transfer" data-fleet-open-transfer>Transfer items &#8644;</button></div><div class="inventory-grid fleet-holder-grid">${cells}</div><nav class="inventory-page-nav"><span>Inventory ${page+1} / ${pages}</span><div><button type="button" data-fleet-cargo-page="-1" aria-label="Previous inventory page" ${page?'':'disabled'}>‹</button><button type="button" data-fleet-cargo-page="1" aria-label="Next inventory page" ${page<pages-1?'':'disabled'}>›</button></div></nav>`:`<p class="fleet-service-status ${access.ok?'':'is-unavailable'}">${safe(access.ok?'Costs use your command resources. Upgrades apply to '+holder.name+'.':access.error)}</p><div class="fleet-upgrade-list mars-shop-list">${upgrades.slice(upgradePage*upgradeSize,(upgradePage+1)*upgradeSize).map(v=>v.html).join('')}</div><nav class="inventory-page-nav"><span>Upgrades ${upgradePage+1} / ${upgradePages}</span><div><button type="button" data-fleet-upgrade-page="-1" aria-label="Previous upgrades" ${upgradePage?'':'disabled'}>‹</button><button type="button" data-fleet-upgrade-page="1" aria-label="Next upgrades" ${upgradePage<upgradePages-1?'':'disabled'}>›</button></div></nav>`}</section></div>
   <p class="fleet-vessel-note ${failed?'is-error':''}" role="status">${safe(note||(!allowed.ok?allowed.error:'Equipment and cargo belong to this ship.'))}</p>${tab==='cargo'?inspector:''}</div>`;
  root.querySelector('.inventory-close').onclick=bridge.close;
  root.querySelector('[data-fleet-back]').onclick=()=>{stop(root);current=null;bridge.back();};
  root.querySelectorAll('[data-fleet-mobile]').forEach(b=>b.onclick=()=>{mobile=b.dataset.fleetMobile;rerender();});
  root.querySelectorAll('[data-fleet-tab]').forEach(b=>b.onclick=()=>{window.nativeMarsUpgradeEffects.stop(root);tab=b.dataset.fleetTab;selection=null;rerender();});
  root.querySelectorAll('[data-bay-page]').forEach(b=>b.onclick=()=>{bay+=b.dataset.bayPage==='next'?1:-1;rerender();});
  root.querySelectorAll('[data-fleet-cargo-page]').forEach(b=>b.onclick=()=>{page+=Number(b.dataset.fleetCargoPage);selection=null;rerender();});
  root.querySelectorAll('[data-fleet-upgrade-page]').forEach(b=>b.onclick=()=>{window.nativeMarsUpgradeEffects.stop(root);upgradePage+=Number(b.dataset.fleetUpgradePage);rerender();});
  root.querySelector('[data-hull-system]')?.addEventListener('click',()=>choose(selection?.type==='hull'?null:{type:'hull'}));
  root.querySelector('[data-fleet-cancel]')?.addEventListener('click',()=>choose(null));
  root.querySelector('[data-fleet-fit]')?.addEventListener('change',e=>{fit=Number(e.target.value);rerender();});
  root.querySelector('[data-fleet-equip]')?.addEventListener('click',()=>{const to=stored?{type:'slot',category:selected.category,index:fit}:{type:'cell',index:layout.cells.length};transfer(selection,to);});
  root.querySelector('[data-fleet-repair]')?.addEventListener('click',()=>transact(api.repair(s,id,selected.id,bridge.save)));
  window.nativeEquipmentPanel.bindTargets(root,{getSelection:()=>selection,setSelection:v=>selection=v,choose,transfer,render:rerender,reject:message=>{note=message;failed=true;rerender();},suppressed:()=>performance.now()<suppressed,stopPropagation:true});
  root.querySelectorAll('[data-inventory-cell],[data-equipment-place="slot"]').forEach(node=>{
   const drag=node.ondragstart;node.ondragstart=e=>{e.stopPropagation();drag(e);};
   node.onpointerdown=e=>{
    e.stopPropagation();if(e.pointerType!=='touch'||!node.dataset.itemKey)return;
    const from=window.nativeEquipmentPanel.location(node);touch={id:e.pointerId,from,x:e.clientX,y:e.clientY,node};
    touch.timer=setTimeout(()=>{if(!touch)return;const ghost=node.cloneNode(true);ghost.className='inventory-drag-ghost';ghost.style.cssText=`position:fixed;pointer-events:none;left:${touch.x-35}px;top:${touch.y-35}px;width:70px;height:70px;z-index:100`;root.append(ghost);touch.ghost=ghost;selection=from;suppressed=performance.now()+800;},280);
   };
  });
  root.onpointermove=e=>{if(touch?.id!==e.pointerId)return;if(touch.ghost){e.preventDefault();touch.ghost.style.left=e.clientX-35+'px';touch.ghost.style.top=e.clientY-35+'px';}else if(Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>12){clearTimeout(touch.timer);touch=null;}};
  root.onpointerup=e=>{if(touch?.id!==e.pointerId)return;const pending=touch;touch=null;clearTimeout(pending.timer);if(!pending.ghost)return;e.preventDefault();pending.ghost.remove();suppressed=performance.now()+400;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-inventory-cell],[data-equipment-place="slot"]');if(target)transfer(pending.from,window.nativeEquipmentPanel.location(target));};
  root.onpointercancel=()=>{if(touch){clearTimeout(touch.timer);touch.ghost?.remove();touch=null;}};
  root.querySelectorAll('[data-yard-action]').forEach(b=>{
   if(!['buy-upgrade','upgrade-owned-weapon'].includes(b.dataset.yardAction)){b.hidden=true;return;}
   if(!access.ok||!allowed.ok)b.disabled=true;
   b.onclick=()=>{const kind=b.dataset.yardAction==='upgrade-owned-weapon'?'equipment:'+b.dataset.instance:b.dataset.kind,before=window.nativeMarsUpgradeEffects.capture(subject,kind),result=api.upgrade(s,id,kind,bridge.save);note=result.message||result.error;failed=!result.ok;rerender();if(result.ok)window.nativeMarsUpgradeEffects.celebrate(root,api.frame(s,id).subject,before);};
  });
  root.querySelector('[data-fleet-open-transfer]')?.addEventListener('click',()=>openTransfer(null));
  root.querySelector('[data-fleet-send-item]')?.addEventListener('click',()=>openTransfer(selection.key));
  if(transferring){window.nativeFleetTransferView.render(root,s,id,{save:bridge.save,render:rerender,close:()=>{transferring=false;window.nativeFleetTransferView.reset();rerender();root.querySelector('[data-fleet-open-transfer]')?.focus();}});return;}
  window.nativeOutfittingView.preview(root,subject,ship,{state:s,category:'civilian'});window.nativeMarsUpgradeEffects.sync(root);
  requestAnimationFrame(()=>{
   if(root.hidden||root.dataset.fleetInventory!==String(id))return;
   const grid=root.querySelector('.fleet-holder-grid'),rig=root.querySelector('.inventory-rig'),list=root.querySelector('.fleet-upgrade-list');
   const nextColumns=grid?Math.max(2,Math.min(5,Math.floor(grid.clientWidth/96))):columns,nextRows=grid?Math.max(1,Math.min(4,Math.floor(grid.clientHeight/96))):gridRows,nextBays=rig?window.nativeEquipmentPanel.measureRows(rig,rows):rows,nextUpgrades=list?Math.max(1,Math.min(2,Math.floor(list.clientHeight/335))):upgradeSize;
   if(columns!==nextColumns||gridRows!==nextRows||rows!==nextBays||upgradeSize!==nextUpgrades){columns=nextColumns;gridRows=nextRows;rows=nextBays;upgradeSize=nextUpgrades;rerender();}
  });
 }
 window.nativeFleetInventoryView=Object.freeze({render,stop});
})();
