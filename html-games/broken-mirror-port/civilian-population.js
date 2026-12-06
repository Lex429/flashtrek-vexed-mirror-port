/* Regional fleet targets. The existing traffic/repair owners create the crews. */
(() => {
  'use strict';
  const version=3,total=840,medicalTotal=70;
  const weight=system=>Number(system.populationBillions)>=8?50:Number(system.populationBillions)>=2?18:8;
  function allocate(rows,count,score,minimum=0){
    const result=new Map(rows.map(row=>[row.id,minimum]));
    if(!rows.length)return result;
    const remaining=Math.max(0,count-minimum*rows.length),sum=rows.reduce((n,row)=>n+score(row),0);
    const fractions=rows.map(row=>{const quota=remaining*score(row)/sum,whole=Math.floor(quota);result.set(row.id,minimum+whole);return {id:row.id,fraction:quota-whole};});
    let extra=count-[...result.values()].reduce((a,b)=>a+b,0);
    fractions.sort((a,b)=>b.fraction-a.fraction||a.id-b.id);
    for(const row of fractions){if(extra--<=0)break;result.set(row.id,result.get(row.id)+1);}
    return result;
  }
  function plan(state){
    const rows=window.VexedMirrorWorld.systems.filter(row=>window.nativeCivilianAccess.inhabited(state,row.id));
    if(window.nativeSolTraffic&&rows.some(row=>row.id===1)){
      const other=rows.filter(row=>row.id!==1),sol=window.nativeSolTraffic;
      const totals=allocate(other,total-sol.residentLimit,weight),medics=allocate(other,medicalTotal-sol.medicalLimit,row=>weight(row)===50?4:1,medicalTotal-sol.medicalLimit>=other.length?1:0);
      return rows.map(row=>{const n=row.id===1?sol.residentLimit:totals.get(row.id),m=row.id===1?sol.medicalLimit:medics.get(row.id);return {system:row.id,total:n,medical:m,ordinary:n-m};});
    }
    const totals=allocate(rows,total,weight),medics=allocate(rows,medicalTotal,row=>row.id===1?8:weight(row)===50?4:1,medicalTotal>=rows.length?1:0);
    return rows.map(row=>({system:row.id,total:totals.get(row.id),medical:medics.get(row.id),ordinary:totals.get(row.id)-medics.get(row.id)}));
  }
  // Production/consumption and purchasing targets scale together. Actual stock,
  // money, reservations and all settlements remain in the economic owner.
  const economyScale=system=>weight(window.VexedMirrorWorld.systems.find(row=>row.id===Number(system))||{})/4;
  const dockLimits=system=>{const size=economyScale(system),berths=Number(system)===1?6:size>=12?12:size>=4?6:4;return {berths,queue:berths*3};};
  const simulation=Object.freeze({version:1,chunkSize:1024,buffer:1,lookAheadSeconds:2});
  function nextId(state){
    const traffic=state.civilianTraffic;
    return (traffic?.ships||[]).reduce((n,ship)=>Math.max(n,Number(ship.id)+1),Number(traffic?.nextShipId)||0);
  }
  function reconcile(state){
    const traffic=state.civilianTraffic,p=traffic?.population;
    if(!p||p.reductionVersion===1&&!p.reductionPending)return {retired:0};
    const lives=window.nativeNpcLives,definitions=window.nativeShipDefinitions,protectedIds=new Set();
    for(const mission of state.shipRepairs?.missions||[])if(mission.status==='active')for(const ref of [mission.carrier,mission.target])if(ref?.category==='civilian')protectedIds.add(String(ref.id));
    const isMedical=ship=>definitions.forEntity(state,ship,{category:'civilian'}).capabilities.medical===true;
    const based=ship=>Number(ship.operatingBase??ship.stationSystem??ship.system),selected=[];
    const rows=plan(state),ordinaryTarget=total-medicalTotal;
    for(const [medical,target] of [[false,ordinaryTarget],[true,medicalTotal]]){
      const ships=traffic.ships.filter(ship=>!ship.playerOwned&&isMedical(ship)===medical),counts=new Map(),quotas=new Map(rows.map(r=>[r.system,medical?r.medical:r.ordinary]));
      for(const ship of ships)counts.set(based(ship),(counts.get(based(ship))||0)+1);
      const candidates=ships.filter(ship=>!protectedIds.has(String(ship.id))&&ship.phase!=='disabled'&&!ship.disputeId&&!ship.retaliationId&&!ship.factionResponse&&!ship.pendingFleetCommission&&!ship.factionAssignment&&!ship.federationAssignment&&!window.nativeNpcPrometheus?.active(ship)&&!Object.values(ship.shipEquipment?.instances||{}).some(e=>e.category==='repairDrone'&&e.hull>0&&!['stowed','destroyed'].includes(e.phase)));
      const rank=ship=>ship.journey?3:ship.cargo||ship.oreHold>0?2:ship.task?.status==='active'?1:0;
      for(let needed=ships.length-target;needed>0&&candidates.length;needed--){
        candidates.sort((a,b)=>((counts.get(based(b))||0)-(quotas.get(based(b))||0))-((counts.get(based(a))||0)-(quotas.get(based(a))||0))||rank(a)-rank(b)||Number(b.id)-Number(a.id));
        const ship=candidates.shift();selected.push(ship.id);counts.set(based(ship),counts.get(based(ship))-1);
      }
    }
    const result=lives.retire(state,selected,'Fleet population reduced by 30%');
    const npc=traffic.ships.filter(ship=>!ship.playerOwned),medical=npc.filter(isMedical).length;
    p.reductionVersion=1;p.reductionPending=npc.length-medical>ordinaryTarget||medical>medicalTotal;
    p.nextReductionAt=window.nativeSimulation.seconds(state)+5;
    return result;
  }
  window.nativeCivilianPopulation=Object.freeze({version,total,medicalTotal,eventBudget:8,simulation,plan,economyScale,dockLimits,nextId,reconcile});
})();
