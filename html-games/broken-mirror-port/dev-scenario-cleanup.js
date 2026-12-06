/* Retire old staged Dev scenes through the existing crew and repair owners. */
(() => {
 'use strict';
 function apply(s){
  if(!s?.devMode||s.devScenarioCleanupVersion===1)return {changed:false};
  const lives=window.nativeNpcLives,repairs=window.nativeShipRepairs,definitions=window.nativeShipDefinitions;
  const rescue=s.devRepairDemo,loot=s.devLootDemo,escorts=s.devFleet,targets=new Set(),released=new Set();
  const find=(id,generation)=>{
   const ship=lives.find(s,id);
   return ship&&(ship.lifeGeneration||0)===generation?ship:null;
  };
  const casualty=(ship,practice=false)=>{
   if(!ship)return;
   if(practice){
    delete ship.scriptedDemo;delete ship.devLootPractice;
    ship.name=ship.name?.replace(/ \[Loot test \d+\]$/,'');
   }
   if(ship.playerOwned||ship.hull<=0||ship.phase==='destroyed')return;
   // Only end damage still belonging to the staged casualty. Later ordinary
   // work and combat keep their real health, cargo, fitting and saved routes.
   if(ship.phase!=='disabled'&&!practice)return;
   const definition=definitions.forEntity(s,ship,{category:'civilian'});
   ship.hull=definition.hull;ship.shields=definition.shields;
   if(ship.phase==='disabled')ship.phase='holding';
   lives.resumeWork(s,ship,'Dev test scene retired');
   repairs.observe(s,ship,'civilian');targets.add(ship.id);
  };
  if(rescue)casualty(find(rescue.targetId,0));
  for(const row of loot?.ships||[])casualty(find(row.id,row.generation||0),true);
  if(rescue){
   const medic=lives.find(s,rescue.medicalId),call=medic&&repairs.claimed(s,medic);
   if(call?.target.category==='civilian'&&targets.has(call.target.id))lives.resumeWork(s,medic,'Dev rescue scene retired');
  }
  // Older registrations without startedAt refer to an already owned fleet.
  // Construction receipts and the player's exchanged flagship stay owned.
  if(Number.isFinite(escorts?.startedAt))for(const id of escorts.ships||[]){
   const ship=lives.find(s,id);
   if(!ship?.playerOwned||ship.constructionOrder!=null||ship.vesselId?.startsWith('flagship:'))continue;
   if(ship.hull>0&&ship.phase!=='destroyed')lives.interrupt(s,ship,'Dev escort assignment retired');
   delete ship.playerOwned;delete ship.fleetOrder;
   const fleet=window.nativeFactionFleets?.get(ship.ownerGovernmentId)||window.nativeFederationFleet;
   ship.role=fleet?.duty(ship.shipType)||'patrol';ship.npcRole=ship.role==='patrol'?'faction':'civilian';
   released.add(String(ship.id));
  }
  if(released.size&&s.fleetCommand)s.fleetCommand={...s.fleetCommand,revision:(s.fleetCommand.revision||0)+1,ships:(s.fleetCommand.ships||[]).filter(id=>!released.has(String(id)))};
  delete s.devRepairDemo;delete s.devLootDemo;delete s.devFleet;
  s.devScenarioCleanupVersion=1;
  if(rescue||loot||escorts){lives.invalidateMembership(s);repairs.invalidateMembership(s);window.nativeShipSystems.invalidateShips(s);}
  return {changed:!!(rescue||loot||escorts),released:released.size,casualties:targets.size};
 }
 window.nativeDevScenarioCleanup=Object.freeze({apply});
})();
