/* Owned-vessel logistics. Equipment instances retain the shared fitting owner. */
(()=>{
 'use strict';
 const range=1400,qty=v=>Math.max(0,Number(v)||0),supplies=['antimatter','dilithium','deuranium','food','latinum'];
 const names={antimatter:'Antimatter',dilithium:'Dilithium',deuranium:'Repair deuranium',food:'Food',latinum:'Latinum'};
 const icons={antimatter:'startup/resources/antimatter.png',dilithium:'assets/inventory-ores/dilithium.png',deuranium:'startup/resources/deuranium.png',food:'assets/ui/food.svg',latinum:'startup/resources/latinum.png'};
 function describe(key){
  const [kind,id]=key.split(':');
  if(kind==='supply'&&supplies.includes(id))return {name:names[id],icon:icons[id],unit:id==='latinum'?'':' t',mass:id==='deuranium'?1:0};
  if(kind==='mineral'&&window.nativeRegionalMinerals?.ores[id])return {name:window.nativeRegionalMinerals.ores[id].name,icon:'assets/inventory-ores/'+id+'.png',unit:' t',mass:1};
  if(kind==='freight'&&/^\d+$/.test(id)&&window.nativeSolEconomy.goods[Number(id)])return {name:window.nativeSolEconomy.goods[Number(id)],icon:'assets/ui/freight.svg',unit:' t',mass:1};
  return null;
 }
 function items(s,holder=s){
  const owner=window.nativeShipEquipment,eq=owner.ensure(s,holder),out=[];
  for(const instance of Object.values(eq.instances)){
   const model=owner.forInstance(instance);if(!model)continue;
   const fitted=owner.kinds.some(kind=>eq.slots[kind].includes(instance.id));
   const blocked=fitted?'Unequip this item before transferring it.':instance.category==='repairDrone'&&(instance.phase!=='stowed'||instance.hull<=0||instance.missionId)?'Recover and repair this DOT before transferring it.':'';
   out.push({key:'equipment:'+instance.id,name:model.name,amount:1,equipment:true,instance,model,fitted,blocked,unit:'',mass:0});
  }
  const add=(key,amount,destinationKey=key,extra={})=>{const spec=describe(destinationKey);if(spec&&qty(amount)>0)out.push({key,destinationKey,amount:qty(amount),...spec,...extra});};
  if(holder===s){
   for(const key of supplies)add('supply:'+key,s[key]);
   for(const [key,n]of Object.entries(s.minerals||{}))add('mineral:'+key,n);
   for(const [key,n]of Object.entries(s.solFreightHold||{}))add('freight:'+key,n);
   for(const job of s.localContracts||[])add('contract:'+job.id,job.tons,'freight:'+job.good,{blocked:'Contract cargo must stay aboard for its delivery.'});
  }else{
   const c=holder.cargo;
   if(c?.tons>0)add('freight:hold',c.tons,c.oreType&&window.nativeRegionalMinerals?.ores[c.oreType]?(c.oreType==='dilithium'?'supply:dilithium':'mineral:'+c.oreType):'freight:'+c.good);
   add('freight:ore',holder.oreHold,'freight:0');add('supply:deuranium',holder.repairDeuranium);add('supply:latinum',holder.credits);
   for(const [key,n]of Object.entries(holder.fleetStores?.stacks||{}))add(key,n);
  }
  return out;
 }
 function status(s,id){
  const access=window.nativeFleetOutfitting.permitted(s,id),holder=access.holder;
  if(!access.ok)return {...access,range};
  const job=holder.task;
  if(job?.status==='active'&&(['freight','delivery'].includes(job.kind)||s.civilianTraffic?.life?.reservations?.[job.id]))return {ok:false,error:'Let this ship finish its reserved cargo delivery before transferring items.',holder,range};
  if(!(s.hull>0)||s.phase==='destroyed')return {ok:false,error:'Your flagship must be intact to transfer items.',holder,range};
  if(s.journey||s.localCruise||s.pendingTransit||holder.journey||holder.system!==s.system)return {ok:false,error:'Meet this ship in the same system to transfer items.',holder,range};
  if(window.nativeNpcPrometheus?.active(holder))return {ok:false,error:'Rejoin this ship\'s multi-vector sections before transferring items.',holder,range};
  const split=window.nativePrometheus?.blockedTravel(s);if(split)return {...split,holder,range};
  const a=window.nativeShipDefinitions.describe(s,s),b=window.nativeNpcLives.pose(s,holder),distance=Math.hypot(a.x-b.x,a.y-b.y);
  return {ok:distance<=range,error:distance>range?'Out of range. Move within 1,400 units to transfer items.':'',holder,range,distance};
 }
 function manifest(s,id){
  const access=status(s,id),holder=window.nativeFleetOutfitting.find(s,id);
  if(!holder)return {...access,ships:[]};
  return {...access,ships:[s,holder].map(h=>{const capacity=window.nativeShipDefinitions.forEntity(s,h).cargo,used=window.nativeShipEquipment.cargoUsed(s,h);return {name:h===s?s.shipName:h.name,capacity,used,free:Math.max(0,capacity-used),items:items(s,h)};})};
 }
 function quote(s,id,{direction='to-fleet',key,quantity=1}={}){
  const access=status(s,id);if(!access.ok)return access;
  if(!['to-fleet','to-player'].includes(direction))return {ok:false,error:'Choose a transfer direction.'};
  const from=direction==='to-fleet'?s:access.holder,to=from===s?access.holder:s,row=items(s,from).find(v=>v.key===key);
  if(!row)return {ok:false,error:'Select an item that is still aboard.'};
  const capacity=window.nativeShipDefinitions.forEntity(s,to).cargo,free=Math.max(0,capacity-window.nativeShipEquipment.cargoUsed(s,to));
  // The existing Dev starter reserves are the only weightless cargo allowance.
  const weight=row.mass&&!(to===s&&s.devMode&&row.destinationKey==='supply:deuranium')?row.mass:0;
  const maximum=Math.max(0,Math.min(row.amount,weight?free/weight:row.amount));
  const result={row,from,to,maximum,free,quantity};
  if(row.blocked)return {...result,ok:false,error:row.blocked};
  if(!Number.isFinite(quantity)||quantity<=0||row.equipment&&quantity!==1)return {...result,ok:false,error:'Choose a positive quantity.'};
  if(quantity>row.amount)return {...result,ok:false,error:'There is not that much aboard.'};
  if(quantity>maximum)return {...result,ok:false,error:maximum>0?'Only '+Number(maximum.toFixed(3)).toLocaleString()+' t fits. Choose All that fits.':'The receiving ship\'s cargo hold is full.'};
  return {...result,ok:true};
 }
 function change(s,h,row,n){
  const key=row.destinationKey||row.key,[kind,id]=key.split(':');
  if(h===s){const target=kind==='mineral'?(s.minerals||={}):kind==='freight'?(s.solFreightHold||={}):s;target[id]=qty(target[id])+n;return;}
  if(n<0&&row.key==='freight:hold'){h.cargo.tons=Math.max(0,h.cargo.tons+n);if(h.cargo.tons===0)h.cargo=null;return;}
  if(n<0&&row.key==='freight:ore'){h.oreHold=Math.max(0,qty(h.oreHold)+n);return;}
  if(key==='supply:deuranium'){h.repairDeuranium=Math.max(0,qty(h.repairDeuranium)+n);return;}
  if(key==='supply:latinum'){h.credits=Math.max(0,qty(h.credits)+n);return;}
  h.fleetStores||={version:1,stacks:{}};const stacks=h.fleetStores.stacks;stacks[key]=Math.max(0,qty(stacks[key])+n);if(stacks[key]===0)delete stacks[key];
 }
 function move(s,id,options,save){
  const offer=quote(s,id,options);if(!offer.ok)return offer;
  const holder=window.nativeFleetOutfitting.find(s,id),owner=window.nativeShipEquipment;
  const fields=['shipEquipment','weaponLoadout','weapons','weaponInventory','repairBay','miningTool','shipThrusters','shields','inventoryLayout','latinum','antimatter','dilithium','deuranium','food','minerals','solFreightHold'];
  const before=JSON.stringify(Object.fromEntries(fields.filter(k=>Object.hasOwn(s,k)).map(k=>[k,s[k]]))),other=JSON.stringify(holder);
  const refresh=()=>{owner.ensure(s);owner.ensure(s,holder);window.nativeShipSystems.refreshShip(s,s,'player');window.nativeShipSystems.refreshShip(s,holder,'civilian');};
  try{
   let destinationKey=offer.row.destinationKey||offer.row.key;
   if(offer.row.equipment){const result=owner.transfer(s,{from:offer.from,to:offer.to,id:offer.row.instance.id});if(!result.ok)return result;destinationKey='equipment:'+result.instance.id;}
   else{change(s,offer.from,offer.row,-offer.quantity);change(s,offer.to,{...offer.row,key:destinationKey},offer.quantity);}
   owner.inventoryLayout(s);owner.inventoryLayout(s,holder);refresh();
   const written=(save||(()=>window.nativeSaveStorage.write(s)))();if(!written?.ok)throw Error(written?.error||'Unable to save the transfer.');
   return {ok:true,name:offer.row.name,quantity:offer.quantity,destinationKey,message:offer.quantity.toLocaleString()+(offer.row.unit||'')+' '+offer.row.name+' moved to '+(offer.to===s?s.shipName:holder.name)+'.'};
  }catch(error){
   for(const key of fields)delete s[key];Object.assign(s,JSON.parse(before));for(const key of Object.keys(holder))delete holder[key];Object.assign(holder,JSON.parse(other));refresh();
   return {ok:false,error:error.message};
  }
 }
 // A reversible inventory operation for other transaction owners. The caller
 // owns consent, prices, commitments and the final verified save.
 function stage(s,from,to,key,quantity){
  if(key.startsWith('iou:'))return window.nativeDebtNotes.stage(s,from,to,key,quantity);
  const owner=window.nativeShipEquipment,row=items(s,from).find(v=>v.key===key);
  if(!row||row.blocked)return {ok:false,error:row?.blocked||'That item is no longer aboard.'};
  if(!from||!to||from===to||!Number.isFinite(quantity)||quantity<=0||quantity>row.amount||row.equipment&&quantity!==1)return {ok:false,error:'Choose an available quantity.'};
  const free=Math.max(0,window.nativeShipDefinitions.forEntity(s,to).cargo-owner.cargoUsed(s,to));
  if(row.mass&&!(to===s&&s.devMode&&row.destinationKey==='supply:deuranium')&&quantity*row.mass>free)return {ok:false,error:'The receiving cargo hold is full.'};
  const fields=['cargo','oreHold','repairDeuranium','fleetStores','latinum','credits','antimatter','dilithium','deuranium','food','minerals','solFreightHold','inventoryLayout'];
  const snapshots=[from,to].map(h=>({h,values:JSON.parse(JSON.stringify(Object.fromEntries(fields.filter(k=>Object.hasOwn(h,k)).map(k=>[k,h[k]]))))}));
  let transfer=null,destinationKey=row.destinationKey||row.key;
  const undo=()=>{transfer?.undo();for(const {h,values} of snapshots){for(const k of fields)delete h[k];Object.assign(h,values);}};
  try{
   if(row.equipment){transfer=owner.transfer(s,{from,to,id:row.instance.id});if(!transfer.ok)return transfer;destinationKey='equipment:'+transfer.instance.id;}
   else{change(s,from,row,-quantity);change(s,to,{...row,key:destinationKey},quantity);}
   owner.inventoryLayout(s,from);owner.inventoryLayout(s,to);
   return {ok:true,row,destinationKey,undo};
  }catch(error){undo();return {ok:false,error:error.message};}
 }
 window.nativeFleetTransfers=Object.freeze({range,describe,items,status,manifest,quote,move,stage});
})();
