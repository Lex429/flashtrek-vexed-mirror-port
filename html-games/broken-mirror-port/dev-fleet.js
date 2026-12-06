/* Fresh Dev escort group drawn from existing free, equipped military crews. */
(()=>{
 'use strict';
 const preferred=[7,6,34,36,35,37,38,4,49,60,445,433,434,2];
 function start(s){
  if(!s?.devMode||window.nativeDevTraffic?.active(s)&&!window.nativeDevTraffic?.limited?.(s)||/(?:[?&])devFleet=off(?:&|$)/.test(window.location?.search||''))return {ok:false};
  const limit=/(?:[?&])devFleet=full(?:&|$)/.test(window.location?.search||'')?11:2;
  const lives=window.nativeNpcLives,defs=window.nativeShipDefinitions,m=window.nativeShipMotion;lives.initialize(s);
  if(s.devFleet)return {ok:true,ships:s.devFleet.ships.map(id=>lives.find(s,id)).filter(Boolean),created:false};
  const owned=s.civilianTraffic.ships.filter(h=>h.playerOwned);if(owned.length){s.devFleet={version:1,ships:owned.map(h=>h.id)};return {ok:true,ships:owned,created:false};}
  const excluded=new Set([s.devRepairDemo?.targetId,s.devRepairDemo?.medicalId,...(s.devLootDemo?.ships||[]).map(h=>h.id)]),federation=new Set(window.nativeFederationShips?.ids||preferred);
  const free=s.civilianTraffic.ships.filter(h=>!h.playerOwned&&!excluded.has(h.id)&&!h.scriptedDemo&&!h.journey&&!h.cargo&&!h.oreHold&&!h.retaliationId&&!h.disputeId&&h.hull>0&&!['disabled','destroyed'].includes(h.phase)&&window.nativeFactionDefence.isFaction(h)&&federation.has(h.shipType)&&!defs.forEntity(s,h).capabilities.medical&&!window.nativeShipRepairs?.missionFor(s,window.nativeShipRepairs.ref('civilian',h)));
  const ships=[],types=new Set();
  for(const type of [...preferred,...federation]){const h=free.find(v=>v.shipType===type&&!types.has(type));if(h){ships.push(h);types.add(type);}if(ships.length===limit)break;}
  if(!ships.length)return {ok:false};
  const p=window.vexedSolFlight.shipPosition(s),player=defs.describe(s,s,{category:'player'}),placed=[player];
  for(const [i,h]of ships.entries()){
   const actor=defs.describe(s,h,{category:'civilian'}),r=m.shipRadius(actor);let point=null;
   for(let ring=0;ring<12&&!point;ring++)for(let n=0;n<24&&!point;n++){
    const angle=(i+n)*Math.PI/12,distance=320+ring*180,candidate={x:p.x+Math.cos(angle)*distance,y:p.y+Math.sin(angle)*distance};
    if(placed.every(o=>Math.hypot(candidate.x-o.x,candidate.y-o.y)>r+m.shipRadius(o)+60)&&m.clearSegment(candidate,candidate,m.navigationObstacles(s,s.system,candidate,candidate,r+24),r+24))point=candidate;
   }
   if(!point)continue;
   lives.interrupt(s,h,'Dev fleet assignment');window.nativePortDocking.release(s,h);
   for(const key of ['task','localLeg','navigationRequest','travelResume','warpVisual','factionAssignment','federationAssignment','factionResponse','pendingFleetCommission','dockingMove','dockIntent','needsDockRecovery'])delete h[key];
   Object.assign(h,{playerOwned:true,role:'player-fleet',npcRole:'faction',system:s.system,stationSystem:s.system,operatingBase:s.system,homeBase:{system:s.system,port:s.system===1?3:0},...point,previousX:point.x,previousY:point.y,heading:s.angle||0,phase:'holding'});m.stop(h);lives.refreshLocation(s,h);window.nativeShipSystems.refreshShip(s,h,'civilian');placed.push(defs.describe(s,h,{category:'civilian'}));
  }
  const assigned=ships.filter(h=>h.playerOwned);lives.invalidateMembership(s);window.nativeShipSystems.invalidateShips(s);
  const result=window.nativeFleetMissions.assign(s,assigned.map(h=>h.id),'follow',null,()=>({ok:true}));if(!result.ok)return result;
  s.devFleet={version:1,ships:assigned.map(h=>h.id),startedAt:window.nativeSimulation.seconds(s)};window.nativeShipSystems.invalidateShips(s);return {ok:true,ships:assigned,created:true};
 }
 window.nativeDevFleet=Object.freeze({start});
})();
