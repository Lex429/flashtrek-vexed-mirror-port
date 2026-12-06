/* Fleet inventory access. Equipment, repairs and paid refits retain their owners. */
(()=>{
 'use strict';
 const find=(s,id)=>s.civilianTraffic?.ships.find(h=>h.playerOwned&&String(h.id)===String(id));
 function frame(s,id){
  const holder=find(s,id);if(!holder)return null;
  const equipment=window.nativeShipEquipment,eq=equipment.ensure(s,holder),ship=window.nativeShipDefinitions.forEntity(s,holder);
  const subject={...s,...holder,shipName:holder.name,shipEquipment:eq,latinum:s.latinum,dilithium:s.dilithium,minerals:s.minerals,devMode:s.devMode};
  const rows=eq.locker.map(id=>{const instance=eq.instances[id],model=equipment.forInstance(instance);return {key:'equipment:'+id,name:model?.name||instance.modelId,kind:'equipment',category:instance.category,instance,model,html:window.nativeEquipmentPanel.equipmentContents(instance,model)};});
  const cargo=(key,name,amount,icon,unit=' t')=>{if(amount>0)rows.push({key,name,quantity:amount,kind:'supplies',html:window.nativeOutfittingView.inventoryStack(name,amount,{art:`<img src="${icon}" alt="">`,unit})});};
  if(holder.cargo?.tons>0)cargo('freight:hold',holder.cargo.raw?(window.nativeRegionalMinerals?.ores[holder.cargo.oreType]?.name||'Raw ore'):window.nativeSolEconomy.goods[holder.cargo.good]||'Trade cargo',holder.cargo.tons,'assets/ui/freight.svg');
  cargo('freight:ore','Unrefined ore',holder.oreHold,'assets/ui/mineral.svg');
  cargo('supply:deuranium','Repair deuranium',holder.repairDeuranium,'startup/resources/deuranium.png');
  cargo('supply:latinum','Ship funds',holder.credits,'startup/resources/latinum.png','');
  for(const [key,amount]of Object.entries(holder.fleetStores?.stacks||{})){const spec=window.nativeFleetTransfers?.describe(key);if(spec)cargo(key,spec.name,amount,spec.icon,spec.unit);}
  return {holder,eq,ship,subject,rows,layout:equipment.inventoryLayout(s,holder),used:equipment.cargoUsed(s,holder)};
 }
 function permitted(s,id){
  const holder=find(s,id);if(!holder)return {ok:false,error:'This ship is no longer in your fleet.'};
  if(holder.hull<=0||holder.phase==='destroyed')return {ok:false,error:'This ship has been destroyed.'};
  if(window.nativeFleetMissions?.working(holder))return {ok:false,error:'Let this ship finish its mining or cargo delivery before changing equipment.'};
  return {ok:true,holder};
 }
 function move(s,id,options,save){
  const access=permitted(s,id);if(!access.ok)return access;
  const holder=access.holder,snapshot=JSON.stringify(holder);
  const undo=()=>{for(const key of Object.keys(holder))delete holder[key];Object.assign(holder,JSON.parse(snapshot));window.nativeShipEquipment.ensure(s,holder);window.nativeShipSystems.invalidateShips(s);};
  try{
   const result=window.nativeShipEquipment.moveInventory(s,{...options,holder});if(!result.ok){undo();return result;}
   const written=(save||(()=>window.nativeSaveStorage.write(s)))();if(!written?.ok){undo();return {ok:false,error:written?.error||'Unable to save the equipment change.'};}
   return {ok:true,message:options.to.type==='slot'?'Equipment fitted to '+holder.name+'.':options.from.type==='slot'?'Equipment stored aboard '+holder.name+'.':'Inventory arranged.'};
  }catch(error){undo();return {ok:false,error:error.message};}
 }
 function repair(s,id,instanceId,save){
  const access=permitted(s,id);if(!access.ok)return access;
  return window.nativeShipRepairs.repairDevice(s,instanceId,{holder:access.holder,save:save||(()=>window.nativeSaveStorage.write(s))});
 }
 function upgrade(s,id,kind,save){
  const access=permitted(s,id);if(!access.ok)return access;const holder=access.holder,refits=window.nativeShipyardRefits;
  if(kind.startsWith('equipment:'))return refits.upgradeWeapon(s,kind.slice(10),save,{holder});
  return kind==='thrusters'?refits.upgradeThrusters(s,save,{holder}):refits.upgrade(s,kind,save,null,{holder});
 }
 window.nativeFleetOutfitting=Object.freeze({find,frame,permitted,move,repair,upgrade});
})();
