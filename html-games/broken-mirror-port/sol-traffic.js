/* Sol's small, ordinary shipyard roster. Lives own every reassignment and route. */
(() => {
 'use strict';
 const version=1,residentLimit=6,medicalLimit=1;
 const common=Object.freeze([1,2,3,5,6,7,8,9,10,11,12,13,14,15,45,46,56,57,58,434,436,437]);
 const ordinary=Object.freeze([6,14,2,5,12]);
 const groups=Object.freeze([[58],[6,14,2,3,45,1,11,15,46],[14,6,2,3,45,1,11,15,46],[2,6,14,3,45,1,11,15,46],[5,434,436,437],[12,7,13,8,9,10,56,57]]);
 const based=h=>Number(h.operatingBase??h.stationSystem??h.system);
 const allows=type=>common.includes(Number(type))&&!!window.nativeFederationShips?.purchasableIds.includes(Number(type));
 const pick=slot=>ordinary[Number(slot)%ordinary.length];
 const resident=h=>!!h?.solFleetResident&&allows(h.shipType);
 const permitsRescue=(h,id)=>Number(id)===1?allows(h.shipType):!resident(h);
 function rescue(s,h){return allows(h.shipType)&&window.nativeShipRepairs?.claimed(s,h)?.system===1;}
 const permits=(s,h,id)=>Number(id)!==1||!!h?.playerOwned||resident(h)||rescue(s,h);
 function alternative(s,h){
  const access=window.nativeCivilianAccess,world=window.VexedMirrorWorld,origin=based(h),government=Number(h.ownerGovernmentId)||1;
  const rows=world.systems.filter(row=>row.id!==1&&access.inhabited(s,row.id));
  rows.sort((a,b)=>(Number(b.governmentId)===government)-(Number(a.governmentId)===government)||access.distance(origin,a.id)-access.distance(origin,b.id)||a.id-b.id);
  return rows[0]?.id??null;
 }
 function protectedCrew(s,h){
  return h.phase==='disabled'||h.phase==='destroyed'||h.hull<=0||h.disputeId||h.retaliationId||h.factionResponse||window.nativeNpcPrometheus?.active(h)||
   s.shipRepairs?.missions?.some(m=>m.status==='active'&&[m.carrier,m.target].some(r=>r?.category==='civilian'&&String(r.id)===String(h.id)))||
   Object.values(h.shipEquipment?.instances||{}).some(e=>e.category==='repairDrone'&&e.hull>0&&!['stowed','destroyed'].includes(e.phase));
 }
 function reconcile(s,{force=false}={}){
  const traffic=s?.civilianTraffic,lives=window.nativeNpcLives;if(!traffic||!lives)return {moved:0};
  const at=window.nativeSimulation.seconds(s),old=traffic.solFleet;
  if(!force&&old?.version===version&&at<old.nextCheckAt)return {moved:0};
  const meta=traffic.solFleet={version,nextCheckAt:at+5,residents:[]},selected=new Set(),brought=[];
  const pool=traffic.ships.filter(h=>!h.playerOwned&&allows(h.shipType)&&based(h)===1);
  const free=h=>!h.playerOwned&&Number(h.ownerGovernmentId)===1&&!h.journey&&!h.localLeg&&!h.dockingMove&&!h.cargo&&!h.oreHold&&!h.scriptedDemo&&!protectedCrew(s,h)&&(!h.task||h.task.status!=='active'||h.task.phase==='idle');
  for(const [slot,group] of groups.entries()){
   let h=pool.find(h=>h.id===old?.residents?.[slot]&&!selected.has(h.id))||pool.filter(h=>!selected.has(h.id)&&group.includes(h.shipType)).sort((a,b)=>group.indexOf(a.shipType)-group.indexOf(b.shipType)||Number(a.id)-Number(b.id))[0];
   if(!h){
    const medics=new Map();for(const ship of traffic.ships)if(ship.shipType===58)medics.set(based(ship),(medics.get(based(ship))||0)+1);
    h=traffic.ships.filter(h=>!selected.has(h.id)&&group.includes(h.shipType)&&allows(h.shipType)&&free(h)&&(h.shipType!==58||(medics.get(based(h))||0)>1)).sort((a,b)=>group.indexOf(a.shipType)-group.indexOf(b.shipType)||Number(a.id)-Number(b.id))[0];
    if(h){lives.reassignBase(s,h,1);brought.push(h);}
   }
   if(h){selected.add(h.id);h.solFleetResident=true;meta.residents.push(h.id);}
  }
  let moved=0;
  for(const h of traffic.ships){
   if(h.playerOwned)continue;
   if(!selected.has(h.id))delete h.solFleetResident;
   if(based(h)===1&&!selected.has(h.id)){
    const destination=alternative(s,h);if(destination!=null)lives.reassignBase(s,h,destination);
   }
   if(permits(s,h,1))continue;
   const travellingTo=h.journey?.destination??h.travelResume?.journey?.destination;
   const leaving=h.task?.status==='active'&&(travellingTo!=null?travellingTo!==1:h.task.requirements?.solTransfer&&h.task.destination?.system!==1);
   const incoming=h.journey?.destination===1||h.task?.status==='active'&&(h.task.destination?.system===1||h.task.requirements?.miningSystem===1);
   if(leaving||h.system!==1&&!incoming||protectedCrew(s,h))continue;
   const destination=based(h)!==1&&window.nativeCivilianAccess.inhabited(s,based(h))?based(h):alternative(s,h);
   if(destination!=null&&lives.transfer(s,h,destination,'Reassigned from Sol to regional fleet work'))moved++;
  }
  for(const h of brought)if(h.system!==1&&lives.transfer(s,h,1,'Assigned to Sol local fleet'))moved++;
  return {moved,residents:meta.residents.length};
 }
 window.nativeSolTraffic=Object.freeze({version,residentLimit,medicalLimit,common,ordinary,allows,pick,resident,permits,permitsRescue,alternative,reconcile});
})();
