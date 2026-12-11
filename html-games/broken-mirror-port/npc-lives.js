/* Saved civilian lives. Policies choose work; shared systems execute mechanics. */
(() => {
  'use strict';
  const world=window.VexedMirrorWorld,roles=new Map(),runtime=new WeakMap(),marketStates=new WeakMap(),preparations=new WeakMap(),cooperativeJobs=new WeakMap();
  const finite=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const quantityEpsilon=1e-9;
  // Cancellation after a large payment can leave a funded fractional remainder
  // slightly short, including across reload. Only an exact owned escrow may
  // use dust tolerance: at most 1e-7 credit and one part per million of payment.
  const coversFunds=(balance,payment,funded=false)=>{
    if(balance>=payment)return true;
    // Whole-credit arithmetic must stay strict, even near MAX_SAFE_INTEGER.
    if(!(balance>0)||Number.isInteger(balance)&&Number.isInteger(payment))return false;
    const relative=4*Number.EPSILON*Math.max(Math.abs(balance),Math.abs(payment));
    return payment-balance<=Math.min(1e-7,funded?payment*1e-6:relative);
  };
  const now=state=>window.nativeSimulation.seconds(state);
  const stats=ship=>window.nativeShipDefinitions.forEntity(null,ship,{category:'civilian'});
  const policy=ship=>stats(ship).npcPolicy;
  const permits=(ship,activity)=>policy(ship).activities.includes(activity);
  const medical=ship=>stats(ship).capabilities.medical===true;
  const costs=[12,24,48,70,30,16,42,55,110];
  const DEFAULTS={secondsPerDay:120,warpUnitsPerSecond:1400,warpGameplayScale:1,minJourneySeconds:8,
    eventBudget:64,distantInterval:5,eventHistory:24,idleSeconds:30,handlingSeconds:3,connectedSystems:[1,2,4],detailedRadius:6500,
    paymentRecoverySeconds:120,paymentRetrySeconds:30,economyEnabled:true,economyInterval:120,economyBudget:4};
  let callbacks={};
  const system=id=>world.systems.find(s=>s.id===Number(id));
  const minerals=()=>window.nativeRegionalMinerals;
  const access=()=>window.nativeCivilianAccess;
  const inhabited=(state,id)=>!access()||access().inhabited(state,id);
  const permitted=(state,ship,id)=>window.nativeSolTraffic?.permits(state,ship,id)!==false;
  const rocksIn=id=>window.nativeSolAsteroids?.forSystem?.(id)||(Number(id)===1?window.nativeSolAsteroids?.placements:[])||[];
  const rockById=(id,system)=>window.nativeSolAsteroids?.find?.(id,system)||rocksIn(system).find(r=>r.slotId===id);
  const gone=(state,id)=>state.minedAsteroids?.includes(id)||state.destroyedAsteroids?.includes(id);
  function anchor(id){
    const own=window.nativeManualFlight?.anchor(id);if(own)return own;
    const earth=system(1)?.mapPosition||{x:0,y:0},p=system(id)?.mapPosition||({51:{x:-250,y:-125},52:{x:-220,y:-160}}[id]);
    return p?{x:(p.x-earth.x)*1000,y:(p.y-earth.y)*1000}:{x:0,y:0};
  }
  const docking=()=>window.nativePortDocking;
  const portsIn=(state,id,ship)=>!inhabited(state,id)||ship&&!permitted(state,ship,id)?[]:id===1?window.nativeSolEconomy.ports.filter(p=>state.solEconomy?.ports?.[p]):[0];
  function approachDock(state,ship,port,at,handling){
    const berth=docking().request(state,ship,ship.system,port);
    ship.dockIntent={port,handling};
    if(!berth){ship.task.phase='dock-queue';schedule(state,ship,at+5);return false;}
    const phase=berth.kind==='berth'?(handling==='loading'?'pickup-flight':'approaching'):'holding-flight';
    return localLeg(state,ship,berth,at,phase);
  }
  function atBerth(state,ship){const b=docking().inspect(state,ship,false);return b?.kind==='berth'&&ship.port===b.port&&Math.hypot(ship.x-b.x,ship.y-b.y)<=1e-5;}
  function park(state,ship,at){
    if(!inhabited(state,ship.system)||ship.journey||['disabled','destroyed'].includes(ship.phase))return;
    const b=docking().park(state,ship,ship.system,portFor(state,ship.system,ship.port));if(!b)return;
    const phase=ship.task?.phase,status=ship.task?.status,resumeAt=ship.nextActionAt;
    if(Math.hypot(ship.x-b.x,ship.y-b.y)<=1e-5){docking().parked(state,ship);return;}
    ship.dockingMove={resumeAt};
    // Parking is movement, not a new commercial task. Preserve its outcome and deadline.
    if(!localLeg(state,ship,b,at,'parking')){delete ship.dockingMove;return;}
    if(ship.task){ship.task.phase=phase;ship.task.status=status;}
  }
  const key=(systemId,port)=>`${systemId}:${systemId===1?port:0}`;
  const portFor=(state,systemId,port)=>systemId===1?(state.solEconomy?.ports?.[port]?Number(port):3):0;
  function event(state,ship,kind,message,at=now(state),extra={}){
    ship.recentEvents||=[];ship.recentEvents.unshift({at,day:at/initialize(state).config.secondsPerDay,kind,message,...extra});
    ship.recentEvents.length=Math.min(ship.recentEvents.length,initialize(state).config.eventHistory);
    const traffic=state.civilianTraffic;traffic.log||=[];traffic.log.unshift(`${ship.name}: ${message}`);traffic.log.length=Math.min(18,traffic.log.length);
  }
  // Binary heap holds one scheduled action per ship. The saved deadline remains
  // authoritative; stale heap records are harmless and removed on pop.
  function push(heap,item){let i=heap.length;heap.push(item);while(i){const p=(i-1)>>1;if(heap[p].at<=item.at)break;heap[i]=heap[p];i=p;}heap[i]=item;}
  function pop(heap){const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(true){let child=i*2+1;if(child>=heap.length)break;if(child+1<heap.length&&heap[child+1].at<heap[child].at)child++;if(heap[child].at>=last.at)break;heap[i]=heap[child];i=child;}heap[i]=last;}return first;}
  function schedule(state,ship,at){ship.nextActionAt=Math.max(0,finite(at,now(state)));ship.lifeScheduleToken=(ship.lifeScheduleToken||0)+1;const rt=runtime.get(state);if(rt){push(rt.heap,{at:ship.nextActionAt,id:ship.id,token:ship.lifeScheduleToken});updateTransit(rt,ship);}window.nativeShipSystems?.refreshShip?.(state,ship,'civilian',ship.system);}
  function updateTransit(rt,ship){const present=rt.transit.has(ship);if(!!ship.journey!==present){if(ship.journey)rt.transit.add(ship);else rt.transit.delete(ship);rt.transitView=null;}
    const corridor=!!ship.travelResume||ship.task?.status==='active'&&!!ship.task.requirements?.corridorSite||ship.phase==='disabled'&&!!ship.interstellarContact;
    if(ship.travelResume)rt.localTravel.add(ship);else rt.localTravel.delete(ship);
    if(corridor)rt.corridorActors.add(ship);else rt.corridorActors.delete(ship);
    if(ship.hull>0&&ship.phase!=='destroyed'&&(ship.journey||ship.warpVisual||corridor))trackTransit(rt,ship);else if(rt.transitSpace?.entries.has(ship))removeTransit(rt.transitSpace,ship);
    const moving=ship.hull>0&&!ship.journey&&!['destroyed','warp','arriving'].includes(ship.phase)&&!!(ship.localLeg||ship.motionKick||ship.motionSpin||ship.speed>0);if(rt.mobile.has(ship)!==moving){if(moving)rt.mobile.add(ship);else rt.mobile.delete(ship);rt.mobileView=null;}
    const previousSystem=rt.mobileLocations.get(ship),nextSystem=moving?ship.system:undefined;if(previousSystem!==nextSystem){if(previousSystem!==undefined){rt.mobileSystems.get(previousSystem)?.delete(ship);rt.mobileSystemViews.delete(previousSystem);}if(nextSystem!==undefined){let entries=rt.mobileSystems.get(nextSystem);if(!entries)rt.mobileSystems.set(nextSystem,entries=new Set());entries.add(ship);rt.mobileLocations.set(ship,nextSystem);rt.mobileSystemViews.delete(nextSystem);}else rt.mobileLocations.delete(ship);}
    const controlled=!!(ship.scriptedDemo||ship.disputeId||ship.retaliationId||ship.projectileEvade||ship.phase==='fighting'||ship.phase==='ore-theft');if(rt.controlled.has(ship)!==controlled){if(controlled)rt.controlled.add(ship);else rt.controlled.delete(ship);rt.controlledView=null;}
    const mining=['mining-flight','mining','collecting'].includes(ship.phase)||ship.phase==='holding'&&ship.task?.phase==='mining-survey';if(rt.miners.has(ship)!==mining){if(mining)rt.miners.add(ship);else rt.miners.delete(ship);rt.minerView=null;}}
  const transitCellSize=32768;
  function transitCells(box){const minX=Math.floor(box.minX/transitCellSize),maxX=Math.floor(box.maxX/transitCellSize),minY=Math.floor(box.minY/transitCellSize),maxY=Math.floor(box.maxY/transitCellSize);return {minX,maxX,minY,maxY,count:(maxX-minX+1)*(maxY-minY+1)};}
  function removeTransit(space,ship){const previous=space.entries.get(ship);if(!previous)return;for(const key of previous.cells){const bucket=space.grid.get(key);bucket?.delete(ship);if(!bucket?.size)space.grid.delete(key);}space.entries.delete(ship);space.overflow.delete(ship);}
  function trackTransit(rt,ship){
    const journey=ship.journey,visual=ship.warpVisual,corridor=ship.travelResume||ship.task?.status==='active'&&ship.task.requirements?.corridorSite||ship.phase==='disabled'&&ship.interstellarContact,source=journey||visual||(corridor&&(ship.localLeg||ship.task||ship));if(!source)return;
    let a,b;
    if(journey?.galaxyFrom&&journey.galaxyTo){a=journey.galaxyFrom;b=journey.galaxyTo;}
    else if(visual&&window.vexedRebirthWarp){const origin=anchor(ship.system),warp=window.vexedRebirthWarp,
      start=warp.worldEffect(visual.kind,0,visual.angle,ship.x,ship.y),end=warp.worldEffect(visual.kind,visual.kind==='departure'?warp.departureMs:warp.arrivalMs,visual.angle,ship.x,ship.y);
      a={x:origin.x+start.shipX,y:origin.y+start.shipY};b={x:origin.x+end.shipX,y:origin.y+end.shipY};
    }else if(corridor){const origin=anchor(ship.system),leg=ship.localLeg;a={x:origin.x+(leg?.start.x??ship.x),y:origin.y+(leg?.start.y??ship.y)};b={x:origin.x+(leg?.goal.x??ship.x),y:origin.y+(leg?.goal.y??ship.y)};}
    else return;
    const space=rt.transitSpace||={grid:new Map(),entries:new Map(),overflow:new Set()},previous=space.entries.get(ship),dimensions=window.nativeShipDefinitions.dimensions(ship,'civilian'),revision=window.nativeShipDefinitions.revision?.()||0;
    rt.transitGeometryRevision??=revision;if(previous?.source===source&&previous.ax===a.x&&previous.ay===a.y&&previous.bx===b.x&&previous.by===b.y&&previous.width===dimensions.width&&previous.height===dimensions.height&&previous.revision===revision)return;
    removeTransit(space,ship);
    const padding=Math.max(1024,Math.hypot(dimensions.width,dimensions.height)*4);
    const points=journey?.waypoints||[a,b],box={minX:Math.min(...points.map(p=>p.x))-padding,minY:Math.min(...points.map(p=>p.y))-padding,maxX:Math.max(...points.map(p=>p.x))+padding,maxY:Math.max(...points.map(p=>p.y))+padding},range=transitCells(box),entry={source,ax:a.x,ay:a.y,bx:b.x,by:b.y,box,padding,cells:[],width:dimensions.width,height:dimensions.height,revision};space.entries.set(ship,entry);
    if(range.count>4096)space.overflow.add(ship);else for(let x=range.minX;x<=range.maxX;x++)for(let y=range.minY;y<=range.maxY;y++){const key=x+':'+y;let bucket=space.grid.get(key);if(!bucket)space.grid.set(key,bucket=new Set());bucket.add(ship);entry.cells.push(key);}
    window.nativeSimulationFrame?.count(rt.state,'transitIndexAdds');
  }
  function queryTransits(state,box,{presentation=false}={}){
    initialize(state);const rt=runtime.get(state),space=rt.transitSpace;if(!space)return [];
    const revision=window.nativeShipDefinitions.revision?.()||0;if(rt.transitGeometryRevision!==revision){for(const ship of Array.from(space.entries.keys()))trackTransit(rt,ship);rt.transitGeometryRevision=revision;}
    if(!box||!['minX','minY','maxX','maxY'].every(key=>Number.isFinite(box[key])))return Array.from(space.entries.keys());
    const range=transitCells(box),candidates=new Set(space.overflow);
    if(range.count>4096)for(const ship of space.entries.keys())candidates.add(ship);else for(let x=range.minX;x<=range.maxX;x++)for(let y=range.minY;y<=range.maxY;y++)for(const ship of space.grid.get(x+':'+y)||[])candidates.add(ship);
    const result=[];for(const ship of candidates){const entry=space.entries.get(ship);if(!(ship.journey||ship.warpVisual||rt.corridorActors.has(ship))||ship.hull<=0||ship.phase==='destroyed')continue;
      const departure=presentation&&ship.journey&&window.vexedRebirthWarp?.journeyDeparture?.(ship.journey,now(state));
      let point;if(departure)point={x:departure.shipX,y:departure.shipY};else if(ship.journey||!ship.warpVisual)point=galaxyPosition(state,ship);else{const visual=ship.warpVisual,effect=window.vexedRebirthWarp.worldEffect(visual.kind,visual.elapsedMs,visual.angle,ship.x,ship.y),origin=anchor(ship.system);point={x:origin.x+effect.shipX,y:origin.y+effect.shipY};}
      const padding=entry.padding;if(point.x+padding>=box.minX&&point.x-padding<=box.maxX&&point.y+padding>=box.minY&&point.y-padding<=box.maxY)result.push(ship);}
    window.nativeSimulationFrame?.count(state,'transitSpatialQueries');window.nativeSimulationFrame?.count(state,'transitSpatialCandidates',candidates.size);return result;
  }
  function shiftFrame(state,ship,systemId){
    if(ship.system===systemId)return;const old=ship.system,a=anchor(old),b=anchor(systemId),dx=a.x-b.x,dy=a.y-b.y;
    const shiftPoint=p=>({...p,x:p.x+dx,y:p.y+dy,...(Number.isFinite(p.previousX)?{previousX:p.previousX+dx}:{}),...(Number.isFinite(p.previousY)?{previousY:p.previousY+dy}:{})});
    const shiftLeg=leg=>({...leg,start:shiftPoint(leg.start),goal:shiftPoint(leg.goal),...(leg.segments?{segments:leg.segments.map(shiftLeg)}:{}),
      ...(leg.pilot?{pilot:{...leg.pilot,pose:shiftPoint(leg.pilot.pose),previous:shiftPoint(leg.pilot.previous),points:leg.pilot.points.map(shiftPoint)},continuation:shiftLeg(leg.continuation)}:{})});
    ship.x+=dx;ship.y+=dy;ship.previousX=ship.x;ship.previousY=ship.y;
    if(Number.isFinite(ship.goalX))ship.goalX+=dx;if(Number.isFinite(ship.goalY))ship.goalY+=dy;
    if(ship.localLeg)ship.localLeg=shiftLeg(ship.localLeg);
    if(ship.avoidanceIntent)ship.avoidanceIntent={...ship.avoidanceIntent,x:ship.avoidanceIntent.x+dx,y:ship.avoidanceIntent.y+dy,...(ship.avoidanceIntent.point?{point:shiftPoint(ship.avoidanceIntent.point)}:{})};
    ship.system=systemId;indexMove(runtime.get(state),ship,old);window.nativeShipRepairs?.rebaseCivilian?.(state,ship,old,systemId,shiftFrame);
  }
  function followFrame(state,previousSystem){
    initialize(state);
    for(const id of state.fleetCommand?.ships||[]){
      const ship=find(state,id);
      if(!ship?.playerOwned||ship.fleetOrder?.mode!=='follow'||ship.system!==previousSystem||ship.journey||ship.hull<=0||['disabled','destroyed'].includes(ship.phase)||ship.retaliationId||ship.disputeId||ship.projectileEvade||window.nativeNpcPrometheus?.active(ship)||window.nativeFleetMissions?.working(ship))continue;
      sample(state,ship,now(state));shiftFrame(state,ship,state.system);
      if(ship.task?.kind==='player-fleet')ship.task.destination={system:state.system,port:state.system===1?3:0};
      window.nativeShipSystems.refreshShip(state,ship,'civilian',ship.system);
    }
  }
  function resumeJourney(state,ship,at){
    const saved=ship.travelResume;if(!saved)return false;
    if(ship.localLeg)window.nativeShipMotion.sampleLeg(ship,ship.localLeg,Math.min(at,ship.nextActionAt));
    const point=galaxyPosition(state,ship),j=saved.journey,origin=anchor(j.origin),waypoints=remainingWaypoints(point,j.waypoints,saved.nextWaypointIndex),distance=waypoints?pathDistance(waypoints):Math.hypot(j.galaxyTo.x-point.x,j.galaxyTo.y-point.y);
    delete ship.localLeg;delete ship.travelResume;shiftFrame(state,ship,j.origin);
    ship.journey={...j,...(waypoints?{waypoints}:{}),from:{x:point.x-origin.x,y:point.y-origin.y},galaxyFrom:point,distance,departedAt:at,duration:Math.max(.001,distance/Math.max(1,j.speed)),arrivalAt:at+Math.max(.001,distance/Math.max(1,j.speed)),progress:0};
    ship.destinationSystem=j.destination;ship.phase='warp';window.nativeShipMotion.stop(ship);if(ship.task?.id===saved.taskId)ship.task.phase=saved.phase;
    schedule(state,ship,ship.journey.arrivalAt);return true;
  }
  function localTravelLeg(state,ship,at,resumeOnFailure=true){
    const saved=ship.travelResume;if(!saved)return false;const point=galaxyPosition(state,ship),points=saved.journey.waypoints;
    if(points){saved.nextWaypointIndex=Math.min(points.length-1,saved.nextWaypointIndex??1);while(saved.nextWaypointIndex<points.length-1&&Math.hypot(points[saved.nextWaypointIndex].x-point.x,points[saved.nextWaypointIndex].y-point.y)<.1)saved.nextWaypointIndex++;}
    const goal=points?.[saved.nextWaypointIndex]||saved.journey.galaxyTo,dx=goal.x-point.x,dy=goal.y-point.y,distance=Math.hypot(dx,dy);
    if(distance<.1)return resumeOnFailure?resumeJourney(state,ship,at):false;
    const origin=anchor(ship.system);
    // A waypoint may itself lie inside a rock. Try nearer stand-off points
    // through the same navigation owner before retaining the warp journey.
    for(const reach of [1600,1200,800,400]){const step=Math.min(distance,reach);
      if(localLeg(state,ship,{x:point.x-origin.x+dx/distance*step,y:point.y-origin.y+dy/distance*step},at,'local-transit',true))return true;}
    return resumeOnFailure&&resumeJourney(state,ship,at);
  }
  function promoteJourney(state,ship,at){
    const journey=ship.journey;if(!journey||at>=journey.arrivalAt-1e-7||!ship.task||['destroyed','disabled'].includes(ship.phase))return false;
    const previous={system:ship.system,x:ship.x,y:ship.y,previousX:ship.previousX,previousY:ship.previousY,heading:ship.heading,speed:ship.speed,vx:ship.vx,vy:ship.vy},phase=ship.task.phase;
    const point=galaxyPosition(state,ship),origin=anchor(ship.system);Object.assign(ship,{x:point.x-origin.x,y:point.y-origin.y,previousX:point.x-origin.x,previousY:point.y-origin.y,heading:travelHeading(state,ship)});
    ship.travelResume={version:1,journey,phase:ship.task.phase,taskId:ship.task.id,...(journey.waypoints?{nextWaypointIndex:journeySample(journey,at).index+1}:{})};delete ship.journey;ship.phase='cruise';shiftFrame(state,ship,state.system);
    if(!localTravelLeg(state,ship,at,false)){delete ship.travelResume;shiftFrame(state,ship,previous.system);Object.assign(ship,previous,{journey,phase:'warp'});ship.task.phase=phase;indexMove(runtime.get(state),ship,previous.system);return false;}
    event(state,ship,'local-transit','Dropped to local flight along the trade corridor; destination and cargo retained',at);return true;
  }
  function advanceCorridors(state,at){
    if(!window.nativeTravelCorridors?.enabled(state))return;
    const rt=runtime.get(state),area=window.nativeShipDetail.bounds(state),origin=anchor(state.system),player=playerPosition(state);
    for(const ship of [...rt.localTravel]){
      if(ship.disputeId||ship.retaliationId||ship.projectileEvade||['disabled','destroyed'].includes(ship.phase)||ship.hull<=0)continue;
      const point=galaxyPosition(state,ship),x=point.x-origin.x,y=point.y-origin.y;
      if(state.landed||access()?.blocked(state.system)||x<area.minX-1024||x>area.maxX+1024||y<area.minY-1024||y>area.maxY+1024)resumeJourney(state,ship,at);
      else if(ship.system!==state.system){if(ship.localLeg)window.nativeShipMotion.sampleLeg(ship,ship.localLeg,Math.min(at,ship.nextActionAt));shiftFrame(state,ship,state.system);}
    }
    if(state.landed||access()?.blocked(state.system)||at<(rt.nextCorridorScan||0)||Math.hypot(player.x,player.y)<3500)return;
    rt.nextCorridorScan=at+.25;
    const nearby=queryTransits(state,{minX:origin.x+area.minX,minY:origin.y+area.minY,maxX:origin.x+area.maxX,maxY:origin.y+area.maxY});let admitted=0;
    for(const ship of nearby){
      if(admitted>=4)break;if(ship.hull<=0||ship.phase==='destroyed'||ship.disputeId||ship.retaliationId)continue;
      const point=galaxyPosition(state,ship),local={x:point.x-origin.x,y:point.y-origin.y};if(!window.nativeShipDetail.contains(state,local,state.system))continue;
      if(ship.phase==='disabled'){if(ship.system!==state.system){shiftFrame(state,ship,state.system);admitted++;}continue;}
      if(ship.journey&&rt.localTravel.size<12){if(promoteJourney(state,ship,at))admitted++;}
      else if(!ship.journey&&ship.system!==state.system&&rt.corridorActors.has(ship)){if(ship.localLeg)window.nativeShipMotion.sampleLeg(ship,ship.localLeg,Math.min(at,ship.nextActionAt));shiftFrame(state,ship,state.system);admitted++;}
    }
  }
  function indexMove(rt,ship,oldSystem){const previous=oldSystem??rt.indexedSystems.get(ship.id);if(previous!==ship.system||!rt.bySystem.get(ship.system)?.has(ship.id)){
    if(previous!==undefined){rt.bySystem.get(previous)?.delete(ship.id);rt.memberViews.delete(previous);rt.systemRevisions.set(previous,(rt.systemRevisions.get(previous)||0)+1);}
    if(!rt.bySystem.has(ship.system))rt.bySystem.set(ship.system,new Set());rt.bySystem.get(ship.system).add(ship.id);rt.indexedSystems.set(ship.id,ship.system);rt.memberViews.delete(ship.system);rt.systemRevisions.set(ship.system,(rt.systemRevisions.get(ship.system)||0)+1);
  }updateTransit(rt,ship);window.nativeShipRepairs?.observe?.(rt.state,ship,'civilian');window.nativeShipSystems?.refreshShip?.(rt.state,ship,'civilian',ship.system);}
  function migrateShip(state,ship,life){
    window.nativeCivilianCombatAI?.traits(ship);
    if(ship.lifeVersion===1)return;
    ship.lifeVersion=1;ship.role||=stats(ship).defaultRole||'freight';
    const home=ship.homeSystem||ship.stationSystem||ship.system;
    ship.homeBase||={system:home,port:home===1?(ship.system===1?ship.port||3:3):0};
    ship.recentEvents||=[];ship.taskSequence||=0;ship.cargoOwner||=ship.id;
    const definition=stats(ship),fitted=definition.equipment.filter(id=>window.VexedMirrorWeapons?.some(w=>w.id===id&&w.damage>0));
    window.nativeWeaponLoadout?.ensure(state,ship,fitted.length?fitted:definition.capabilities.armed&&definition.capabilities.defensiveWeapon?[definition.capabilities.defensiveWeapon]:[]);
    if(ship.phase==='warp'&&ship.destinationSystem){
      const remaining=Math.max(.01,finite(ship.timer,5)),duration=Math.max(remaining,finite(ship.warpDuration,remaining));
      createJourney(state,ship,ship.destinationSystem,now(state)-(duration-remaining),duration);
    }
    // Existing cargo is already paid/loaded. Migration never withdraws it again.
    if(!ship.task&&ship.cargo){
      delete ship.travelResume;
    ship.task={id:`civilian:${ship.id}:${++ship.taskSequence}`,kind:ship.role==='trading'?'trade':'freight',phase:ship.journey?'transit':'loaded',status:'active',createdAt:ship.journey?.departedAt??now(state),reason:'Continue the saved cargo delivery',
        origin:{system:ship.cargo.fromSystem||ship.system,port:ship.cargo.fromPort||ship.port||0},destination:{system:ship.cargo.toSystem||ship.system,port:ship.cargo.toPort||0},requirements:{good:ship.cargo.good,tons:ship.cargo.tons},progress:0};
    }
    if(!ship.task&&ship.journey){ship.task={id:`civilian:${ship.id}:${++ship.taskSequence}`,kind:'reposition',status:'active',phase:'transit',createdAt:ship.journey.departedAt,reason:'Continue the saved interstellar journey',origin:{system:ship.journey.origin,port:ship.port||0},destination:{system:ship.journey.destination,port:ship.journey.destination===1?3:0},requirements:{},progress:0};}
    if(!ship.task&&['mining-flight','mining','collecting'].includes(ship.phase)&&ship.miningRockSlot!==undefined){
      const rock=window.nativeSolAsteroids?.placements?.find(r=>r.slotId===ship.miningRockSlot),phase=ship.phase;
      if(rock){ship.task={id:`civilian:${ship.id}:${++ship.taskSequence}`,kind:'mining',status:'active',phase,createdAt:now(state),reason:'Continue the saved mining claim',origin:{system:ship.system,port:ship.port},destination:{system:1,port:1},requirements:{rockId:rock.slotId,capacity:capacity(ship)},progress:0};
        ship.miningReservation=rock.slotId;life.reservations[`rock:${rock.slotId}`]={owner:ship.id,taskId:ship.task.id};
        if(phase==='mining-flight')localLeg(state,ship,{x:ship.goalX??rock.x+110,y:ship.goalY??rock.y+40},now(state),phase);
        else ship.nextActionAt=now(state)+Math.max(0,finite(ship.timer));}
    }
    if(!ship.task&&!ship.journey){ship.phase=['disabled','destroyed'].includes(ship.phase)?ship.phase:'docked';ship.nextActionAt=now(state)+Math.max(0,finite(ship.timer,ship.id%5));}
    else ship.nextActionAt=ship.journey?.arrivalAt??ship.nextActionAt??now(state);
    ship.lifeScheduleToken||=1;
    delete ship.warpVisual;delete ship.warpResumePhase;delete ship.encounterApproach;
  }
  function initialize(state,cooperative=false){
    window.nativeBadlands?.reconcile(state);
    const job=cooperativeJobs.get(state);
    if(job&&!job.running&&!cooperative){while(!job.next().done){}return state.civilianTraffic.life;}
    window.nativeTravelCorridors?.restore?.(state);
    if(!state.civilianTraffic?.ships)window.nativeCivilianTraffic.initialize(state);
    const traffic=state.civilianTraffic;
    const life=traffic.life||={version:1,config:{...DEFAULTS},markets:{},reservations:{},strandedCargo:[],transactionSequence:0,metrics:{}};
    if(life.configVersion!==2){life.config={...DEFAULTS,...life.config};life.configVersion=2;}life.markets||={};life.reservations||={};life.strandedCargo||=[];life.metrics||={};
    if(minerals()&&life.regionalVersion!==1){
      life.regionalVersion=1;life.config.connectedSystems=world.systems.map(s=>s.id);
      // Preserve existing tasks, poses, cargo and racial homes. Operating bases
      // remember where each existing crew was stationed, without seeding ships.
      const resident=new Set();
      for(const ship of traffic.ships){
        ship.operatingBase??=Number(ship.stationSystem||ship.homeBase?.system||ship.system);
        if(!inhabited(state,ship.operatingBase)&&!window.nativeFactionFleets?.militaryResidence(state,ship,ship.operatingBase))ship.operatingBase=access().nearestHome(state,ship.operatingBase)??1;
        if(ship.role!=='patrol'&&!resident.has(ship.operatingBase)&&permits(ship,'mining')&&stats(ship).capabilities.canMine!==false){ship.regionalResident=true;resident.add(ship.operatingBase);}
      }
    }
    life.economicLedger||={version:1,produced:costs.map(()=>0),consumed:costs.map(()=>0),householdSpending:0,cycles:0};
    life.economicLedger.initialMarketCredits??=0;life.economicLedger.initialMarketGoods||=costs.map(()=>0);
    life.economicLedger.lost||=costs.map(()=>0);
    life.config.secondsPerDay=window.nativeWorldTime?.secondsPerDay||120;
    if(window.nativeCivilianPopulation&&life.populationScheduleVersion!==1){
      life.populationScheduleVersion=1;
      life.config.eventBudget=Math.min(life.config.eventBudget,window.nativeCivilianPopulation.eventBudget);
    }
    const collection=window.nativeShipSystems?.observeCollection?.(traffic,'ships');let rt=runtime.get(state);
    if(!rt||rt.ships!==traffic.ships||rt.count!==traffic.ships.length||collection&&rt.collectionRevision!==collection.revision){
      // Membership/geometry refreshes must retain the host's live work policy.
      // Losing it makes subsequent navigation run synchronously during flight.
      rt={state,interactive:rt?.interactive,ships:traffic.ships,count:traffic.ships.length,collectionRevision:collection?.revision,initializing:true,byId:new Map(),bySystem:new Map(),indexedSystems:new Map(),memberViews:new Map(),systemRevisions:new Map(),transit:new Set(),transitView:null,localTravel:new Set(),corridorActors:new Set(),mobile:new Set(),mobileView:null,mobileSystems:new Map(),mobileLocations:new Map(),mobileSystemViews:new Map(),controlled:new Set(),controlledView:null,miners:new Set(),minerView:null,heap:[],lastNow:now(state),stats:{detailedShips:0,distantUpdates:0,scheduledEvents:0,backlog:0,simulationMs:0}};
      runtime.set(state,rt);
      const build=(function*(){
        for(const ship of traffic.ships){yield;migrateShip(state,ship,life);rt.byId.set(ship.id,ship);indexMove(rt,ship);if(Number.isFinite(ship.nextActionAt))push(rt.heap,{at:ship.nextActionAt,id:ship.id,token:ship.lifeScheduleToken});}
        for(const m of Object.values(life.markets)){yield;if(m.system===1&&state.solEconomy){state.solEconomy.stockReserved||={};state.solEconomy.stockReserved[m.port]=m.reserved;state.solEconomy.incomingReserved||={};state.solEconomy.incomingReserved[m.port]=m.incoming;m.stock=state.solEconomy.ports[m.port]||m.stock;}}
        yield* migrateContracts(state,life,rt);
        yield;docking().reconcile(state);
        for(const ship of traffic.ships){yield;
          if(ship.dockingVersion!==1){
            ship.dockingVersion=1;
            if(ship.task&&!ship.journey&&!ship.localLeg&&!ship.combatInterruption&&!['corridor-watch','mining','collecting'].includes(ship.task.phase)&&!['disabled','destroyed'].includes(ship.phase)){
              ship.needsDockRecovery=true;ship.dockRecoveryResumeAt=ship.nextActionAt;schedule(state,ship,now(state));
            }
          }
          const passive=!ship.task||ship.task.status!=='active'||ship.task.phase==='idle';
          if(passive&&!ship.playerOwned&&!ship.scriptedDemo&&!ship.journey&&!ship.localLeg&&!ship.combatInterruption&&['docked','holding'].includes(ship.phase)){
            const berth=docking().inspect(state,ship,false),orphaned=!Number.isFinite(ship.nextActionAt);
            const oldParking=!!ship.task&&berth?.kind==='parked'&&(berth.layoutVersion||1)<(docking().holdingLayoutVersion||1);
            if(orphaned||oldParking){
              if(!ship.needsDockRecovery){ship.needsDockRecovery=true;ship.dockRecoveryResumeAt=orphaned?now(state):ship.nextActionAt;}
              schedule(state,ship,now(state));
            }
          }
        }
        rt.initializing=false;preparations.delete(state);
        return life;
      })();
      preparations.set(state,build);
      if(cooperative)return build;
      while(!build.next().done){}
    }
    // Relocate saved chart endpoints once; existing contracts retain their paid
    // prices, local arrival poses, cargo, progress and scheduled deadlines.
    const layoutVersion=Number(world.chartLayoutVersion)||1;
    if((Number(life.chartLayoutVersion)||1)<layoutVersion){
      for(const ship of traffic.ships){
        const j=ship.journey;
        if(!j||!world.geologyMapPositions?.[j.origin]&&!world.geologyMapPositions?.[j.destination])continue;
        const a=anchor(j.origin),b=anchor(j.destination);
        if(!a||!b||![j.from?.x,j.from?.y,j.to?.x,j.to?.y].every(Number.isFinite))continue;
        j.galaxyFrom={x:a.x+j.from.x,y:a.y+j.from.y};j.galaxyTo={x:b.x+j.to.x,y:b.y+j.to.y};
        j.distance=Math.hypot(j.galaxyTo.x-j.galaxyFrom.x,j.galaxyTo.y-j.galaxyFrom.y);
        if(j.duration>0)j.speed=j.distance/j.duration;
      }
      life.chartLayoutVersion=layoutVersion;
    }
    if(minerals()&&!life.regionalMarketsInitialized){
      life.regionalMarketsInitialized=true;
      for(const entry of world.systems)for(const port of portsIn(state,entry.id))market(state,entry.id,port);
    }
    if(access()&&!rt.initializing&&!rt.accessAuditing&&!rt.accessSignature)auditAccess(state,life,rt);
    if(!rt.initializing)planFleetDuty(state,life);
    return life;
  }
  const fleetGovernment=fleet=>fleet.governmentId??1;
  const assignmentKey=fleet=>fleetGovernment(fleet)===1?'federationAssignment':'factionAssignment';
  const dutyKey=fleet=>fleetGovernment(fleet)===1?'federationDutyVersion':'factionDutyVersion';
  function fleetLedger(life,fleet,create=false){
    const fresh=()=>({version:fleet.version,assigned:0,commissioned:0,equipmentIssued:0,hullsIssued:{},pending:[]});
    if(fleetGovernment(fleet)===1)return create?life.federationFleet||=fresh():life.federationFleet;
    if(create){life.factionFleets||={version:1,governments:{}};return life.factionFleets.governments[fleetGovernment(fleet)]||=fresh();}
    return life.factionFleets?.governments?.[fleetGovernment(fleet)];
  }
  function commissionedFleet(state,ship){
    if(window.nativeFactionFleets)return window.nativeFactionFleets.forShip(state,ship);
    const fleet=window.nativeFederationFleet;return fleet?.has(ship.shipType)&&ship.federationDutyVersion===fleet.version?fleet:null;
  }
  function commissioningFleet(state,ship,life){
    const registry=window.nativeFactionFleets;
    if(!registry)return window.nativeFederationFleet;
    if(ship.federationAssignment)return registry.get(1);
    if(ship.factionAssignment)return registry.get(ship.factionAssignment.governmentId);
    const restricted=registry.rosters.find(fleet=>fleetLedger(life,fleet)?.recruits?.[ship.id]);
    return restricted||commissionedFleet(state,ship)||registry.forSystem(state,ship.operatingBase??ship.stationSystem??ship.system);
  }
  function planFleetDuty(state,life){
    if(!state.civilianTraffic.population)return;
    const registry=window.nativeFactionFleets,rt=runtime.get(state);
    if(registry&&rt.fleetRosterRegistry===registry&&rt.federationRoster===window.nativeFederationFleet)return;
    for(const fleet of registry?.rosters||[window.nativeFederationFleet].filter(Boolean))planFleetRoster(state,life,fleet);
    if(registry){rt.fleetRosterRegistry=registry;rt.federationRoster=window.nativeFederationFleet;}
  }
  function planFleetRoster(state,life,fleet){
    let ledger=fleetLedger(life,fleet);
    const security=!!window.nativeFactionFleets;
    if(ledger?.version===fleet.version&&ledger.rosterVersion===fleet.rosterVersion&&Array.isArray(ledger.pending)&&(!security||ledger.securityVersion===1))return;
    ledger=fleetLedger(life,fleet,true);const counts=new Map(),government=fleetGovernment(fleet),assignment=assignmentKey(fleet),duty=dutyKey(fleet);
    ledger.rosterVersion=fleet.rosterVersion;
    for(const type of ledger.pending)counts.set(type,(counts.get(type)||0)+1);
    for(const ship of state.civilianTraffic.ships){if(ship.playerOwned||ship.hull<=0||ship.phase==='destroyed')continue;
      if(government!==1&&!(ship[assignment]?.governmentId===government||ship[duty]===fleet.version&&Number(ship.ownerGovernmentId)===government))continue;
      const type=ship[assignment]?.type??ship.shipType;counts.set(type,(counts.get(type)||0)+1);}
    // Reserve classes, not busy crews. Whichever eligible crew completes its
    // real work first can take the next hull without touching paid agreements.
    for(const type of fleet.types){const quota=world.ships.find(ship=>ship.id===type).massClass>=5?1:2;let count=counts.get(type)||0;for(;count<quota;count++)ledger.pending.push(type);counts.set(type,count);}
    if(security){
      const bases=fleet.bases(state),patrolTypes=fleet.weighted.filter(type=>fleet.duty(type)==='patrol');
      const required=bases.reduce((sum,id)=>sum+window.nativeFactionFleets.defenderTarget(state,id),0)+Math.max(1,Math.floor(bases.length/3));
      let guards=fleet.types.filter(type=>fleet.duty(type)==='patrol').reduce((sum,type)=>sum+(counts.get(type)||0),0);
      // A class showcase quota can leave an older three-system Ferengi save
      // with only two Marauders. Queue enough existing-crew refits for station
      // watches plus travelling patrols, retaining every paid job and identity.
      while(bases.length&&patrolTypes.length&&guards<required){ledger.pending.push(patrolTypes[(government*7+guards)%patrolTypes.length]);guards++;}
      ledger.securityVersion=1;
    }
    // A prior roster may already have commissioned every Earth-owned crew.
    // Reserve surplus crews for later refit; their current work remains intact.
    const candidates=ledger.refitCandidates||={},available=new Map();
    for(const ship of state.civilianTraffic.ships)if(ship.hull>0&&ship.phase!=='destroyed')available.set(ship.shipType,(available.get(ship.shipType)||0)+1);
    let needed=Math.max(0,ledger.pending.length-Object.keys(candidates).length);
    for(const ship of state.civilianTraffic.ships){
      if(!needed)break;
      if(candidates[ship.id]||ship[assignment]||ship[duty]!==fleet.version||ship.regionalResident||ship.scriptedDemo||ship.lifeDemoName||Number(ship.ownerGovernmentId)!==government||!fleet.has(ship.shipType)||ship.hull<=0||ship.phase==='destroyed')continue;
      const quota=world.ships.find(type=>type.id===ship.shipType).massClass>=5?1:2;
      if(available.get(ship.shipType)<=quota)continue;
      candidates[ship.id]=fleet.rosterVersion;available.set(ship.shipType,available.get(ship.shipType)-1);needed--;
    }
    if(fleet.recruitTransferredResidents&&ledger.pending.length){
      // Independence can leave every local crew commissioned into the former
      // government. Reserve residents for normal berth refits after paid work;
      // retaining that old commission must not permanently prevent an Orion fleet.
      const recruits=ledger.recruits||={},bases=new Set(fleet.bases(state));
      const residents=state.civilianTraffic.ships.filter(ship=>bases.has(ship.operatingBase??ship.stationSystem??ship.system)&&
        !medical(ship)&&!ship.regionalResident&&!ship.scriptedDemo&&!ship.lifeDemoName&&!ship.federationAssignment&&!ship.factionAssignment&&
        ship.hull>0&&ship.phase!=='destroyed'&&!(Number(ship.ownerGovernmentId)===government&&ship[duty]===fleet.version));
      residents.sort((a,b)=>Number(!!commissionedFleet(state,a))-Number(!!commissionedFleet(state,b))||a.id-b.id);
      for(const ship of residents){if(Object.keys(recruits).length>=ledger.pending.length)break;recruits[ship.id]=fleet.rosterVersion;}
    }
    // Old civilian saves had no residents at Vex. Recruit existing crews for
    // these missing hulls; they finish work, refit at a real port and travel
    // there. No additional crew, cargo, money or instantaneous relocation.
    if(fleet.militaryOnly&&ledger.pending.length){
      const recruits=ledger.recruits||={},home=fleet.bases(state)[0],refuge=home!=null?access()?.nearestHome(state,home):null;
      const candidates=state.civilianTraffic.ships.filter(ship=>!medical(ship)&&!ship.regionalResident&&!ship.scriptedDemo&&!ship.lifeDemoName&&!ship.federationAssignment&&!ship.factionAssignment&&!ship.federationDutyVersion&&!ship.factionDutyVersion&&ship.hull>0&&ship.phase!=='destroyed'&&
        (ship.seedSystem===home||(ship.operatingBase??ship.stationSystem)===refuge)).sort((a,b)=>Number(b.seedSystem===home)-Number(a.seedSystem===home)||a.id-b.id);
      for(const ship of candidates){if(Object.keys(recruits).length>=ledger.pending.length)break;recruits[ship.id]=fleet.rosterVersion;}
    }
  }
  function commissionFleetHull(state,ship,at){
    if(!window.nativeFactionFleets&&!window.nativeFederationFleet)return false;
    if(medical(ship)||ship.regionalResident||ship.scriptedDemo||ship.lifeDemoName||ship.journey||ship.localLeg||ship.dockingMove||ship.combatInterruption||ship.cargo||ship.oreHold>0||ship.hull<stats(ship).hull*.8)return false;
    const life=initialize(state),fleet=commissioningFleet(state,ship,life);if(!fleet||!fleet.bases(state).length)return false;
    const ledger=fleetLedger(life,fleet),assignment=assignmentKey(fleet),duty=dutyKey(fleet),government=fleetGovernment(fleet),job=ship.task;
    if(ship[duty]===fleet.version&&Number(ship.ownerGovernmentId)===government&&!ledger?.refitCandidates?.[ship.id]||job?.status==='active'&&!['idle','selecting','completed','fleet-refit'].includes(job.phase)||life.reservations[job?.id])return false;
    if(!ship[assignment]){
      const base=ship.operatingBase??ship.stationSystem??ship.system;
      const based=fleet.bases(state).includes(base)&&(!!window.nativeFactionFleets||Number(ship.ownerGovernmentId)===1);
      if((!based&&!ledger?.recruits?.[ship.id])||!ledger?.pending.length)return false;
      const index=base===1&&window.nativeSolTraffic?ledger.pending.findIndex(type=>window.nativeSolTraffic.allows(type)):0;
      if(index<0)return false;
      ship[assignment]={version:fleet.version,type:ledger.pending.splice(index,1)[0],...(government!==1?{governmentId:government}:{})};ledger.assigned++;
    }
    const order=ship[assignment];if(!fleet.has(order.type)||(ship.operatingBase??ship.stationSystem??ship.system)===1&&window.nativeSolTraffic&&!window.nativeSolTraffic.allows(order.type))return false;
    const equipment=window.nativeShipEquipment,allowed=equipment.canChangeHull(state,order.type,{holder:ship});if(!allowed.ok)return false;
    if(!atBerth(state,ship)){
      task(state,ship,'reposition','Report to port for '+(fleet.label||'Federation')+' fleet duty',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},{fleetRefit:true},at);
      approachDock(state,ship,ship.port,at,'unloading');return true;
    }
    const before=Object.keys(ship.shipEquipment.instances).length,oldType=ship.shipType,old=stats(ship),hullFraction=ship.hull/old.hull,shieldFraction=old.shields>0?ship.shields/old.shields:0;
    const changed=equipment.changeHull(state,order.type,{holder:ship});if(!changed.ok)return false;
    const definition=stats(ship);window.nativeWeaponLoadout.refit(state,[...definition.defaultWeapons,...(definition.npcStartingEquipment?.ability||[])],{holder:ship});
    ship.hull=Math.min(definition.hull,definition.hull*hullFraction);ship.shields=Math.min(stats(ship).shields,stats(ship).shields*shieldFraction);ship.role=fleet.duty(ship.shipType);ship[duty]=order.version;
    ship.ownerGovernmentId=government;ship.npcRole=ship.role==='patrol'?'faction':'civilian';
    if(fleet.militaryOnly){const base=fleet.bases(state)[0];ship.operatingBase=ship.stationSystem=ship.homeSystem=base;ship.homeBase={system:base,port:0};}
    ship.previousHullType=oldType;ship.name=`${definition.name} ${String(ship.id+1).padStart(2,'0')}`;delete ship[assignment];
    if(job?.requirements?.fleetRefit){job.status='completed';job.phase='completed';job.completedAt=at;job.progress=1;}
    ledger.commissioned++;ledger.equipmentIssued+=Object.keys(ship.shipEquipment.instances).length-before;ledger.hullsIssued[ship.shipType]=(ledger.hullsIssued[ship.shipType]||0)+1;
    delete ledger.refitCandidates?.[ship.id];
    delete ledger.recruits?.[ship.id];
    event(state,ship,'commissioned','Crew commissioned into '+definition.name+'; previous owned equipment retained',at);
    docking().release(state,ship);schedule(state,ship,at+4);park(state,ship,at);indexMove(runtime.get(state),ship);return true;
  }
  function chooseFleetPatrol(state,ship,at){
    const fleet=commissionedFleet(state,ship);if(!fleet||ship.role!=='patrol')return false;
    const base=ship.operatingBase??ship.stationSystem??ship.system,from=anchor(ship.system);
    const bases=fleet.bases(state).filter(id=>permitted(state,ship,id)&&(!window.nativeSolTraffic?.resident(ship)||id===1)),routes=bases.filter(id=>id!==ship.system).sort((a,b)=>{const x=anchor(a),y=anchor(b);return Math.hypot(x.x-from.x,x.y-from.y)-Math.hypot(y.x-from.x,y.y-from.y);}).slice(0,3);
    const destination=ship.system!==base&&bases.includes(base)?base:routes[(ship.id+finite(ship.legs))%Math.max(1,routes.length)];
    const stationTarget=window.nativeFactionFleets?.defenderTarget(state,ship.system)||0;
    let defenders=0;
    if(stationTarget&&bases.includes(ship.system)){
      // Use the existing local membership, not a galaxy-wide census. Free
      // crews retain a station watch before surplus patrols depart between
      // systems; active response teams do not consume the reserve watch.
      const rt=runtime.get(state),physical=window.nativeSystemCatalog?.physicalId?.(ship.system)??ship.system;
      for(const id of rt.bySystem.get(ship.system)||[]){
        const other=rt.byId.get(id);
        if(!other||other.role!=='patrol'||Number(other.ownerGovernmentId)!==fleetGovernment(fleet)||other.journey||other.retaliationId||other.factionResponse||other.hull<=0||['disabled','destroyed','warp','arriving'].includes(other.phase))continue;
        if((window.nativeFactionDefence?.region(state,other)??other.system)!==physical)continue;
        if(other.hull<=stats(other).hull*.25||!window.nativeCivilianCombatAI.combatRange(state,other).range)continue;
        defenders++;if(defenders>stationTarget)break;
      }
    }
    if(destination==null||stationTarget&&bases.includes(ship.system)&&defenders<=stationTarget){
      if(!bases.includes(ship.system))return false;
      const center=docking().center(ship.system,ship.port),angle=(ship.id*.61803398875+finite(ship.patrolLegs)*.25)*Math.PI*2,radius=1000+(ship.id%4)*300;
      docking().release(state,ship);const job=task(state,ship,'reposition',(fleet.label||'Federation')+' territorial patrol',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},{fleetPatrol:true},at);
      job.completion='Reach the saved territorial patrol waypoint';
      localLeg(state,ship,{x:center.x+Math.cos(angle)*radius,y:center.y+Math.sin(angle)*radius},at,'fleet-patrol');return true;
    }
    docking().release(state,ship);
    task(state,ship,'reposition',(fleet.label||'Federation')+' patrol between '+system(ship.system).name+' and '+system(destination).name,{system:ship.system,port:ship.port},{system:destination,port:destination===1?3:0},{fleetPatrol:true},at);
    depart(state,ship,at);return true;
  }
  function miningVisit(state,ship){
    const job=ship.task;if(job?.kind!=='mining'||job.status!=='active')return false;
    if(['disabled','destroyed'].includes(ship.phase)||ship.hull<=0)return false;
    if(ship.journey)return job.phase==='transit'&&inhabited(state,ship.journey.destination);
    if(!['mining-flight','mining','collecting'].includes(job.phase))return false;
    const rock=rockById(job.requirements?.rockId,ship.system);
    if(!rock||access()?.blocked(rock.system??ship.system))return false;
    const claim=state.civilianTraffic.life.reservations[`rock:${rock.slotId}`];
    return claim?.owner===ship.id&&(job.phase==='collecting'?!!state.asteroidOreDrops?.[rock.slotId]:!state.minedAsteroids?.includes(rock.slotId)&&!state.destroyedAsteroids?.includes(rock.slotId));
  }
  function prepare(state){
    let job=cooperativeJobs.get(state);if(job)return job;
    const steps=(function*(){
      const pending=preparations.get(state)||initialize(state,true);
      if(pending?.next)yield* pending;
      const rt=runtime.get(state),life=state.civilianTraffic.life;
      if(access()&&!rt.accessSignature)yield* auditAccessSteps(state,life,rt);
      return initialize(state);
    })();
    job={running:false,next(){this.running=true;try{const result=steps.next();if(result.done)cooperativeJobs.delete(state);return result;}finally{this.running=false;}}};
    cooperativeJobs.set(state,job);return job;
  }
  function auditAccess(state,life,rt){const steps=auditAccessSteps(state,life,rt);while(!steps.next().done){}}
  function* auditAccessSteps(state,life,rt){
    const policy=access(),signature=policy.signature(state);if(rt.accessAuditing||rt.accessSignature===signature)return;
    rt.accessAuditing=true;rt.accessSignature=signature;life.civilianAccessVersion=1;
    life.config.connectedSystems=policy.markets(state);
    // Eligibility and chart positions do not change during this audit. Reuse
    // its refuge choice for crews in the same system, without a stale saved cache.
    const refuges=new Map();
    try{
      for(const ship of state.civilianTraffic.ships){
        yield;
        // Paid player fleet orders are military journeys, never civilian commerce.
        if(ship.playerOwned)continue;
        // Storm casualties are passive hulls, not residents or commerce. Keep
        // their physical Badlands position through access audits and reloads.
        if(ship.interstellarDistress?.region==='badlands'&&['disabled','destroyed'].includes(ship.phase)){
          const p=galaxyPosition(state,ship);
          if(window.nativeBadlands?.containsGlobal(p.x,p.y))continue;
        }
        // A claimed medical rescue may enter an empty or excluded system solely
        // to reach this casualty. It grants no residency, market or mining access.
        if(window.nativeShipRepairs?.claimed(state,ship)||medical(ship)&&ship.task?.status==='active'&&ship.task.requirements?.medicalReturn&&inhabited(state,ship.task.destination.system))continue;
        // Military residence is not civilian permission to trade or mine.
        // In particular, Borg patrols remain at Vex without opening a market.
        if(window.nativeFactionFleets?.militaryResidence(state,ship,ship.operatingBase)&&
          (inhabited(state,ship.system)||window.nativeFactionFleets.militaryResidence(state,ship))&&
          (!ship.journey||window.nativeFactionFleets.militaryResidence(state,ship,ship.journey.destination)))continue;
        if(!refuges.has(ship.system))refuges.set(ship.system,policy.nearestHome(state,ship.system));
        const safe=refuges.get(ship.system);if(!safe)continue;
        const base=inhabited(state,ship.operatingBase)?ship.operatingBase:inhabited(state,ship.stationSystem)?ship.stationSystem:safe;
        ship.operatingBase=base;
        if(!inhabited(state,ship.stationSystem))ship.stationSystem=base;
        if(!inhabited(state,ship.homeBase?.system))ship.homeBase={system:base,port:base===1?3:0};
        const job=ship.task,visit=miningVisit(state,ship),outboundMine=job?.kind==='mining'&&job.phase==='mining-transit'&&ship.journey&&!policy.blocked(ship.journey.destination)&&job.requirements.miningSystem===ship.journey.destination;
        // An old regional miner may still target a fabricated empty refinery.
        if(visit&&!inhabited(state,job.destination.system))job.destination={system:base,port:base===1?3:0};
        const invalidHere=policy.blocked(ship.system)||!inhabited(state,ship.system)&&!visit;
        const invalidTrip=ship.journey&&(policy.blocked(ship.journey.destination)||!inhabited(state,ship.journey.destination)&&!outboundMine);
        const invalidJob=job?.status==='active'&&job.kind!=='mining'&&(!inhabited(state,job.destination?.system)||!ship.cargo&&!inhabited(state,job.origin?.system));
        if(!invalidHere&&!invalidTrip&&!invalidJob)continue;
        const original=ship.system,phase=ship.phase;
        interrupt(state,ship,'Civilian access policy: prohibited destination or empty-system commerce');
        delete ship.journey;delete ship.destinationSystem;delete ship.needsDockRecovery;delete ship.dockRecoveryResumeAt;delete ship.miningRockSlot;
        delete ship.scriptedDemo;delete ship.disputeId;delete ship.retaliationId;
        if(invalidHere||invalidTrip){
          ship.system=safe;ship.port=safe===1?3:0;
          const point=docking().relocate(state,ship,safe,ship.port);if(!point)throw Error('No clear civilian refuge position available');
          Object.assign(ship,{x:point.x,y:point.y,speed:0});docking().parked(state,ship);
          ship.previousX=ship.x;ship.previousY=ship.y;indexMove(rt,ship,original);
          event(state,ship,'relocated',`Existing crew relocated from ${system(original)?.name} to ${system(safe)?.name}; cargo and credits retained`);
        }
        if(['disabled','destroyed'].includes(phase)){ship.phase=phase;ship.nextActionAt=null;}
        else schedule(state,ship,now(state)+.01);
      }
      // Tactical fixtures from old saves must not keep ships at forbidden worlds.
      state.civilianTraffic.disputes=state.civilianTraffic.disputes.filter(d=>!policy.blocked(d.system));
      state.civilianTraffic.retaliations=state.civilianTraffic.retaliations.filter(d=>!policy.blocked(d.system));
    }finally{rt.accessAuditing=false;}
  }
  function market(state,systemId,port=0){
    port=portFor(state,systemId,port);
    const life=initialize(state),id=key(systemId,port);let m=life.markets[id];
    if(!m){
      const specialty=systemId===1?(port===3?5:port===4?1:port===5?2:port===1?0:4):systemId%costs.length;
      m=life.markets[id]={id,system:systemId,port:systemId===1?port:0,credits:25000,stock:costs.map((_,g)=>g===specialty?120:12),reserved:costs.map(()=>0),incoming:costs.map(()=>0),fundsReserved:0,target:costs.map((_,g)=>g===specialty?30:60),specialty,lastEconomyAt:now(state)};
      life.economicLedger.initialMarketCredits+=m.credits;
      if(systemId!==1)for(let good=0;good<costs.length;good++)life.economicLedger.initialMarketGoods[good]+=m.stock[good];
    }
    m.incoming||=costs.map(()=>0);m.fundsReserved=finite(m.fundsReserved);
    if(minerals()&&m.regionalMarketVersion!==1){m.regionalMarketVersion=1;m.target[0]=Math.max(160,finite(m.target[0]));}
    if(window.nativeCivilianPopulation&&m.populationMarketVersion!==1){
      m.populationMarketVersion=1;m.populationScale=window.nativeCivilianPopulation.economyScale(systemId);
      m.target=m.target.map(value=>Math.min(9999,Math.ceil(value*m.populationScale)));
    }
    // Sol goods are the SAME inventory used by the player and existing tugs.
    if(systemId===1&&state.solEconomy?.ports?.[port]){m.stock=state.solEconomy.ports[port];state.solEconomy.stockReserved||={};state.solEconomy.stockReserved[port]=m.reserved;state.solEconomy.incomingReserved||={};state.solEconomy.incomingReserved[port]=m.incoming;}
    marketStates.set(m,state);return m;
  }
  const available=(m,g)=>Math.max(0,finite(m.stock[g])-finite(m.reserved[g]));
  const cargoTons=ship=>finite(ship.cargo?.tons)+finite(ship.oreHold);
  const capacity=ship=>Math.max(0,finite(stats(ship).cargo)-cargoTons(ship)-finite(ship.repairDeuranium)-(window.nativeShipEquipment?.storedCargoUsed?.(ship)||0));
  const oreGood=type=>minerals()?.goodForOre(type)??0;
  const medicalOre=ship=>medical(ship)&&ship.cargo?.oreType==='deuranium'&&ship.cargo.raw===true;
  const buyPrice=(m,g)=>costs[g];
  const sellPrice=(m,g,oreType)=>g===0&&minerals()?.ores[oreType]?minerals().orePrice(m.system,oreType):Math.ceil(costs[g]*(finite(m.stock[g])<m.target[g]?1.35:1));
  const availableFunds=m=>Math.max(0,finite(m.credits)-finite(m.fundsReserved));
  const demand=(m,g)=>{
    const tugs=m.system===1?marketStates.get(m)?.solEconomy?.freighters||[]:[];
    const companyIncoming=tugs.reduce((n,ship)=>n+(!['disabled','destroyed'].includes(ship.phase)&&ship.assignment?.to===m.port&&ship.assignment.good===g?finite(ship.assignment.tons):0),0);
    return Math.max(0,finite(m.target[g])-finite(m.stock[g])-finite(m.incoming?.[g])-companyIncoming);
  };
  // One atomic settlement for player retail and owned civilian freight. Quotes
  // are policy; this boundary owns the actual conserved inventory/credit transfer.
  function exchange(state,m,actor,{good,tons,payment,buy,player=false,free=false,capacity:room=0,reservationId,cargo,mineral,repairSupplies=false,shipment=null}){
    if(shipment&&(!player||buy||shipment.kind!=='interstellar'||!actor.localContracts?.includes(shipment)||shipment.good!==good||shipment.tons!==tons||shipment.pay!==payment||shipment.reservationId!==reservationId))return {ok:false,error:'Shipment unavailable.'};
    if(repairSupplies&&(player||!buy||good!==7))return {ok:false,error:'Invalid repair supply purchase.'};
    if(!player&&!inhabited(state,m.system))return {ok:false,error:'Civilians cannot trade at prohibited or uninhabited worlds.'};
    // Medical refining can leave real fractional freight and its already
    // funded fractional payment. Ordinary retail quotes still choose whole
    // lots; the common settlement must conserve the quantities actually owned.
    if(!Number.isInteger(good)||!costs[good]||!Number.isFinite(tons)||tons<=0||tons>Number.MAX_SAFE_INTEGER||!Number.isFinite(payment)||payment<0||payment>Number.MAX_SAFE_INTEGER)return {ok:false,error:'Invalid cargo transaction.'};
    const reservation=reservationId?initialize(state).reservations[reservationId]:null;
    if(reservationId&&(!reservation||reservation.owner!==(player?'player':actor.id)||reservation.good!==good||reservation.tons!==tons))return {ok:false,error:'Cargo contract no longer matches.'};
    const ownStock=reservation?.sourceReserved!==false&&reservation?.system===m.system&&reservation?.port===m.port?reservation.tons:0;
    const ownFunds=reservation?.destinationReserved&&reservation.destination.system===m.system&&reservation.destination.port===m.port?reservation.payment:0;
    const funded=ownFunds>0&&reservation.payment===payment;
    if(mineral&&(!player||buy||good!==oreGood(mineral)||!minerals()?.ores[mineral]))return {ok:false,error:'Invalid mineral refinery transaction.'};
    const creditKey=player?'latinum':'credits',balance=finite(actor[creditKey]),held=shipment?finite(shipment.tons):mineral?minerals().held(actor,mineral):player?finite(actor.solFreightHold?.[good]):actor.cargo?.good===good?finite(actor.cargo.tons):0;
    if(buy){
      if(available(m,good)+ownStock<tons)return {ok:false,error:'The port does not have that much unreserved cargo.'};
      if(room<tons)return {ok:false,error:'Your cargo hold is full.'};
      if(!free&&balance<payment)return {ok:false,error:'Not enough latinum.'};
    }else{
      if(held<tons)return {ok:false,error:'You do not have that much cargo aboard.'};
      if(!coversFunds(m.credits,payment,funded)||!coversFunds(availableFunds(m)+ownFunds,payment,funded))return {ok:false,error:'The port has insufficient unreserved purchasing funds.'};
      if(finite(m.stock[good])+finite(m.incoming[good])-(ownFunds?reservation.tons:0)+tons>9999)return {ok:false,error:'The port has insufficient unreserved storage space.'};
    }
    // All checks precede all mutations. A saved result contains only settled
    // balances; there is no pending callback or replayable payment to restore.
    m.stock[good]+=buy?-tons:tons;
    // The check above permits only bounded rounding dust. Preserve the accepted
    // payment and canonicalize its tiny negative subtraction to zero.
    m.credits=buy?m.credits+payment:Math.max(0,m.credits-payment);
    if(!free)actor[creditKey]=balance+(buy?-payment:payment);
    else state.solEconomy.flows.devPurchaseSubsidy=(state.solEconomy.flows.devPurchaseSubsidy||0)+payment;
    if(mineral){if(mineral==='dilithium')actor.dilithium=held-tons;else{actor.minerals||={};actor.minerals[mineral]=held-tons;}const ledger=initialize(state).economicLedger;ledger.playerMineralsRefined||={};ledger.playerMineralsRefined[mineral]=finite(ledger.playerMineralsRefined[mineral])+tons;}
    else if(shipment)actor.localContracts=actor.localContracts.filter(job=>job!==shipment);
    else if(player){actor.solFreightHold||={};actor.solFreightHold[good]=held+(buy?tons:-tons);}
    else if(repairSupplies){actor.repairDeuranium=finite(actor.repairDeuranium)+tons;actor.repairSupplySpent=finite(actor.repairSupplySpent)+payment;}
    else if(buy)actor.cargo={...cargo,good,tons,owner:actor.id,purchasedFor:payment,purchasedBy:actor.id};
    else if(held===tons)actor.cargo=null;else actor.cargo.tons-=tons;
    return {ok:true,payment,tons};
  }
  function buyPlayerFreightPermit(state,{fromSystem,fromPort,toSystem,toPort,good},save){
    const policy=window.nativeCargoPermits,freight=window.nativePlayerContracts,catalog=window.nativeSystemCatalog;
    fromSystem=Number(fromSystem);fromPort=Number(fromPort);toSystem=Number(toSystem);toPort=Number(toPort);good=Number(good);
    if(!policy||!freight?.endpoint(state,fromSystem,fromPort)||!freight.endpoint(state,toSystem,toPort)||!Number.isInteger(good)||!costs[good])return {ok:false,error:'Choose a valid freight permit at an inhabited port.'};
    if(!catalog.sameSystem(state.system,fromSystem)||catalog.currentId(state)!==fromPort||state.localCruise||state.arrivalApproach)return {ok:false,error:'Reach the loading port to request its freight paperwork.'};
    const clearance=policy.evaluate(state,{toSystem,toPort,good});
    if(clearance.allowed)return {ok:true,message:clearance.status==='valid'?'You already have a valid pass. No fee charged.':'This shipment already has clearance. No fee charged.'};
    const fee=clearance.fee;
    if(!(fee>0)||finite(state.latinum)<fee)return {ok:false,error:`This permit costs ${fee} latinum.`};
    const life=initialize(state),destination=market(state,toSystem,toPort),before={documents:state.cargoPermits,money:state.latinum,credits:destination.credits,fees:life.economicLedger.playerPermitFees};
    const document=policy.issue(state,clearance,{source:'purchased',fee});
    state.latinum=finite(state.latinum)-fee;destination.credits+=fee;
    life.economicLedger.playerPermitFees=finite(life.economicLedger.playerPermitFees)+fee;
    const rollback=()=>{if(before.documents===undefined)delete state.cargoPermits;else state.cargoPermits=before.documents;state.latinum=before.money;destination.credits=before.credits;life.economicLedger.playerPermitFees=before.fees;};
    try{const saved=save?.();if(saved?.ok===false){rollback();return {ok:false,error:saved.error||'The permit could not be saved. No fee charged.'};}}
    catch{rollback();return {ok:false,error:'The permit could not be saved. No fee charged.'};}
    return {ok:true,document,message:`${document.reference} issued by ${document.issuer}. ${fee} latinum paid. Valid for one delivery.`};
  }
  function playerFreightQuote(state,{fromSystem,fromPort,toSystem,toPort,good}) {
    const freight=window.nativePlayerContracts,catalog=window.nativeSystemCatalog;
    fromSystem=Number(fromSystem);fromPort=Number(fromPort);toSystem=Number(toSystem);toPort=Number(toPort);good=Number(good);
    if(!freight?.endpoint(state,fromSystem,fromPort)||!freight.endpoint(state,toSystem,toPort)||catalog.sameSystem(fromSystem,toSystem)||!Number.isInteger(good)||!costs[good])return {ok:false,error:'Choose two inhabited ports in different systems.'};
    const source=market(state,fromSystem,fromPort),destination=market(state,toSystem,toPort);
    const distance=freight.distance(fromSystem,fromPort,toSystem,toPort);
    if(!Number.isFinite(distance))return {ok:false,error:'This freight route has no charted flight distance.'};
    const rate=Math.max(1,Math.ceil(window.nativeSolEconomy.freightRate(good,distance)));
    const stock=Math.floor(available(source,good));
    const legacyIncoming=(state.localContracts||[]).reduce((n,job)=>n+(job.kind!=='interstellar'&&toSystem===1&&Number(job.to)===toPort&&Number(job.good)===good?finite(job.tons):0),0);
    const needed=Math.floor(Math.max(0,Math.min(demand(destination,good)-legacyIncoming,9999-finite(destination.stock[good])-finite(destination.incoming[good])-legacyIncoming)));
    const fundedTons=Math.floor(availableFunds(destination)/rate);
    const used=window.nativeShipEquipment?.cargoUsed(state)??Object.values(state.solFreightHold||{}).reduce((n,v)=>n+finite(v),0)+(state.localContracts||[]).reduce((n,job)=>n+finite(job.tons),0);
    const free=Math.max(0,Math.floor(finite(window.nativeShipDefinitions.forEntity(state).cargo)-used));
    const clearance=window.nativeCargoPermits?.evaluate(state,{toSystem,toPort,good})||{allowed:false,required:true,status:'required',fee:0,label:'Clearance service unavailable'};
    return {ok:true,available:stock,demand:needed,fundedTons,maxLoad:Math.max(0,Math.min(stock,needed,fundedTons,free)),distance,rate,clearance};
  }
  function loadPlayerFreight(state,options) {
    const catalog=window.nativeSystemCatalog;
    if(!catalog?.sameSystem(state.system,Number(options.fromSystem))||catalog.currentId(state)!==Number(options.fromPort)||state.localCruise||state.arrivalApproach)return {ok:false,error:'Reach the origin port to load cargo.'};
    const quote=playerFreightQuote(state,options),tons=Number(options.tons);
    if(!quote.ok)return quote;
    if(!Number.isSafeInteger(tons)||tons<1)return {ok:false,error:'Choose a positive whole number of tons.'};
    if((state.localContracts||[]).length>=2)return {ok:false,error:'Complete one of your two deliveries first.'};
    if(tons>quote.maxLoad)return {ok:false,error:'Available stock, destination demand, payment funds or hold space have changed.'};
    if(!quote.clearance.allowed)return {ok:false,error:quote.clearance.label+'. Obtain the paperwork before loading.'};
    const life=initialize(state),good=Number(options.good),source=market(state,Number(options.fromSystem),Number(options.fromPort)),destination=market(state,Number(options.toSystem),Number(options.toPort));
    const sequence=Math.max(finite(life.playerFreightSequence),...(state.localContracts||[]).map(job=>job.kind==='interstellar'?-Number(job.id):0))+1;
    const id=-sequence,pay=tons*quote.rate,reservationId=`player-freight:${sequence}`;
    const job={id,kind:'interstellar',contractVersion:1,pricingVersion:2,distance:quote.distance,rate:quote.rate,fromSystem:Number(options.fromSystem),from:Number(options.fromPort),toSystem:Number(options.toSystem),to:Number(options.toPort),good,tons,pay,reservationId};
    const authorized=window.nativeCargoPermits.authorize(state,job);if(!authorized.ok)return authorized;
    source.stock[good]-=tons;destination.incoming[good]+=tons;destination.fundsReserved+=pay;
    life.playerFreightSequence=sequence;
    life.reservations[reservationId]={version:2,owner:'player',system:source.system,port:source.port,good,tons,sourceReserved:false,destination:{system:destination.system,port:destination.port},destinationReserved:true,payment:pay,unitPrice:quote.rate};
    (state.localContracts||=[]).push(job);window.nativeCaptainContracts?.loadFreight?.(state,job);
    return {ok:true,job,message:`Loaded ${tons} t of ${window.nativeSolEconomy.goods[good]} for ${window.nativePlayerContracts.address(job).name}. Payment: ${pay} latinum.`};
  }
  function deliverPlayerFreight(state,id) {
    const life=initialize(state),job=state.localContracts?.find(job=>job.kind==='interstellar'&&Number(job.id)===Number(id));
    if(!job)return {ok:false,error:'Shipment unavailable.'};
    if(window.nativeCargoPermits&&!window.nativeCargoPermits.validShipment(job))return {ok:false,error:'The paperwork does not match this shipment.'};
    const catalog=window.nativeSystemCatalog;
    if(!catalog?.sameSystem(state.system,job.toSystem)||catalog.currentId(state)!==job.to||state.localCruise||state.arrivalApproach||!window.nativePlayerContracts.endpoint(state,job.toSystem,job.to))return {ok:false,error:'Reach the destination planet in the correct system to deliver this cargo.'};
    const reservation=life.reservations[job.reservationId],destination=market(state,job.toSystem,job.to);
    if(!reservation?.destinationReserved||reservation.owner!=='player'||reservation.payment!==job.pay||reservation.destination.system!==destination.system||reservation.destination.port!==destination.port)return {ok:false,error:'This shipment has no matching funded payment.'};
    const result=exchange(state,destination,state,{good:job.good,tons:job.tons,payment:job.pay,buy:false,player:true,reservationId:job.reservationId,shipment:job});
    if(!result.ok)return result;
    destination.incoming[job.good]=Math.max(0,destination.incoming[job.good]-job.tons);
    destination.fundsReserved=Math.max(0,destination.fundsReserved-job.pay);delete life.reservations[job.reservationId];
    window.nativeCargoPermits?.complete(state,job);
    const debtCredit=window.nativeCaptainContracts?.freightCredit?.(state,job)||0;
    return {...result,message:`Delivered ${job.tons} t to ${window.nativePlayerContracts.address(job).name}. ${job.pay-debtCredit} latinum received.${debtCredit?' Debt credited: '+debtCredit+' bars.':''}`};
  }
  function restorePlayerFreight(state,life,saved) {
    for(const job of state.localContracts||[]){
      if(job.kind!=='interstellar'||job.contractVersion!==1||!Number.isInteger(job.good)||!costs[job.good]||!Number.isSafeInteger(job.tons)||job.tons<1||!Number.isSafeInteger(job.pay)||job.pay<0||!Number.isInteger(job.toSystem))continue;
      const destination=market(state,job.toSystem,job.to),old=saved[job.reservationId];
      // Restore the agreed price before legacy unfunded NPC cargo can seek a buyer.
      if(availableFunds(destination)<job.pay||finite(destination.stock[job.good])+finite(destination.incoming[job.good])+job.tons>9999)continue;
      const reservation=old?.owner==='player'&&old.good===job.good&&old.tons===job.tons&&old.payment===job.pay?old:
        {version:2,owner:'player',system:job.fromSystem,port:portFor(state,job.fromSystem,job.from),good:job.good,tons:job.tons,payment:job.pay,unitPrice:job.pay/job.tons};
      life.reservations[job.reservationId]={...reservation,sourceReserved:false,destination:{system:destination.system,port:destination.port},destinationReserved:true};
      destination.incoming[job.good]+=job.tons;destination.fundsReserved+=job.pay;
    }
  }
  function release(state,ship,sourceOnly=false){
    const life=initialize(state),reservation=life.reservations[ship.task?.id];if(!reservation)return;
    if(reservation.sourceReserved!==false){const source=market(state,reservation.system,reservation.port);source.reserved[reservation.good]=Math.max(0,finite(source.reserved[reservation.good])-reservation.tons);reservation.sourceReserved=false;}
    if(sourceOnly)return;
    if(reservation.destinationReserved){const destination=market(state,reservation.destination.system,reservation.destination.port);destination.incoming[reservation.good]=Math.max(0,finite(destination.incoming[reservation.good])-reservation.tons);destination.fundsReserved=Math.max(0,finite(destination.fundsReserved)-reservation.payment);reservation.destinationReserved=false;}
    delete life.reservations[ship.task.id];
  }
  function reserveBuyer(state,ship,destination,at){
    if(!inhabited(state,destination.system))return false;
    const cargo=ship.cargo,job=ship.task;if(!cargo||cargo.tons<=0)return false;
    // An Olympic's own mined reserves need a real refinery berth, not a buyer
    // or treasury escrow. The material remains owned aboard throughout travel.
    if(medicalOre(ship)){job.destination={system:destination.system,port:destination.port};cargo.toSystem=destination.system;cargo.toPort=destination.port;return true;}
    const payment=cargo.tons*sellPrice(destination,cargo.good,cargo.oreType);
    if(demand(destination,cargo.good)<cargo.tons||availableFunds(destination)<payment)return false;
    release(state,ship);
    const reservation={version:2,owner:ship.id,system:job.origin.system,port:job.origin.port,good:cargo.good,tons:cargo.tons,sourceReserved:false,destination:{system:destination.system,port:destination.port},destinationReserved:true,payment,unitPrice:payment/cargo.tons};
    initialize(state).reservations[job.id]=reservation;destination.incoming[cargo.good]+=cargo.tons;destination.fundsReserved+=payment;
    job.agreement={version:1,unitBuyPrice:cargo.purchasedFor?cargo.purchasedFor/cargo.tons:0,unitSellPrice:reservation.unitPrice,payment,acceptedAt:at};
    job.destination={...reservation.destination};cargo.toSystem=destination.system;cargo.toPort=destination.port;return true;
  }
  function* migrateContracts(state,life,rt){
    // Reconstruct counters from saved contracts. This also repairs old saves whose
    // loading reservation was discarded while destination payment was unfunded.
    for(const m of Object.values(life.markets)){m.reserved=costs.map(()=>0);m.incoming=costs.map(()=>0);m.fundsReserved=0;marketStates.set(m,state);if(m.system===1&&state.solEconomy){state.solEconomy.stockReserved||={};state.solEconomy.stockReserved[m.port]=m.reserved;state.solEconomy.incomingReserved||={};state.solEconomy.incomingReserved[m.port]=m.incoming;}}
    const saved=life.reservations;life.reservations={};
    for(const [id,reservation] of Object.entries(saved))if(id.startsWith('rock:'))life.reservations[id]=reservation;
    // Restore every existing escrow before offering any uncontracted cargo a
    // buyer. Array order must not let a legacy delivery spend another ship's
    // already committed treasury after reload.
    for(const ship of rt.byId.values()){
      yield;
      const job=ship.task,old=saved[job?.id];if((job?.kind==='medical'||job?.requirements?.medicalReturn)||job?.status!=='active'||job.deliveredAt!==undefined||old?.version!==2||!old.destinationReserved)continue;
      if(!inhabited(state,old.destination.system)||old.sourceReserved!==false&&!inhabited(state,old.system))continue;
      old.port=portFor(state,old.system,old.port);old.destination.port=portFor(state,old.destination.system,old.destination.port);
      const destination=market(state,old.destination.system,old.destination.port);
      life.reservations[job.id]=old;if(old.sourceReserved!==false)market(state,old.system,old.port).reserved[old.good]+=old.tons;
      destination.incoming[old.good]+=old.tons;destination.fundsReserved+=old.payment;
    }
    restorePlayerFreight(state,life,saved);
    for(const ship of rt.byId.values()){
      yield;
      const job=ship.task;if((job?.kind==='medical'||job?.requirements?.medicalReturn)||job?.status!=='active'||job.deliveredAt!==undefined)continue;
      if(job.kind!=='mining'&&(!inhabited(state,job.destination?.system)||!ship.cargo&&!inhabited(state,job.origin?.system)))continue;
      if(ship.localLeg){const result=window.nativeShipMotion.sampleLeg({...ship},ship.localLeg,now(state));
        if(result.invalid){interrupt(state,ship,'invalid route');continue;}
        if(!Number.isFinite(ship.nextActionAt))schedule(state,ship,result.arrived?now(state):ship.localLeg.startedAt+ship.localLeg.duration);}
      if(job.origin)job.origin.port=portFor(state,job.origin.system,job.origin.port);
      if(job.destination)job.destination.port=portFor(state,job.destination.system,job.destination.port);
      if(!job.origin||!job.destination)continue;
      if(ship.cargo){ship.cargo.toPort=portFor(state,ship.cargo.toSystem??job.destination.system,ship.cargo.toPort);ship.cargo.fromPort=portFor(state,ship.cargo.fromSystem??job.origin.system,ship.cargo.fromPort);}
      if(medicalOre(ship))continue;
      const old=saved[job.id],good=ship.cargo?.good??job.requirements?.good,tons=ship.cargo?.tons??old?.tons??job.requirements?.tons;
      if(!Number.isInteger(good)||!costs[good]||!(tons>0)||(!ship.cargo&&!old))continue;
      const destination=market(state,job.destination.system,job.destination.port),source=ship.cargo?null:market(state,job.origin.system,job.origin.port);
      if(old?.version===2&&old.destinationReserved){
        // Already installed by the priority pass above.
      }else if(ship.cargo){
        if(!reserveBuyer(state,ship,destination,now(state))){
          job.recovery||={version:1,startedAt:now(state),deadlineAt:now(state)+life.config.paymentRecoverySeconds,attempts:0,reason:'Legacy delivery had no funded purchasing contract'};
          if(!ship.journey&&!ship.localLeg){job.phase='waiting-payment';schedule(state,ship,now(state));}
        }
      }else{
        const payment=tons*sellPrice(destination,good);
        if(available(source,good)>=tons&&demand(destination,good)>=tons&&availableFunds(destination)>=payment){
          const reservation={...old,version:2,sourceReserved:true,destination:{system:destination.system,port:destination.port},destinationReserved:true,payment,unitPrice:payment/tons};
          life.reservations[job.id]=reservation;source.reserved[good]+=tons;destination.incoming[good]+=tons;destination.fundsReserved+=payment;
          job.agreement={version:1,unitBuyPrice:job.requirements.credits/tons,unitSellPrice:payment/tons,payment,acceptedAt:now(state)};
        }else{job.status='failed';job.phase='interrupted';job.failureReason='Legacy unfunded contract cancelled before loading';ship.phase='docked';delete ship.localLeg;schedule(state,ship,now(state));}
      }
    }
    life.contractVersion=2;
    life.nextEconomyAt??=now(state)+life.config.economyInterval;
  }
  function task(state,ship,kind,reason,origin,destination,requirements={},at=now(state)){
    delete ship.travelResume;
    ship.task={id:`civilian:${ship.id}:${++ship.taskSequence}`,kind,status:'active',phase:'selecting',reason,origin,destination,requirements,createdAt:at,progress:0,
      completion:({mining:'Reserved asteroid entitlement is transferred to hold',repair:'Paid hull and shield service completes',idle:'Retry useful work after the scheduled rest',reposition:'Reach and dock at the saved destination'})[kind]||'Dock at destination and transfer the loaded goods once',failure:['destroyed','disabled','goods unavailable','insufficient credits']};
    event(state,ship,'task',reason,at,{taskId:ship.task.id});return ship.task;
  }
  function startDelivery(state,id,options={}){
    initialize(state);const ship=find(state,id);if(!ship||ship.journey||ship.dockingMove||cargoTons(ship)>0||['destroyed','disabled'].includes(ship.phase))return {ok:false,error:'Ship unavailable or carrying cargo.'};
    if(!Number.isFinite(ship.x)||!Number.isFinite(ship.y)){interrupt(state,ship,'invalid route');return {ok:false,error:'Invalid loading route.'};}
    const fromSystem=Number(options.fromSystem??ship.system),fromPort=portFor(state,fromSystem,Number(options.fromPort??(fromSystem===1?ship.port||3:0)));
    if(ship.system!==fromSystem)return {ok:false,error:'Ship is not at the loading system.'};
    const at=finite(options.at,now(state)),toSystem=Number(options.toSystem??initialize(state).config.connectedSystems.find(s=>s!==fromSystem)),good=Number(options.good??5);
    if(!Number.isInteger(good)||!costs[good]||!system(fromSystem)||!system(toSystem))return {ok:false,error:'Choose a valid commodity and market.'};
    if(!inhabited(state,fromSystem)||!inhabited(state,toSystem)||!permitted(state,ship,toSystem))return {ok:false,error:'Civilian freight requires permitted inhabited ports.'};
    const candidates=portsIn(state,toSystem).map(port=>market(state,toSystem,port));
    const chosen=options.toPort===undefined?candidates.filter(m=>m.system!==fromSystem||m.port!==fromPort).sort((a,b)=>Math.min(demand(b,good),availableFunds(b)/sellPrice(b,good))-Math.min(demand(a,good),availableFunds(a)/sellPrice(a,good)))[0]?.port:options.toPort;
    const toPort=portFor(state,toSystem,Number(chosen));
    if(!Number.isInteger(good)||!costs[good]||!system(fromSystem)||!system(toSystem)||fromSystem===toSystem&&fromPort===toPort)return {ok:false,error:'Choose a valid commodity and distinct market.'};
    const source=market(state,fromSystem,fromPort),destination=market(state,toSystem,toPort),unitBuyPrice=buyPrice(source,good),unitSellPrice=sellPrice(destination,good),tons=Math.floor(Math.min(finite(options.tons,8),capacity(ship),available(source,good),demand(destination,good),Math.floor(ship.credits/unitBuyPrice),Math.floor(availableFunds(destination)/unitSellPrice)));
    if(tons<=0)return {ok:false,error:'No affordable unreserved stock, purchasing funds or unmet demand.'};
    if(ship.task?.status==='active')release(state,ship);
    const job=task(state,ship,ship.playerOwned&&ship.fleetOrder?.mode==='cargo'?'fleet-cargo':ship.role==='trading'?'trade':'freight',options.reason||`${toSystem===1?window.nativeSolEconomy.names[toPort]:system(toSystem)?.name||toSystem} needs ${window.nativeSolEconomy.goods[good]}; available stock and payment verified`,{system:fromSystem,port:fromPort},{system:toSystem,port:toPort},{good,tons,credits:tons*buyPrice(source,good)},at);
    source.reserved[good]=finite(source.reserved[good])+tons;
    const payment=tons*unitSellPrice;destination.incoming[good]+=tons;destination.fundsReserved+=payment;
    job.agreement={version:1,unitBuyPrice,unitSellPrice,payment,acceptedAt:at};
    initialize(state).reservations[job.id]={version:2,system:fromSystem,port:fromPort,good,tons,owner:ship.id,sourceReserved:true,destination:{system:toSystem,port:toPort},destinationReserved:true,payment,unitPrice:unitSellPrice};
    approachDock(state,ship,fromPort,at,'loading');
    return {ok:true,shipId:ship.id,taskId:job.id,tons,good,origin:job.origin,destination:job.destination};
  }
  function chooseDelivery(state,ship,at,{autonomous=false}={}){
    if(!inhabited(state,ship.system))return {ok:false};
    const life=initialize(state),from=ship.system,port=portFor(state,from,ship.port);
    const allowed=new Set(life.config.connectedSystems),routes=minerals()?minerals().neighbors(from,6).filter(id=>allowed.has(id)):life.config.connectedSystems;
    const focus=autonomous?null:runtime.get(state)?.activityFocus,course=focus&&at<=focus.until?focus.route:null;
    const preferred=course?(from===course.from?course.to:from===course.to?course.from:null):null;
    const distant=[];
    if(window.nativeTravelCorridors?.enabled(state)&&ship.id%5===0){const markets=life.config.connectedSystems.filter(id=>id!==from&&inhabited(state,id)),start=(Math.floor(ship.id/5)+finite(ship.legs)*7)%Math.max(1,markets.length);for(let i=0;i<4&&i<markets.length;i++)distant.push(markets[(start+i*11)%markets.length]);}
    const activity=focus&&at<=focus.until&&at>=(ship.nextActivityAt||0)&&activityRoom(state,'trade');
    const connected=[...new Set([from,...routes,...distant,...(preferred?[preferred]:[]),...(activity?focus.homes:[]),ship.operatingBase??ship.homeBase.system])],corridors=window.nativeTravelCorridors,offers=new Map();let best=null,localOffer=null;
    for(const sourcePort of autonomous?portsIn(state,from,ship):[port]){
      const source=market(state,from,sourcePort);
      for(const to of connected){if(!system(to)||!inhabited(state,to))continue;
        for(const toPort of portsIn(state,to,ship)){
          if(to===from&&toPort===sourcePort)continue;
          const destination=market(state,to,toPort),a=docking().center(from,sourcePort),b=docking().center(to,toPort);
          const distance=Math.hypot(anchor(to).x+b.x-anchor(from).x-a.x,anchor(to).y+b.y-anchor(from).y-a.y);
          const crossing=activity?activityTradeScore(state,ship,from,to,port,toPort,at):null;
          for(let good=0;good<costs.length;good++){
            if(autonomous&&sellPrice(destination,good)<=buyPrice(source,good))continue;
            const tons=Math.floor(Math.min(16,capacity(ship),available(source,good),demand(destination,good),ship.credits/buyPrice(source,good),availableFunds(destination)/sellPrice(destination,good)));
            if(tons<=0)continue;
            const baseDistance=minerals()?minerals().distance(to,ship.operatingBase??from)*1000:0;
            const score=tons*(sellPrice(destination,good)-buyPrice(source,good)+2)/(1+distance/(minerals()?25000:100000))/(1+baseDistance/80000);
            if(!best||score>best.score)best={fromPort:sourcePort,to,toPort,good,tons,score};
            if(crossing&&sellPrice(destination,good)>buyPrice(source,good)&&(!localOffer||crossing.score*score>localOffer.crossing.score*localOffer.score))localOffer={fromPort:sourcePort,to,toPort,good,tons,score,crossing};
            if(corridors?.enabled(state)&&to!==from&&(corridors.linked(from,to)||to===preferred||distant.includes(to))&&sellPrice(destination,good)>=buyPrice(source,good)&&(!offers.has(to)||score>offers.get(to).score))offers.set(to,{fromPort:sourcePort,to,toPort,good,tons,score});
          }
        }
      }
    }
    // Give two rotating thirds of free trading crews a viable interstellar run.
    // Existing funded work is never rerouted and an unfunded lane offers no job.
    if(offers.size&&(corridors?.enabled(state)?(ship.id+finite(ship.legs))%3!==0:(ship.id+finite(ship.legs))%3===1)){const choices=[...offers.values()].sort((a,b)=>a.to-b.to);best=offers.get(preferred)||choices[(Math.floor(ship.id/3)+finite(ship.legs))%choices.length];}
    if(localOffer)best=localOffer;
    const chosenAt=localOffer?Math.max(at,now(state)):at,result=best?startDelivery(state,ship.id,{fromSystem:from,fromPort:best.fromPort,toSystem:best.to,toPort:best.toPort,good:best.good,tons:best.tons,at:chosenAt}):{ok:false};
    if(result.ok&&best===localOffer){rememberActivity(state,ship,'trade',localOffer.crossing,chosenAt);if(localOffer.crossing.departureAt>chosenAt)ship.task.requirements.departureAt=localOffer.crossing.departureAt;}return result;
  }
  function observeCourse(state,from,to){
    if(!window.nativeTravelCorridors?.enabled(state))return false;
    const life=initialize(state),at=now(state),current=life.corridorInterest;
    from=Number(from);to=Number(to);
    if(!to||to===from||!inhabited(state,to)||!inhabited(state,from)){
      if(current)delete life.corridorInterest;return false;
    }
    if(current?.from===from&&current.to===to&&current.until>at+30)return true;
    window.nativeTravelCorridors.ensureLane(from,to,state);
    life.corridorInterest={version:1,from,to,until:at+90};return true;
  }
  function localLeg(state,ship,goal,at,phase,retainOnFailure=false){
    delete ship.navigationRequest;runtime.get(state)?.navigation?.delete(ship);
    delete ship.trafficControl;
    const profile=movementProfile(state,ship);
    const motion=window.nativeShipMotion,descriptor=window.nativeShipDefinitions.describe(state,ship,{category:'civilian'}),padding=motion.shipRadius(descriptor)+24;
    const bodies=motion.navigationObstacles(state,ship.system,ship,goal,padding);
    if(phase==='fleet-follow'&&ship.fleetOrder?.mode==='follow'){
      const player=playerPosition(state),offset=160+(ship.id%5)*65;
      if(!motion.clearSegment(goal,goal,bodies,padding)){
        const candidates=[];
        for(const radius of [offset,offset+180,offset+420])for(let i=0;i<16;i++){
          const angle=i*Math.PI/8,p={x:player.x+Math.cos(angle)*radius,y:player.y+Math.sin(angle)*radius};
          if(motion.clearSegment(p,p,bodies,padding))candidates.push(p);
        }
        candidates.sort((a,b)=>Math.hypot(a.x-goal.x,a.y-goal.y)-Math.hypot(b.x-goal.x,b.y-goal.y)||Math.hypot(a.x-ship.x,a.y-ship.y)-Math.hypot(b.x-ship.x,b.y-ship.y));
        if(candidates.length)goal=candidates[0];
      }
      ship.fleetOrder.followOffset={x:goal.x-player.x,y:goal.y-player.y};
    }
    // A displaced resource can put its old approach offset inside a planet's
    // clearance zone. Keep the claim and choose a reachable mining stand-off.
    if(phase==='mining-flight'&&!motion.clearSegment(goal,goal,bodies,padding)){
      const rock=rockById(ship.task?.requirements?.rockId,ship.system),candidates=[];
      if(rock)for(const radius of [130,210,275])for(let i=0;i<24;i++){
        const angle=i*Math.PI/12,p={x:rock.x+Math.cos(angle)*radius,y:rock.y+Math.sin(angle)*radius};
        if(motion.clearSegment(p,p,bodies,padding))candidates.push(p);
      }
      candidates.sort((a,b)=>Math.hypot(a.x-goal.x,a.y-goal.y)-Math.hypot(b.x-goal.x,b.y-goal.y));
      if(candidates.length)goal=candidates[0];
    }
    const rt=runtime.get(state);
    if(rt?.interactive&&window.nativeSimulationFrame?.current(state)&&bodies.length>12&&!motion.clearSegment(ship,goal,bodies,padding)){
      const origin=anchor(ship.system);ship.navigationRequest={version:1,taskId:ship.task.id,phase,retainOnFailure,goal:{x:goal.x+origin.x,y:goal.y+origin.y},requestedAt:at};
      delete ship.localLeg;motion.stop(ship,{preserveImpulse:true});ship.phase='holding';if(phase!=='parking')ship.task.phase=phase;schedule(state,ship,now(state)+1/60);return true;
    }
    return finishLocalLeg(state,ship,goal,at,phase,retainOnFailure,motion.obstaclePoints(ship,goal,bodies,padding),profile);
  }
  function finishLocalLeg(state,ship,goal,at,phase,retainOnFailure,points,profile){
    const motion=window.nativeShipMotion;
    const leg=points===null?{valid:false}:points.length?motion.routeLeg(ship,goal,points,profile,at):motion.planLeg(ship,goal,profile,at);
    if(leg.valid===false){
      if(retainOnFailure)return false;
      interrupt(state,ship,'invalid route',at);
      // A miner whose approach is blocked still owns a real return journey;
      // it must not become an idle resident of an uninhabited asteroid field.
      if(!inhabited(state,ship.system))returnToBase(state,ship,ship.operatingBase,at);
      return false;
    }
    ship.localLeg=leg;
    ship.phase=phase==='mining-flight'?'mining-flight':'cruise';
    ship.goalX=goal.x;ship.goalY=goal.y;if(phase!=='parking')ship.task.phase=phase;schedule(state,ship,phase==='faction-response'?Math.min(at+.5,at+ship.localLeg.duration):at+ship.localLeg.duration);
    return true;
  }
  function advanceNavigation(state,ship,at){
    const request=ship.navigationRequest,rt=runtime.get(state),motion=window.nativeShipMotion,origin=anchor(ship.system),goal={x:request.goal.x-origin.x,y:request.goal.y-origin.y},revision=window.nativeShipDefinitions.revision?.()||0;
    rt.navigation||=new Map();let entry=rt.navigation.get(ship);
    if(!entry||entry.system!==ship.system||entry.type!==ship.shipType||entry.revision!==revision||Math.hypot(entry.x-ship.x,entry.y-ship.y)>.01){
      const padding=motion.shipRadius(window.nativeShipDefinitions.describe(state,ship,{category:'civilian'}))+24,bodies=motion.navigationObstacles(state,ship.system,ship,goal,padding);
      entry={system:ship.system,type:ship.shipType,revision,x:ship.x,y:ship.y,padding,search:motion.obstacleSearch(ship,goal,bodies,padding)};rt.navigation.set(ship,entry);
    }
    const started=performance.now();let result;
    do{result=entry.search.next();}while(!result.done&&(!rt.interactive||!window.nativeSimulationFrame?.current(state)||performance.now()-started<1));
    if(!result.done){schedule(state,ship,now(state)+1/60);return;}
    if(result.value){const bodies=motion.navigationObstacles(state,ship.system,ship,goal,entry.padding);let from=ship;
      for(const to of [...result.value,goal]){if(!motion.clearSegment(from,to,bodies,entry.padding)){rt.navigation.delete(ship);schedule(state,ship,now(state)+1/60);return;}from=to;}
    }
    delete ship.navigationRequest;rt.navigation.delete(ship);
    if(!finishLocalLeg(state,ship,goal,at,request.phase,request.retainOnFailure,result.value,movementProfile(state,ship))&&request.retainOnFailure){
      if(ship.playerOwned){ship.task.phase='fleet-blocked';ship.phase='holding';schedule(state,ship,Math.max(at,now(state))+1);}
      else {ship.task.phase='local-transit';ship.phase='cruise';resumeJourney(state,ship,at);}
    }
  }
  function journeySpeed(state,ship){const config=initializeConfig(state),definition=stats(ship);return config.warpUnitsPerSecond*Math.max(.5,finite(definition.warp,finite(definition.warpSpeed,1)))/config.warpGameplayScale;}
  function movementProfile(state,ship){const definition=stats(ship),configured=definition.profile?.movement??definition.movement;return typeof configured==='function'?configured(state,ship,definition):configured||window.nativeShipMotion.profiles.civilian(definition);}
  // Activity planning selects ordinary future work. Assigned jobs retain their
  // original place/departure after a course change, pause or reload.
  function activityOpenSpace(focus,point){return !focus.systems.some(row=>Math.hypot((point.x-row.x)/row.rx,(point.y-row.y)/row.ry)<=1);}
  function activityWindow(state,point,at=now(state)){
    const focus=runtime.get(state)?.activityFocus;if(!focus||at>focus.until)return null;
    const region=window.nativeManualFlight.regionAtPoint(state,point);if(region.system!=null&&access()?.blocked(region.system))return null;
    const dx=point.x-focus.x,dy=point.y-focus.y,along=dx*focus.ux+dy*focus.uy,lateral=Math.abs(dx*focus.uy-dy*focus.ux),seconds=along/focus.speed;
    return seconds>=focus.minSeconds&&seconds<=focus.maxSeconds&&lateral<=450&&activityOpenSpace(focus,point)?{...point,at:focus.at+seconds,lateral}:null;
  }
  function activityRoom(state,kind){const value=state.civilianTraffic.life.activity;return !!value&&value.assignments.filter(a=>a.kind===kind).length<(kind==='mining'?6:Math.max(0,10-(value.forecastTravellers||0)));}
  function rememberActivity(state,ship,kind,point,at){
    const value=initialize(state).activity;if(!value)return;
    const assignment={ship:ship.id,task:ship.task.id,kind,...(point.site?{site:point.site}:{}),point:{x:point.x,y:point.y},plannedAt:at,expiresAt:(point.at||at+120)+25};
    ship.task.requirements.activity={version:1,...assignment};value.assignments.push(assignment);value.assigned[kind]++;
    ship.nextActivityAt=at+120;delete ship.activityOfferUntil;
  }
  function activityTradeScore(state,ship,from,to,port,toPort,at){
    const focus=runtime.get(state)?.activityFocus;if(!focus||!activityRoom(state,'trade')||from===to)return null;
    const a=anchor(from),b=anchor(to),p=docking().center(from,port),q=docking().center(to,toPort),x=a.x+p.x,y=a.y+p.y,dx=b.x+q.x-x,dy=b.y+q.y-y,length=Math.hypot(dx,dy);if(length<1)return null;
    const speed=journeySpeed(state,ship),delay=initializeConfig(state).handlingSeconds+Math.hypot(ship.x-p.x,ship.y-p.y)/Math.max(30,stats(ship).movement?.maxSpeed||100);
    if(delay+length/speed<8)return null;
    const vx=dx/length*speed,vy=dy/length*speed,rx=x-focus.x-vx*delay,ry=y-focus.y-vy*delay,rvx=vx-focus.ux*focus.speed,rvy=vy-focus.uy*focus.speed;
    const earliest=Math.max(focus.minSeconds,delay),latest=Math.min(focus.maxSeconds,delay+length/speed);if(earliest>latest)return null;
    const seconds=clamp(-(rx*rvx+ry*rvy)/Math.max(1,rvx*rvx+rvy*rvy),earliest,latest),distance=Math.hypot(rx+rvx*seconds,ry+rvy*seconds);
    const point={x:focus.x+focus.ux*focus.speed*seconds,y:focus.y+focus.uy*focus.speed*seconds};
    let best=distance<900&&activityOpenSpace(focus,point)?{...point,score:1/(1+distance/350),at:at+seconds}:null;
    // New work can keep a fixed departure window. Fast warp traders otherwise
    // pass the departure planet before the slower manual ship reaches space.
    for(const when of [35,55,75,95,115]){
      if(when<focus.minSeconds||when>focus.maxSeconds)continue;
      const px=focus.x+focus.ux*focus.speed*when,py=focus.y+focus.uy*focus.speed*when,t=clamp(((px-x)*dx+(py-y)*dy)/(length*length),0,1),candidate={x:x+dx*t,y:y+dy*t},gap=Math.hypot(candidate.x-px,candidate.y-py),departureAt=at+when-t*length/speed;
      if(gap>=900||departureAt<at+delay+12||!activityOpenSpace(focus,candidate))continue;
      const score=1/(1+gap/350)/(1+when/180);if(!best||score>best.score)best={...candidate,score,at:at+when,departureAt};
    }
    return best;
  }
  function advanceActivity(state,life,rt,at){
    if(!window.nativeTravelCorridors?.enabled(state)||state.landed||access()?.blocked(state.system)||window.nativeSimulation.blocked()||window.nativeGalaxyMap?.isOpen||window.nativeGalaxyOverview?.active||window.nativeShipInventory?.active||window.nativeSystemHub?.active||window.nativePlanetEncounter?.active){rt.activityFocus=null;return;}
    const previous=life.activity;if(previous&&at<previous.nextAt)return;
    const point=window.nativeManualFlight.position(state),speed=Math.hypot(finite(state.vx),finite(state.vy));
    if(!point||speed<5){rt.activityFocus=null;rt.activityCourse=null;return;}
    let ux=state.vx/speed,uy=state.vy/speed;
    // Smooth minor steering corrections from measured movement alone. A real
    // turn takes effect immediately, regardless of the navigation selection.
    const previousCourse=rt.activityCourse;
    if(previousCourse&&at-previousCourse.at<=6&&ux*previousCourse.ux+uy*previousCourse.uy>.94){ux=(ux+previousCourse.ux)/2;uy=(uy+previousCourse.uy)/2;const length=Math.hypot(ux,uy);ux/=length;uy/=length;}
    rt.activityCourse={ux,uy,at};const projectedSpeed=speed;
    const value=life.activity||={version:1,nextAt:0,cursor:0,passes:0,assigned:{mining:0,trade:0},assignments:[]};value.nextAt=at+2;value.passes++;
    value.assignments=value.assignments.filter(a=>{const e=rt.byId.get(a.ship);return e?.task?.id===a.task&&e.task.status==='active'&&e.hull>0&&at<a.expiresAt&&(a.kind!=='mining'||e.task.minedAt===undefined);});
    const middle={x:point.x+ux*projectedSpeed*60,y:point.y+uy*projectedSpeed*60};
    const markets=life.config.connectedSystems.filter(id=>inhabited(state,id)).map(id=>{const p=anchor(id),dx=p.x-point.x,dy=p.y-point.y;return {id,distance:Math.hypot(dx,dy),futureDistance:Math.hypot(p.x-middle.x,p.y-middle.y),along:dx*ux+dy*uy,lateral:Math.abs(dx*uy-dy*ux)};});
    const nearest=[...markets].sort((a,b)=>a.distance-b.distance||a.id-b.id),ahead=markets.filter(p=>p.along>3000&&p.lateral<Math.max(5000,p.along*.4)).sort((a,b)=>a.along+a.lateral*3-b.along-b.lateral*3||a.id-b.id)[0];
    const route=ahead&&nearest[0]?.id!==ahead.id?{from:nearest[0].id,to:ahead.id}:null;
    const homes=[...new Set([...(route?[route.from,route.to]:[]),...nearest.slice(0,2).map(p=>p.id),...markets.sort((a,b)=>a.futureDistance-b.futureDistance||a.id-b.id).slice(0,4).map(p=>p.id)])].slice(0,6);
    const end={x:point.x+ux*projectedSpeed*120,y:point.y+uy*projectedSpeed*120},systems=window.nativeManualFlight.boundaries().filter(row=>row.x+row.rx>=Math.min(point.x,end.x)-1300&&row.x-row.rx<=Math.max(point.x,end.x)+1300&&row.y+row.ry>=Math.min(point.y,end.y)-1300&&row.y-row.ry<=Math.max(point.y,end.y)+1300);
    let minSeconds=8;
    for(const row of systems){const x=(point.x-row.x)/row.rx,y=(point.y-row.y)/row.ry,c=x*x+y*y-1;if(c>=0)continue;const vx=ux*projectedSpeed/row.rx,vy=uy*projectedSpeed/row.ry,a=vx*vx+vy*vy,b=2*(x*vx+y*vy);minSeconds=Math.max(minSeconds,(-b+Math.sqrt(b*b-4*a*c))/(2*a)+1);}
    rt.activityFocus={...point,ux,uy,speed:projectedSpeed,at,until:at+4,minSeconds,maxSeconds:120,route,homes,systems,rocks:[]};
    const expected={x:point.x+ux*projectedSpeed*40,y:point.y+uy*projectedSpeed*40};let forecast=0;
    for(const ship of queryTransits(state,{minX:expected.x-2500,minY:expected.y-2500,maxX:expected.x+2500,maxY:expected.y+2500}).slice(0,32)){
      if(!ship.journey)continue;const predicted=journeySample(ship.journey,at+40);if(Math.hypot(predicted.x-expected.x,predicted.y-expected.y)<1800)forecast++;
    }
    value.forecastTravellers=forecast;
    // Only six local geometry queries ahead of the actual ship; no artwork or
    // speculative physics. Resource claims are still created by chooseMining.
    const origin=anchor(state.system),seen=new Set();
    for(const seconds of activityRoom(state,'mining')?[15,35,55,75,95,115]:[]){
      const x=point.x+ux*projectedSpeed*seconds-origin.x,y=point.y+uy*projectedSpeed*seconds-origin.y;
      for(const rock of window.nativeSolAsteroids.queryBounds(state.system,{minX:x-1400,minY:y-1400,maxX:x+1400,maxY:y+1400})){
        if(!rock.corridor||seen.has(rock.slotId))continue;seen.add(rock.slotId);
        const target=activityWindow(state,{x:rock.x+origin.x,y:rock.y+origin.y},at);if(target)rt.activityFocus.rocks.push({id:rock.slotId,...target,site:rock.site,sector:!!rock.sector});
      }
    }
    rt.activityFocus.rocks.sort((a,b)=>Number(a.sector)-Number(b.sector)||a.at-b.at||a.lateral-b.lateral);rt.activityFocus.rocks.length=Math.min(64,rt.activityFocus.rocks.length);
    const area=window.nativeShipDetail.bounds(state),local=window.nativeShipSystems.query(state,{...area,categories:['civilian']}).bystanders.filter(t=>t.entity.hull>0),nearby=local.length;
    value.current={ships:nearby,mining:local.filter(t=>['mining','collecting'].includes(t.entity.phase)).length,fighting:local.filter(t=>t.entity.disputeId||t.entity.retaliationId).length,disabled:local.filter(t=>t.entity.phase==='disabled').length,medical:local.filter(t=>t.entity.task?.kind==='medical').length};
    // Residents around the departure planet do not fill the future corridor.
    // Forecast traffic and the assignment caps bound new jobs along that route.
    value.nearby=nearby;if(!activityRoom(state,'mining')&&!activityRoom(state,'trade'))return;
    const groups=homes.map(id=>members(state,id));let total=groups.reduce((n,a)=>n+a.length,0),woken=0,examined=0;
    for(;examined<Math.min(48,total)&&woken<3;examined++){
      let index=(value.cursor+examined)%total,ship;for(const group of groups){if(index<group.length){ship=group[index];break;}index-=group.length;}
      // Explicit fleet orders keep their place in the event queue during warp
      // catch-up. Ambient offers must not keep invalidating that saved action.
      if(!ship||ship.playerOwned||medical(ship)||ship.role==='patrol'||ship.hull<=0||ship.journey||ship.travelResume||ship.localLeg||ship.dockingMove||ship.combatInterruption||ship.disputeId||ship.retaliationId||ship.scriptedDemo||cargoTons(ship)>0||ship.oreHold>0||at<(ship.nextActivityAt||0)||!['docked','holding'].includes(ship.phase))continue;
      const job=ship.task;if(job?.status==='active'&&!['idle','completed'].includes(job.phase))continue;
      ship.activityOfferUntil=at+6;schedule(state,ship,at+.01);woken++;
    }
    value.cursor=total?(value.cursor+examined)%total:0;
    window.nativeSimulationFrame?.count(state,'activityPlanningPasses');window.nativeSimulationFrame?.count(state,'activityCrewChecks',examined);
  }
  function arriveLeg(state,ship,at){const result=window.nativeShipMotion.sampleLeg(ship,ship.localLeg,at);if(result.invalid){interrupt(state,ship,'invalid route',at);return false;}if(!result.arrived){schedule(state,ship,Math.max(at+.001,ship.localLeg.startedAt+ship.localLeg.duration));return false;}return true;}
  function createJourney(state,ship,destination,at,durationOverride){
    const config=initializeConfig(state),origin=ship.system,a=anchor(origin),b=anchor(destination),from={x:ship.x,y:ship.y};
    const miningTrip=ship.task?.kind==='mining'&&ship.task.requirements?.miningSystem===destination&&ship.task.minedAt===undefined;
    const rock=miningTrip?rockById(ship.task.requirements.rockId,destination):null;
    const rescue=window.nativeShipRepairs?.claimed(state,ship);
    const approach=rescue?window.nativeShipRepairs.rendezvous(state,rescue,ship):rock?{x:rock.x+110,y:rock.y+40}:docking().center(destination,ship.task?.destination?.port??ship.cargo?.toPort??(destination===1?3:0)),direction=Math.atan2(b.y-a.y,b.x-a.x);
    const to=rock?approach:{x:approach.x-Math.cos(direction)*1400,y:approach.y-Math.sin(direction)*1400};
    const galaxyFrom={x:a.x+from.x,y:a.y+from.y},galaxyTo={x:b.x+to.x,y:b.y+to.y},paths=window.nativeTravelCorridors,waypoints=paths?.enabled(state)?paths.waypoints(origin,destination,galaxyFrom,galaxyTo,state):null,distance=waypoints?pathDistance(waypoints):Math.hypot(galaxyTo.x-galaxyFrom.x,galaxyTo.y-galaxyFrom.y);
    const speed=journeySpeed(state,ship);
    const duration=durationOverride??Math.max(config.minJourneySeconds,distance/speed);
    ship.journey={version:1,origin,destination,route:[origin,destination],departedAt:at,duration,arrivalAt:at+duration,progress:0,from,to,galaxyFrom,galaxyTo,...(waypoints?{waypoints}:{}),distance,speed,elapsedDays:duration/config.secondsPerDay};
    ship.destinationSystem=destination;ship.phase='warp';window.nativeShipMotion.stop(ship);ship.warpDuration=duration;ship.timer=duration;
    return ship.journey;
  }
  // Migration may create a journey before initialize has finished its index.
  function initializeConfig(state){return state.civilianTraffic.life?.config||DEFAULTS;}
  function depart(state,ship,at){
    if(!permitted(state,ship,ship.task.destination.system)){interrupt(state,ship,'Destination restricted to the Sol local fleet',at);choose(state,ship,at);return;}
    const departure=ship.task.requirements?.activity?.kind==='trade'&&ship.task.requirements.departureAt;
    if(ship.cargo&&ship.task.deliveredAt===undefined&&departure>at+1e-7){ship.task.phase='loaded';ship.phase='docked';schedule(state,ship,departure);park(state,ship,at);return;}
    docking().release(state,ship);delete ship.dockIntent;delete ship.dockingMove;
    if(ship.task.destination.system===ship.system){approachDock(state,ship,ship.task.destination.port,at,'unloading');return;}
    const journey=createJourney(state,ship,ship.task.destination.system,at);ship.task.phase='transit';schedule(state,ship,journey.arrivalAt);
    event(state,ship,'departure',`Departed ${system(journey.origin)?.name} for ${system(journey.destination)?.name}`,at);
  }
  function load(state,ship,at){
    if(!atBerth(state,ship)){approachDock(state,ship,ship.task.origin.port,at,'loading');return;}
    window.nativeShipRepairs?.restock(state,ship);
    const job=ship.task,reservation=initialize(state).reservations[job.id],source=market(state,job.origin.system,job.origin.port);
    if(!reservation||finite(source.stock[reservation.good])<reservation.tons||ship.credits<job.requirements.credits||capacity(ship)<reservation.tons){interrupt(state,ship,'goods unavailable',at);return;}
    const settled=exchange(state,source,ship,{good:reservation.good,tons:reservation.tons,payment:job.requirements.credits,buy:true,capacity:capacity(ship),reservationId:job.id,
      cargo:{fromSystem:job.origin.system,fromPort:job.origin.port,toSystem:job.destination.system,toPort:job.destination.port,transactionId:`load:${job.id}`}});
    if(!settled.ok){interrupt(state,ship,settled.error,at);return;}
    release(state,ship,true);job.loadedAt=at;job.phase='loaded';
    window.nativeCaptainExperiences?.freight(ship,'loaded',at,ship.cargo.tons,window.nativeSolEconomy.goods[ship.cargo.good],ship.system===1?window.nativeSolEconomy.names[ship.port]:undefined);
    event(state,ship,'loaded',`Loaded ${ship.cargo.tons} t ${window.nativeSolEconomy.goods[ship.cargo.good]}`,at,{stock:source.stock[ship.cargo.good],transactionId:ship.cargo.transactionId});depart(state,ship,at);
  }
  function unload(state,ship,at){
    if(!atBerth(state,ship)){approachDock(state,ship,ship.task.destination.port,at,'unloading');return;}
    const job=ship.task;if(job.deliveredAt!==undefined)return finish(state,ship,at);
    const cargo=ship.cargo;if(!cargo||cargo.toSystem!==ship.system){interrupt(state,ship,'cargo unavailable',at);return;}
    if(cargo.raw&&cargo.oreType==='deuranium'){
      const ledger=initialize(state).economicLedger;
      ledger.npcMineralsRefined||={};ledger.npcMineralsRefined.deuranium=finite(ledger.npcMineralsRefined.deuranium)+cargo.tons;
      cargo.raw=false;
      if(medical(ship)){
        let kept=Math.min(cargo.tons,Math.max(0,policy(ship).supplies.target-finite(ship.repairDeuranium)));
        // Complete a numerically exact refill without discarding a tiny owned
        // remainder or creating an endless dust-sized purchasing contract.
        if(cargo.tons-kept<=quantityEpsilon)kept=cargo.tons;
        ship.repairDeuranium=finite(ship.repairDeuranium)+kept;cargo.tons-=kept;
        ship.repairMined=finite(ship.repairMined)+kept;
        event(state,ship,'refined',`Refined ${kept} t mined deuranium into owned medical reserves`,at);
        if(!cargo.tons){ship.cargo=null;job.deliveredAt=at;job.deliveredTons=kept;return finish(state,ship,at);}
      }
    }
    window.nativeShipRepairs?.restock(state,ship);
    let reservation=initialize(state).reservations[job.id];
    const destination=market(state,job.destination.system,job.destination.port);
    if(!reservation?.destinationReserved){if(!reserveBuyer(state,ship,destination,at)){recoverPayment(state,ship,at);return;}reservation=initialize(state).reservations[job.id];}
    const payment=reservation.payment;
    if(reservation.destination.system!==ship.system||reservation.destination.port!==ship.port||reservation.good!==cargo.good||reservation.tons!==cargo.tons||!coversFunds(destination.credits,payment,reservation.owner===ship.id)){release(state,ship);recoverPayment(state,ship,at);return;}
    const settled=exchange(state,destination,ship,{good:cargo.good,tons:cargo.tons,payment,buy:false,reservationId:job.id});
    if(!settled.ok){release(state,ship);recoverPayment(state,ship,at);return;}
    release(state,ship);
    job.deliveredAt=at;job.deliveredTons=cargo.tons;job.payment=payment;job.transactionId=`unload:${job.id}`;ship.deliveries=finite(ship.deliveries)+1;
    window.nativeCaptainExperiences?.freight(ship,'delivered',at,cargo.tons,window.nativeSolEconomy.goods[cargo.good],ship.system===1?window.nativeSolEconomy.names[ship.port]:undefined);
    event(state,ship,'delivered',`Delivered ${cargo.tons} t ${window.nativeSolEconomy.goods[cargo.good]} and received ${payment} credits`,at,{transactionId:job.transactionId,stock:destination.stock[cargo.good]});
    const cargoCost=window.nativeFleetMissions?.cargoCost(ship,cargo)||0;
    ship.cargo=null;
    if(ship.playerOwned){
      window.nativeFleetMissions?.paid(state,ship,payment,{cost:cargoCost});
      if(job.kind==='mining'){
        ship.fleetStats||={};ship.fleetStats.miningEarnings=finite(ship.fleetStats.miningEarnings)+payment;
        window.nativeShipyardRefits?.upgradeMiner(state,ship);
      }
    }
    finish(state,ship,at);
  }
  function recoverPayment(state,ship,at){
    const life=initialize(state),job=ship.task,cargo=ship.cargo;
    const recovery=job.recovery||={version:1,startedAt:at,deadlineAt:at+life.config.paymentRecoverySeconds,attempts:0,reason:'No funded purchasing contract for the carried cargo'};
    recovery.attempts++;let buyer=null;
    const destinations=[...new Set([ship.system,...life.config.connectedSystems,ship.homeBase.system,job.origin.system])];
    for(const id of destinations){if(!system(id)||!inhabited(state,id))continue;const ports=portsIn(state,id,ship);
      for(const port of new Set(ports)){const m=market(state,id,port),price=sellPrice(m,cargo.good,cargo.oreType);if(demand(m,cargo.good)<cargo.tons||availableFunds(m)<cargo.tons*price)continue;
        const point=docking().center(id,port),distance=Math.hypot(anchor(id).x+point.x-anchor(ship.system).x-ship.x,anchor(id).y+point.y-anchor(ship.system).y-ship.y),score=price/(1+distance/100000);
        if(!buyer||score>buyer.score)buyer={market:m,score};}}
    if(buyer&&reserveBuyer(state,ship,buyer.market,at)){
      recovery.resolvedAt=at;recovery.outcome='rerouted';job.status='active';delete job.failureReason;job.reason='A funded buyer has unmet demand for the cargo retained aboard';event(state,ship,'rerouted',`Funded buyer agreed ${job.agreement.payment} credits; cargo retained and a real dock journey scheduled`,at,{destination:{...job.destination}});depart(state,ship,at);return;
    }
    if(at>=recovery.deadlineAt||recovery.attempts>=5){
      release(state,ship);job.phase='payment-idle';job.status='blocked';job.failureReason=`No legitimate funded buyer within the ${life.config.paymentRecoverySeconds}-second recovery window; owned cargo remains aboard`;job.reason='Cargo held safely: no funded buyer has unmet demand. Recheck after the next economic cycle.';recovery.outcome='cargo-held';ship.phase='docked';delete ship.localLeg;schedule(state,ship,Math.max(at,now(state))+life.config.economyInterval);
      event(state,ship,'idle','Recovery ended: no funded buyer has unmet demand. Cargo remains owned aboard; recheck at the next economic cycle.',at);park(state,ship,at);return;
    }
    job.phase='waiting-payment';schedule(state,ship,Math.max(at,now(state))+life.config.paymentRetrySeconds);
    event(state,ship,'waiting',`No funded buyer; cargo retained. Recovery deadline ${Math.ceil(recovery.deadlineAt)} simulation seconds`,at);park(state,ship,at);
  }
  function finish(state,ship,at){ship.task.status='completed';ship.task.phase='completed';ship.task.completedAt=at;ship.task.progress=1;ship.phase='docked';delete ship.localLeg;schedule(state,ship,at+4);park(state,ship,at);window.nativeInterstellarDistress?.crewAvailable(state,ship);}
  function reassignBase(state,ship,destination){
    if(ship.playerOwned||!inhabited(state,destination))return false;
    ship.operatingBase=ship.stationSystem=destination;ship.homeBase={system:destination,port:destination===1?3:0};
    if(medical(ship))ship.medicalRegion=destination;
    if(destination!==1)delete ship.solFleetResident;
    return true;
  }
  function transfer(state,ship,destination,reason){
    initialize(state);if(ship.playerOwned||!inhabited(state,destination))return false;
    const at=now(state),point=galaxyPosition(state,ship),origin=anchor(ship.system),travelling=!!ship.journey;
    interrupt(state,ship,reason,at);delete ship.journey;delete ship.travelResume;delete ship.warpVisual;delete ship.destinationSystem;
    Object.assign(ship,{x:point.x-origin.x,y:point.y-origin.y});ship.previousX=ship.x;ship.previousY=ship.y;window.nativeShipMotion.stop(ship);
    task(state,ship,'reposition',reason,{system:ship.system,port:ship.port},{system:destination,port:destination===1?3:0},{returning:true,solTransfer:true},at);
    if(travelling&&destination===ship.system){const journey=createJourney(state,ship,destination,at);ship.task.phase='transit';schedule(state,ship,journey.arrivalAt);}
    else depart(state,ship,at);
    indexMove(runtime.get(state),ship);return true;
  }
  function retire(state,ids,reason){
    initialize(state);const traffic=state.civilianTraffic,requested=new Set(ids.map(String)),retired=[];
    if(!requested.size)return {retired:0};
    traffic.nextShipId=Math.max(Number(traffic.nextShipId)||0,...traffic.ships.map(ship=>Number(ship.id)+1));
    for(const ship of traffic.ships){
      if(ship.playerOwned||!requested.has(String(ship.id)))continue;
      sample(state,ship,now(state));const retirement={at:now(state),reason,phase:ship.phase,journey:ship.journey};
      interrupt(state,ship,reason);delete ship.journey;delete ship.warpVisual;delete ship.destinationSystem;
      ship.retirement=retirement;ship.phase='retired';ship.nextActionAt=null;ship.lifeScheduleToken++;
      window.nativeShipMotion.stop(ship);retired.push(ship);
    }
    const removed=new Set(retired);traffic.retiredShips||=[];traffic.retiredShips.push(...retired);
    const retained=traffic.ships.filter(ship=>!removed.has(ship));traffic.ships.splice(0,traffic.ships.length,...retained);
    invalidateMembership(state);window.nativeShipRepairs?.invalidateMembership(state);window.nativeShipSystems?.invalidateShips(state);
    return {retired:retired.length};
  }
  function interrupt(state,ship,reason,at=now(state)){
    if(reason==='destroyed'||reason==='disabled')delete ship.factionResponse;
    delete ship.navigationRequest;runtime.get(state)?.navigation?.delete(ship);
    if(reason==='disabled'&&window.nativeManualFlight.regionAtPoint?.(state,galaxyPosition(state,ship)).system==null)ship.interstellarContact=true;
    if(reason!=='disabled')delete ship.travelResume;
    if(reason==='disabled'&&ship.combatInterruption){
      // A fight detours an existing job. Temporary loss of powered operation
      // does not cancel its funded agreement or consume its cargo again.
      window.nativeShipRepairs?.releaseClaim(state,ship);
      delete ship.localLeg;delete ship.combatReturn;ship.phase='disabled';ship.nextActionAt=null;window.nativeShipMotion.powerOff(ship);updateTransit(runtime.get(state),ship);return;
    }
    delete ship.combatInterruption;delete ship.combatReturn;
    window.nativeShipRepairs?.releaseClaim(state,ship);
    initialize(state);release(state,ship);docking().release(state,ship);delete ship.dockingMove;delete ship.dockIntent;
    const job=ship.task;if(job?.status==='active'){job.status='failed';job.phase='interrupted';job.failedAt=at;job.failureReason=reason;event(state,ship,'interrupted',`Task interrupted: ${reason}`,at);}
    if(ship.miningReservation!==undefined){delete initialize(state).reservations[`rock:${ship.miningReservation}`];delete ship.miningReservation;}
    if(reason==='destroyed'&&cargoTons(ship)>0){
      const life=initialize(state);life.strandedCargo.push({id:`wreck:${ship.id}:${job?.id||at}`,shipId:ship.id,system:ship.system,x:ship.x,y:ship.y,cargo:ship.cargo,ore:ship.oreHold||0,at,status:'lost'});
      if(ship.cargo)life.economicLedger.lost[ship.cargo.good]+=ship.cargo.tons;life.economicLedger.lost[0]+=finite(ship.oreHold);
      life.strandedCargo.length=Math.min(64,life.strandedCargo.length);ship.cargo=null;ship.oreHold=0;
    }
    delete ship.localLeg;
    if(reason==='disabled'||reason==='destroyed'){ship.phase=reason;delete ship.journey;ship.nextActionAt=null;(reason==='destroyed'?window.nativeShipMotion.stop:window.nativeShipMotion.powerOff)(ship);updateTransit(runtime.get(state),ship);}
    else{ship.phase='docked';schedule(state,ship,at+initialize(state).config.idleSeconds);}
  }
  function seizeCargo(state,ship,field,tons,{surrender=false}={}){
    if(!ship||ship.phase!=='disabled'&&!surrender||!(ship.hull>0)||!['cargo','oreHold','repairDeuranium'].includes(field))return {ok:false,error:'Cargo is available only from a disabled ship.'};
    const cargo=field==='cargo'?ship.cargo:null,available=field==='cargo'?finite(cargo?.tons):finite(ship[field]),good=field==='cargo'?cargo?.good:field==='oreHold'?0:7;
    if(!Number.isFinite(tons)||tons<=0||tons>available||!Number.isInteger(good)||good<0||good>=costs.length)return {ok:false,error:'That cargo is no longer aboard.'};
    const life=initialize(state),job=ship.task,reservation=life.reservations[job?.id],reservationBefore=reservation?{...reservation}:null,markets=[];
    const remember=m=>markets.push({m,reserved:finite(m.reserved[good]),incoming:finite(m.incoming[good]),funds:finite(m.fundsReserved)});
    if(field==='cargo'&&reservation){remember(market(state,reservation.system,reservation.port));if(reservation.destinationReserved)remember(market(state,reservation.destination.system,reservation.destination.port));}
    const jobBefore=job?{...job}:null,interruption=ship.combatInterruption,combatReturn=ship.combatReturn,ledger=life.economicLedger,oldLedger=ledger.seizedByPlayer,previous=oldLedger?.[good];
    if(field==='cargo'){
      // The old buyer must not pay for goods now owned by the player. Keep the
      // casualty's repair mission running while releasing its freight agreement.
      release(state,ship);delete ship.combatInterruption;delete ship.combatReturn;
      if(job?.status==='active'){job.status='failed';job.phase='interrupted';job.failedAt=now(state);job.failureReason=surrender?'Cargo surrendered after a threat':'Cargo stolen';}
      if(tons===available)ship.cargo=null;else cargo.tons-=tons;
    }else ship[field]=available-tons;
    ledger.seizedByPlayer||=costs.map(()=>0);ledger.seizedByPlayer[good]=finite(previous)+tons;
    updateTransit(runtime.get(state),ship);
    return {ok:true,tons,cargo:cargo?{...cargo,tons}:null,undo(){
      if(field==='cargo'){ship.cargo=cargo;cargo.tons=available;
        if(job){for(const key of Object.keys(job))delete job[key];Object.assign(job,jobBefore);}
        if(interruption===undefined)delete ship.combatInterruption;else ship.combatInterruption=interruption;
        if(combatReturn===undefined)delete ship.combatReturn;else ship.combatReturn=combatReturn;
        if(reservation){Object.assign(reservation,reservationBefore);life.reservations[job.id]=reservation;}
        for(const row of markets){row.m.reserved[good]=row.reserved;row.m.incoming[good]=row.incoming;row.m.fundsReserved=row.funds;}
      }else ship[field]=available;
      if(oldLedger===undefined)delete ledger.seizedByPlayer;else{ledger.seizedByPlayer=oldLedger;oldLedger[good]=previous;}
      updateTransit(runtime.get(state),ship);
    }};
  }
  function suspendCombat(state,ship,reason='Combat interrupted work',at=now(state)){
    if(!ship||ship.journey||['destroyed','disabled'].includes(ship.phase))return false;
    initialize(state);delete ship.fleetFollow;delete ship.navigationRequest;runtime.get(state)?.navigation?.delete(ship);
    sample(state,ship,at);
    if(!ship.combatInterruption){
      ship.combatInterruption={version:1,taskId:ship.task?.id,phase:ship.task?.phase,dockIntent:ship.dockIntent?{...ship.dockIntent}:null,remaining:ship.combatReturn?.remaining??Math.max(0,finite(ship.nextActionAt,at)-at),at,reason};
      event(state,ship,'suspended',`${reason}; cargo and valid job commitments retained`,at);
    }
    docking().release(state,ship);delete ship.dockingMove;delete ship.dockIntent;delete ship.localLeg;delete ship.combatReturn;
    delete ship.needsDockRecovery;delete ship.dockRecoveryResumeAt;schedule(state,ship,at+5);return true;
  }
  function respondToThreat(state,ship,target,at=now(state)){
    if(!target||ship.system!==target.system||ship.journey||['destroyed','disabled','warp','arriving'].includes(ship.phase))return false;
    at=Math.max(at,now(state));initialize(state);sample(state,ship,at);
    const previous=ship.factionResponse,recheck=.5;
    if(previous?.targetId===target.id&&ship.localLeg&&Math.hypot(target.x-previous.x,target.y-previous.y)<100&&ship.localLeg.startedAt+ship.localLeg.duration>at+.01){
      schedule(state,ship,Math.min(at+recheck,ship.localLeg.startedAt+ship.localLeg.duration));return true;
    }
    if(!ship.combatInterruption&&!suspendCombat(state,ship,'Responding to the system defence alert',at))return false;
    if(!ship.task)task(state,ship,'reposition','Respond to the system defence alert',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},{factionResponse:true},at);
    const aim=window.nativeCivilianCombatAI.pursuitPoint(ship,target,movementProfile(state,ship).maxSpeed),dx=aim.x-ship.x,dy=aim.y-ship.y,distance=Math.hypot(dx,dy)||1,standOff=Math.max(100,Math.min(300,window.nativeCivilianCombatAI?.combatRange(state,ship).preferred||200));
    ship.factionResponse={version:1,targetId:target.id,system:ship.system,x:target.x,y:target.y};
    if(distance>standOff+20){
      localLeg(state,ship,{x:aim.x-dx/distance*standOff,y:aim.y-dy/distance*standOff},at,'faction-response',true);
    }else{delete ship.localLeg;ship.phase='holding';}
    schedule(state,ship,Math.min(at+recheck,ship.localLeg?ship.localLeg.startedAt+ship.localLeg.duration:at+recheck));
    indexMove(runtime.get(state),ship);window.nativeShipSystems?.refreshShip?.(state,ship,'civilian',ship.system);return true;
  }
  function escapeRoute(state,ship,attacker){
    const dx=ship.x-attacker.x,dy=ship.y-attacker.y,length=Math.hypot(dx,dy)||1,away={x:dx/length,y:dy/length};
    if(!state)return {x:ship.x+away.x*1600,y:ship.y+away.y*1600};
    let best=null;
    for(const port of portsIn(state,ship.system)){
      const center=docking().center(ship.system,port),gx=center.x-ship.x,gy=center.y-ship.y,distance=Math.hypot(gx,gy)||1;
      const separation=Math.hypot(center.x-attacker.x,center.y-attacker.y),alignment=(gx*away.x+gy*away.y)/distance;
      const score=distance+Math.max(0,-alignment)*2500-Math.min(1200,separation)*.3;
      if(!best||score<best.score)best={...center,system:ship.system,port,score};
    }
    // Uninhabited mining/rescue visits have no fabricated port. They first
    // make physical separation, then resume their existing return journey.
    if(best){
      const gx=best.x-ship.x,gy=best.y-ship.y,distance=Math.hypot(gx,gy)||1;
      if((gx*away.x+gy*away.y)/distance>.2&&Math.hypot(best.x-attacker.x,best.y-attacker.y)>1100)return best;
    }
    return {x:ship.x+away.x*1600,y:ship.y+away.y*1600,system:ship.system,refuge:best};
  }
  function resumeWork(state,ship,reason='combat ended'){
    if(!ship||['destroyed','disabled'].includes(ship.phase)||ship.hull<=0)return false;
    if(window.nativeNpcPrometheus?.requestRecall(state,ship,reason))return true;
    delete ship.factionResponse;
    const at=now(state),suspended=ship.combatInterruption,job=ship.task;
    if(ship.travelResume&&job?.id===ship.travelResume.taskId){delete ship.combatInterruption;ship.phase='cruise';delete ship.localLeg;event(state,ship,'resumed',reason+'; retained corridor journey resumed',at);return localTravelLeg(state,ship,at);}
    if(suspended&&job&&job.id===suspended.taskId&&job.status==='active'){
      delete ship.combatInterruption;delete ship.needsDockRecovery;delete ship.dockRecoveryResumeAt;ship.phase='docked';delete ship.localLeg;
      event(state,ship,'resumed',`${reason}; resuming the retained ${job.kind} job`,at);
      const phase=suspended.phase;job.phase=phase;
      if(['loading','pickup-flight'].includes(phase))approachDock(state,ship,job.origin.port,at,'loading');
      else if(['holding-flight','dock-queue'].includes(phase)){
        const intent=suspended.dockIntent||{port:ship.cargo?job.destination.port:job.origin.port,handling:ship.cargo?'unloading':'loading'};
        approachDock(state,ship,intent.port,at,intent.handling);
      }else if(['approaching','unloading'].includes(phase))approachDock(state,ship,job.destination.port,at,'unloading');
      else if(['mining','mining-flight','collecting'].includes(phase)){
        const rock=rockById(job.requirements.rockId,ship.system);
        if(rock&&phase==='collecting'){ship.combatReturn={version:1,phase,remaining:suspended.remaining};localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,phase);}
        else if(rock&&!gone(state,rock.slotId))localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,'mining-flight');
        else interrupt(state,ship,'Mining resource unavailable after combat',at);
      }else if(['rescue-approach','rescue-service'].includes(phase)){
        const call=window.nativeShipRepairs?.claimed(state,ship),goal=call&&window.nativeShipRepairs.rendezvous(state,call,ship);
        if(goal)localLeg(state,ship,goal,at,'rescue-approach');else schedule(state,ship,at+.01);
      }else if(phase==='repairing'){
        ship.combatReturn={version:1,phase,remaining:suspended.remaining,port:job.destination?.port??job.origin?.port??ship.port};returnPaidRepair(state,ship,at);
      }else schedule(state,ship,at+.01);
      return true;
    }
    delete ship.combatInterruption;interrupt(state,ship,reason,at);schedule(state,ship,at+.01);return true;
  }
  function returnPaidRepair(state,ship,at){
    const recovery=ship.combatReturn,berth=docking().request(state,ship,ship.system,recovery.port);
    if(!berth){schedule(state,ship,at+3);return;}
    localLeg(state,ship,berth,at,recovery.phase);
  }
  function startRescue(state,ship,call,at=now(state)){
    if(window.nativeSolTraffic?.permitsRescue(ship,call.system)===false)return false;
    const repairs=window.nativeShipRepairs;
    if(!repairs||!repairs.validCall(state,call)||!medical(ship)||ship.hull<=0||['destroyed','disabled'].includes(ship.phase))return false;
    interrupt(state,ship,'Medical distress response; retained cargo remains owned aboard',at);
    delete ship.needsDockRecovery;delete ship.dockRecoveryResumeAt;delete ship.journey;
    call.claim=repairs.key(repairs.ref('civilian',ship));call.status='claimed';
    task(state,ship,'medical','Respond to a claimed disabled-ship distress signal',{system:ship.system,port:ship.port},{system:call.system,port:0},{callId:call.id},at);
    if(ship.system===call.system)return localLeg(state,ship,repairs.rendezvous(state,call,ship),at,'rescue-approach');
    const journey=createJourney(state,ship,call.system,at);ship.task.phase='rescue-transit';schedule(state,ship,journey.arrivalAt);return true;
  }
  function medicalAction(state,ship,at){
    const repairs=window.nativeShipRepairs,c=repairs?.claimed(state,ship),job=ship.task;
    const end=()=>{repairs?.releaseClaim(state,ship);job.status='completed';job.phase='completed';job.completedAt=at;delete ship.localLeg;delete ship.journey;delete ship.destinationSystem;ship.phase='docked';if(!inhabited(state,ship.system)){returnToBase(state,ship,ship.operatingBase,at);ship.task.kind='reposition';ship.task.requirements.medicalReturn=true;ship.task.reason='Medical response ended; return physically to an inhabited port';}else schedule(state,ship,at+.01);};
    if(!c||!repairs.validCall(state,c)){end();return;}
    if(job.phase!=='rescue-transit'){const frame=repairs.pose(state,c.target)?.system;if(frame!=null&&ship.system!==frame)shiftFrame(state,ship,frame);}
    if(job.phase==='rescue-transit'){
      const journey=ship.journey;if(!journey){end();return;}
      const previous=ship.system;ship.system=journey.destination;Object.assign(ship,journey.to);ship.lastJourney={...journey,progress:1,arrivedAt:at};delete ship.journey;delete ship.destinationSystem;ship.legs=finite(ship.legs)+1;indexMove(runtime.get(state),ship,previous);
      const frame=repairs.pose(state,c.target)?.system;if(frame!=null&&ship.system!==frame)shiftFrame(state,ship,frame);
      localLeg(state,ship,repairs.rendezvous(state,c,ship),at,'rescue-approach');return;
    }
    if(job.phase==='rescue-approach'){
      if(!arriveLeg(state,ship,at))return;delete ship.localLeg;
      const goal=repairs.rendezvous(state,c,ship);
      if(Math.hypot(ship.x-goal.x,ship.y-goal.y)>50){localLeg(state,ship,goal,at,'rescue-approach');return;}
      ship.phase='medical-service';job.phase='rescue-service';window.nativeShipMotion.stop(ship);
      window.nativeCaptainExperiences?.record(ship,'medical',ship.system,at,'We answered a distress call and reached the casualty.');
      event(state,ship,'medical','At casualty; launching medical repair drones',at);
    }
    if(job.phase==='rescue-service'){
      if(!repairs.service(state,ship,c,at)){end();return;}
      schedule(state,ship,Math.max(at+1,now(state)+.01));return;
    }
    end();
  }
  function chooseMining(state,ship,at,{oreType,medicalSupply=false,activity=false,assignedSystem,autonomous=false}={}){
    if(activity)at=Math.max(at,now(state));
    const tool=window.nativeAsteroidCombat.miningProfile(state,ship);
    if(!tool||(!medicalSupply&&!ship.playerOwned&&!permits(ship,'mining'))||(!minerals()&&ship.system!==1)||(!ship.playerOwned&&access()?.blocked(ship.system))||capacity(ship)<1||stats(ship).capabilities.canMine===false)return false;
    const life=initialize(state),gone=new Set([...(state.minedAsteroids||[]),...(state.destroyedAsteroids||[])]);
    const refineries=new Map(),noBuyers=[];
    const buyersFor=rock=>{
      if(rock.devSample||!permitted(state,ship,rock.system??ship.system)||!window.nativeAsteroidCombat.canMineWith(rock,tool))return noBuyers;
      const region=rock.system??ship.system,buyerSystem=inhabited(state,region)?region:ship.operatingBase,good=oreGood(rock.oreType),key=region+':'+rock.oreType;
      if(!refineries.has(key)){
        const systems=autonomous?[...new Set([buyerSystem,ship.operatingBase,...(minerals()?.neighbors(region,world.systems.length)||[])])]:[buyerSystem];
        let buyers=[];
        for(const id of systems){
          if(!system(id)||!inhabited(state,id)||!permitted(state,ship,id)||autonomous&&access()?.blocked(id))continue;
          buyers=portsIn(state,id,ship).map(port=>market(state,id,port)).filter(m=>medicalSupply||demand(m,good)>=Math.min(4,capacity(ship))&&availableFunds(m)>=sellPrice(m,good,rock.oreType)*Math.min(4,capacity(ship)));
          if(buyers.length)break;
        }
        refineries.set(key,buyers);
      }
      return refineries.get(key);
    };
    let regions=[ship.system];
    if(autonomous)regions=[ship.system,...(minerals()?.neighbors(ship.system,world.systems.length)||[])].filter(id=>permitted(state,ship,id)&&!access()?.blocked(id));
    else if(assignedSystem!=null)regions=[Number(assignedSystem)];
    else if(access()&&minerals()){
      const remote=minerals().neighbors(ship.system,world.systems.length).filter(id=>!access().blocked(id)&&(medicalSupply||!inhabited(state,id)&&access().distance(ship.system,id)<=100)).slice(0,medicalSupply?world.systems.length:3);
      regions=medicalSupply?[ship.system,...remote]:(ship.id+finite(ship.miningTrips))%3===0?[...remote,ship.system]:[ship.system,...remote];
    }
    let rock,departureAt=at,opportunity,workAt=at;
    if(activity&&!medicalSupply&&activityRoom(state,'mining')){
      const source=anchor(ship.system),focus=runtime.get(state)?.activityFocus;
      if(!focus||at>focus.until)return false;
      const partners=life.activity.assignments.filter(a=>a.kind==='mining'),sites=new Map();for(const p of partners)if(p.site)sites.set(p.site,(sites.get(p.site)||0)+1);
      const paired=c=>partners.some(p=>p.site===c.site&&sites.get(c.site)===1&&Math.hypot(p.point.x-c.x,p.point.y-c.y)<450);
      const candidates=[...focus.rocks].sort((a,b)=>Number(paired(b))-Number(paired(a))||a.at-b.at||a.lateral-b.lateral);
      for(const candidate of candidates){
        if(sites.get(candidate.site)>=2)continue;
        if((oreType&&rockById(candidate.id,ship.system)?.oreType!==oreType)||gone.has(candidate.id)||life.reservations['rock:'+candidate.id]||candidate.id===window.nativeAsteroidCombat?.miningId)continue;
        const proposed=rockById(candidate.id,ship.system);if(!proposed||!buyersFor(proposed).length)continue;
        const cuttingSeconds=window.nativeAsteroidCombat.timingFor(tool,proposed).cutSeconds;
        const seconds=Math.max(life.config.minJourneySeconds,Math.hypot(candidate.x-source.x-ship.x,candidate.y-source.y-ship.y)/journeySpeed(state,ship));
        const cruise=Math.max(1,movementProfile(state,ship).maxSpeed),approachLead=Math.min(60,2048/cruise);
        if(at+seconds+approachLead>candidate.at-cuttingSeconds/2)continue;
        rock=proposed;opportunity=candidate;workAt=candidate.at-cuttingSeconds/2;departureAt=Math.max(at,workAt-seconds-approachLead);break;
      }
      if(!rock)return false;
    }
    if(assignedSystem==null&&!rock&&window.nativeTravelCorridors?.enabled(state)&&!medicalSupply&&(ship.id+finite(ship.miningTrips))%2===0){
      rock=window.nativeSolAsteroids.corridorMining(state,ship).find(r=>(!oreType||r.oreType===oreType)&&!gone.has(r.slotId)&&!life.reservations['rock:'+r.slotId]&&r.slotId!==window.nativeAsteroidCombat?.miningId&&buyersFor(r).length);
    }
    for(const id of regions){
      if(rock)break;
      const candidates=rocksIn(id).filter(r=>(!oreType||r.oreType===oreType)&&!r.demo&&!gone.has(r.slotId)&&!life.reservations[`rock:${r.slotId}`]&&r.slotId!==window.nativeAsteroidCombat?.miningId);
      if(minerals())candidates.sort((a,b)=>Math.hypot(a.x-ship.x,a.y-ship.y)-Math.hypot(b.x-ship.x,b.y-ship.y));
      rock=candidates.find(r=>!minerals()||buyersFor(r).length);
      if(rock)break;
    }
    if(!rock)return false;
    const miningSystem=rock.system??ship.system;let buyerSystem=inhabited(state,miningSystem)?miningSystem:ship.operatingBase;
    let port=1;
    if(minerals()){
      const buyers=buyersFor(rock);
      if(buyers.length)buyerSystem=buyers[0].system;
      const source=anchor(miningSystem),buyer=anchor(buyerSystem),distance=m=>{const p=docking().center(buyerSystem,m.port);return Math.hypot(buyer.x+p.x-source.x-rock.x,buyer.y+p.y-source.y-rock.y);};
      buyers.sort((a,b)=>distance(a)-distance(b));
      if(!buyers.length)return false;port=buyers[0].port;buyerSystem=buyers[0].system;
    }
    if(!opportunity)docking().release(state,ship);
    const job=task(state,ship,'mining',medicalSupply?'Mine deuranium and refine it into owned medical rescue supplies':`Reserved ${rock.oreLabel||'ore'} asteroid; deliver to an inhabited refinery`,{system:miningSystem,port:miningSystem===ship.system?ship.port:0},{system:buyerSystem,port},{rockId:rock.slotId,oreType:rock.oreType,miningSystem,...(rock.corridor?{corridorSite:rock.site}:{}),capacity:capacity(ship),...(medicalSupply?{medicalSupply:true}: {})},at);
    ship.miningReservation=rock.slotId;ship.miningRockSlot=rock.slotId;life.reservations[`rock:${rock.slotId}`]={owner:ship.id,taskId:job.id};
    if(access())ship.miningTrips=finite(ship.miningTrips)+1;
    if(opportunity){
      rememberActivity(state,ship,'mining',opportunity,at);job.requirements.departureAt=departureAt;job.requirements.workAt=workAt;job.phase='mining-departure';ship.phase='docked';schedule(state,ship,departureAt);return true;
    }
    if(miningSystem!==ship.system){
      const journey=createJourney(state,ship,miningSystem,at);job.phase='mining-transit';schedule(state,ship,journey.arrivalAt);
      event(state,ship,'departure',`Mining expedition to ${system(miningSystem)?.name}; asteroid reserved, ore returns to ${system(buyerSystem)?.name}`,at);return true;
    }
    localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,'mining-flight');return true;
  }
  function mine(state,ship,at){
    const rock=rockById(ship.task.requirements.rockId,ship.system);
    if(rock&&!gone(state,rock.slotId)&&Math.hypot(ship.x-rock.x,ship.y-rock.y)>360){localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,'mining-flight');return;}
    if(rock?.oreType==='deuranium'){
      const elapsed=at-ship.miningStartedAt,speed=ship.miningToolProfile?.speed||1,cut=window.nativeAsteroidCombat.timingFor(ship.miningToolProfile).cutSeconds,interval=2/speed;
      window.nativeAsteroidCombat.miningDamage(state,rock,elapsed*speed);
      if(elapsed<cut-1e-7){schedule(state,ship,ship.miningStartedAt+Math.min(cut,(Math.floor((elapsed+1e-7)/interval)+1)*interval));return;}
    }
    if(!rock||!window.nativeAsteroidCombat.completeMining(state,rock,null,{holder:ship,tool:ship.miningToolProfile,enforceTier:ship.miningTierVersion===1}).ok){interrupt(state,ship,'resource unavailable',at);return;}
    ship.task.cutAt=at;ship.task.phase='collecting';ship.phase='collecting';
    event(state,ship,'mining-cut',`Cut the reserved asteroid; ore transport is in progress`,at);
    schedule(state,ship,at+window.nativeAsteroidCombat.miningTiming.transportSeconds);
  }
  function claimMined(state,ship,rock,at){
    if(ship.task.minedAt!==undefined)return;
    const mask=state.asteroidOreDrops?.[rock.slotId]||0,indices=[0,1,2,3].filter(i=>mask&(1<<i)).slice(0,Math.floor(capacity(ship)));
    for(const i of indices)state.asteroidOreDrops[rock.slotId]&=~(1<<i);
    ship.oreHold=finite(ship.oreHold)+indices.length;ship.mined=finite(ship.mined)+indices.length;ship.task.minedAt=at;ship.task.minedTons=indices.length;
    delete initialize(state).reservations[`rock:${rock.slotId}`];delete ship.miningReservation;ship.miningRockSlot=null;
    if(indices.length)window.nativeCaptainExperiences?.record(ship,'mined',ship.system,at,`We cut an asteroid and brought aboard ${indices.length} t of ${rock.oreLabel||'ore'}.`);
    event(state,ship,'mined',`Consumed asteroid claim and collected ${indices.length} t ore once`,at);
    const destination=ship.task.destination;
    const good=oreGood(rock.oreType);
    ship.cargo={good,tons:ship.oreHold,owner:ship.id,toSystem:destination.system,toPort:destination.port,fromSystem:ship.system,fromPort:ship.port,...(minerals()?{oreType:rock.oreType,name:rock.oreLabel,...(good===7?{raw:true}: {})}: {})};ship.oreHold=0;
    if(good===7){const ledger=initialize(state).economicLedger;ledger.produced[7]+=indices.length;ledger.minedDeuranium=finite(ledger.minedDeuranium)+indices.length;}
    if(destination.system!==ship.system){reserveBuyer(state,ship,market(state,destination.system,destination.port),at);depart(state,ship,at);}
    else approachDock(state,ship,destination.port,at,'unloading');
  }
  function returnToBase(state,ship,base,at){
    if(!inhabited(state,base))base=access().nearestHome(state,ship.system);
    if(!permitted(state,ship,base))base=window.nativeSolTraffic.alternative(state,ship);
    const port=base===1?3:0;docking().release(state,ship);
    const miningReturn=!inhabited(state,ship.system);
    task(state,ship,miningReturn?'mining':'reposition',miningReturn?'Mining trip ended; return to an inhabited port':'Return to the crew operating base for local work',{system:ship.system,port:ship.port},{system:base,port},miningReturn?{returning:true}:{},at);depart(state,ship,at);
  }
  function choose(state,ship,at){
    if(commissionedFleet(state,ship)?.militaryOnly&&!ship.cargo&&!ship.oreHold&&chooseFleetPatrol(state,ship,at))return;
    if(!inhabited(state,ship.system)){returnToBase(state,ship,ship.operatingBase,at);return;}
    if(commissionFleetHull(state,ship,at))return;
    window.nativeShipRepairs?.restock(state,ship);
    if(ship.oreHold>0&&!ship.cargo){ship.cargo={good:0,tons:ship.oreHold,owner:ship.id,fromSystem:ship.system,fromPort:ship.port,toSystem:1,toPort:1};ship.oreHold=0;}
    if(ship.cargo){if(!ship.task||ship.task.status!=='active')task(state,ship,'freight','Find a funded buyer for cargo already owned aboard',{system:ship.cargo.fromSystem||ship.system,port:ship.cargo.fromPort??ship.port},{system:ship.cargo.toSystem||ship.system,port:ship.cargo.toPort||0},{good:ship.cargo.good,tons:ship.cargo.tons},at);
      if(!inhabited(state,ship.task.destination.system)||!permitted(state,ship,ship.task.destination.system)){recoverPayment(state,ship,at);return;}
      const reservation=initialize(state).reservations[ship.task.id];
      if(!reservation?.destinationReserved&&!reserveBuyer(state,ship,market(state,ship.task.destination.system,ship.task.destination.port),at)){recoverPayment(state,ship,at);return;}
      depart(state,ship,at);return;}
    const definition=stats(ship);
    if(ship.hull<definition.hull*.8||ship.shields<definition.shields*.5){
      const m=market(state,ship.system,ship.system===1?ship.port:0),missingHull=Math.max(0,definition.hull-ship.hull),missingShields=Math.max(0,definition.shields-ship.shields);
      const quote=Math.ceil(missingHull*.5+missingShields*.2),cost=Math.min(Math.max(0,Math.floor(ship.credits)),quote),fraction=quote?cost/quote:0;
      if(cost>0){task(state,ship,'repair','Hull damage or low shields require paid service before commercial work',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},
        {cost,quote,hull:ship.hull+missingHull*fraction,shields:ship.shields+missingShields*fraction},at);
        ship.credits-=cost;m.credits+=cost;ship.task.phase='repairing';ship.phase='docked';schedule(state,ship,at+8);return;}}
    if(medical(ship)&&window.nativeShipRepairs){
      ship.medicalSupplyVersion=1;
      if(finite(ship.repairDeuranium)<policy(ship).supplies.low)ship.repairProvisioning=true;
      if(finite(ship.repairDeuranium)>=policy(ship).supplies.target)ship.repairProvisioning=false;
    }
    if(medical(ship)&&ship.repairProvisioning&&window.nativeShipRepairs){
      let supplier=null;
      if(policy(ship).supplies.buy&&ship.credits>=policy(ship).supplies.price)for(const id of initialize(state).config.connectedSystems)for(const port of portsIn(state,id,ship)){
        const m=market(state,id,port),stock=available(m,7);if(stock<1)continue;
        const score=stock/(id===ship.system?1:4);if(!supplier||score>supplier.score)supplier={system:id,port,score};
      }
      if(supplier){task(state,ship,'repair-supply','Purchase finite deuranium reserves for medical distress responses',{system:ship.system,port:ship.port},supplier,{},at);depart(state,ship,at);return;}
      if(policy(ship).supplies.mine&&minerals()&&chooseMining(state,ship,at,{oreType:policy(ship).supplies.material,medicalSupply:true}))return;
    }
    if(medical(ship)&&ship.medicalRegion!==undefined){
      if(!inhabited(state,ship.medicalRegion))ship.medicalRegion=ship.operatingBase;
      if(ship.system!==ship.medicalRegion){returnToBase(state,ship,ship.medicalRegion,at);return;}
      task(state,ship,'medical-standby','Regional medical coverage; ready for distress calls',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},{},at);
      ship.task.phase='idle';ship.phase='docked';schedule(state,ship,at+30+(ship.id%15));park(state,ship,at);return;
    }
    if(chooseFleetPatrol(state,ship,at))return;
    const custom=roles.get(ship.role);if(custom?.(state,ship,{at,startDelivery,chooseMining,schedule}))return;
    if(at>=(ship.nextActivityAt||0)&&runtime.get(state)?.activityFocus&&activityRoom(state,'mining')&&chooseMining(state,ship,at,{activity:true}))return;
    if(minerals()&&!medical(ship)&&permits(ship,'mining')&&(ship.regionalResident||ship.role==='mining')){
      const base=ship.operatingBase??ship.stationSystem??ship.system;
      if(ship.system!==base){returnToBase(state,ship,base,at);return;}
      if(chooseMining(state,ship,at))return;
      task(state,ship,'idle','Waiting for a local mining claim or funded ore buyer',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},{},at);ship.task.phase='idle';ship.phase='docked';schedule(state,ship,at+30);park(state,ship,at);return;
    }
    if(permits(ship,'mining')&&ship.role==='mining'&&chooseMining(state,ship,at))return;
    if(minerals()&&ship.system!==(ship.operatingBase??ship.system)&&finite(ship.legs)%4===0){returnToBase(state,ship,ship.operatingBase,at);return;}
    if(chooseCorridorSurvey(state,ship,at))return;
    if(permits(ship,'trade')&&chooseDelivery(state,ship,at).ok)return;
    task(state,ship,'idle','No affordable stock, destination shortage, repair or available mining claim',{system:ship.system,port:ship.port},{system:ship.system,port:ship.port},{},at);ship.task.phase='idle';ship.phase='docked';schedule(state,ship,Math.max(at,now(state))+initialize(state).config.idleSeconds);park(state,ship,at);
  }
  function chooseCorridorSurvey(state,ship,at){
    const paths=window.nativeTravelCorridors;if(!paths?.enabled(state)||medical(ship)||!permits(ship,'trade')||ship.id%9!==3||at<(ship.nextCorridorSurveyAt||0))return false;
    const origin=anchor(ship.system),sites=paths.sites(ship.system).filter(p=>Math.hypot(p.x-origin.x,p.y-origin.y)<40000);if(!sites.length)return false;
    const site=sites[(ship.id+finite(ship.legs))%sites.length],port=ship.system===1?ship.port:0;
    docking().release(state,ship);const job=task(state,ship,'reposition','Inspect a prospect and traffic conditions along the trade corridor',{system:ship.system,port},{system:ship.system,port},{corridorSite:site.id,returning:true},at);
    ship.nextCorridorSurveyAt=at+600;localLeg(state,ship,{x:site.x-origin.x+220,y:site.y-origin.y+160},at,'corridor-survey');return job.status==='active';
  }
  function social(state){
    if(!window.nativeTravelCorridors?.enabled(state)||state.landed)return;
    const life=initialize(state),at=now(state);if(life.social?.version!==1)life.social={version:1,nextAt:0,cursor:0,conversations:0,disputes:0,seed:814397};const value=life.social;if(at<value.nextAt)return;value.nextAt=at+2;
    const reach=600,local=window.nativeShipSystems.query(state,{...window.nativeShipDetail.bounds(state),categories:['civilian']}).bystanders;
    if(local.length<2)return;let spoken=0;
    const free=s=>s&&s.hull>0&&!s.journey&&!s.disputeId&&!s.retaliationId&&!s.projectileEvade&&!['disabled','destroyed','warp','arriving'].includes(s.phase)&&at>=(s.socialNextAt||0);
    for(let i=0;i<Math.min(12,local.length)&&spoken<2;i++){
      const source=local[(value.cursor+i)%local.length],a=source.entity;if(!free(a))continue;
      const peers=window.nativeShipSystems.query(state,{system:a.system,minX:source.x-reach,minY:source.y-reach,maxX:source.x+reach,maxY:source.y+reach,categories:['civilian']}).bystanders;
      const peer=peers.find(t=>t.entity!==a&&free(t.entity)&&Math.hypot(t.x-source.x,t.y-source.y)<=reach);if(!peer)continue;const b=peer.entity;
      a.socialNextAt=b.socialNextAt=at+45;a.talkingUntil=b.talkingUntil=at+7;value.conversations++;spoken++;
      const mining=[a,b].some(s=>['mining','mining-flight','collecting'].includes(s.phase)||s.task?.phase==='mining-survey'),text=mining?'Mining operations here. Please keep the approach clear.':a.cargo||b.cargo?'Exchanging port prices and traffic reports.':'Clear passage. Safe travels, captain.';
      window.nativeCivilianTraffic.hail(state,a,text);window.nativeCivilianTraffic.hail(state,b,mining?'Understood. Watching your mining beam.':'Acknowledged. Safe travels.');
      window.nativeShipComms?.exchangeRumors?.(state,a,b);
      for(const [crew,partner] of [[a,b],[b,a]])window.nativeCaptainExperiences?.record(crew,'hail',crew.system,at,`We spoke to ${partner.name} on the local channel.`,{who:partner.name});
      event(state,a,'conversation',text,at,{partner:b.id});event(state,b,'conversation','Exchanged a local traffic hail with '+a.name,at,{partner:a.id});
      value.seed=(Math.imul(value.seed,1664525)+1013904223)>>>0;
      const confrontational=s=>!medical(s)&&!window.nativeFactionDefence?.isFaction(s)&&!policy(s).combat.survivalFirst&&window.nativeCivilianCombatAI.traits(s).aggression>.5&&stats(s).capabilities.armed;
      if(mining&&confrontational(a)&&confrontational(b)&&value.seed/4294967296<.15&&window.nativeCivilianTraffic.startDispute(state,a,b,'mining claim and right of way')){value.disputes++;a.socialNextAt=b.socialNextAt=at+240;}
    }
    value.cursor=(value.cursor+12)%local.length;window.nativeSimulationFrame?.count(state,'localSocialPasses');
  }
  function playerFleetAction(state,ship,at){
    // New command decisions read the current flagship pose/system. They cannot
    // depart in the past merely because warp left older NPC events pending.
    at=Math.max(at,now(state));
    const order=ship.fleetOrder||={mode:'hold',system:ship.system,x:ship.x,y:ship.y};
    if(ship.journey){
      const journey=ship.journey;if(at<journey.arrivalAt){schedule(state,ship,journey.arrivalAt);return;}
      const old=ship.system;ship.system=journey.destination;Object.assign(ship,journey.to);
      ship.heading=Math.atan2(journey.galaxyTo.y-journey.galaxyFrom.y,journey.galaxyTo.x-journey.galaxyFrom.x);
      ship.lastJourney={...journey,progress:1,arrivedAt:at};delete ship.journey;delete ship.destinationSystem;
      ship.phase='holding';ship.legs=finite(ship.legs)+1;indexMove(runtime.get(state),ship,old);
    }
    if(order.mode==='cargo'&&!inhabited(state,ship.system)){
      const home=[ship.operatingBase,...initialize(state).config.connectedSystems].find(id=>system(id)&&inhabited(state,id)&&permitted(state,ship,id));
      if(home!=null){task(state,ship,'fleet-cargo','Travel to an inhabited market for cargo work',{system:ship.system,port:ship.port},{system:home,port:home===1?3:0},{returning:true},at);depart(state,ship,at);return;}
      ship.fleetActivity='Waiting for an accessible cargo market';schedule(state,ship,at+15);return;
    }
    if(ship.cargo&&ship.cargo.purchasedBy==null&&window.nativeFleetMissions?.cargoCost(ship)>0)ship.cargo.purchasedBy=ship.id;
    const destination=order.mode==='follow'?Number(state.system):['mine','cargo'].includes(order.mode)?ship.system:Number(order.system);
    const player=playerPosition(state),offset=160+(ship.id%5)*65,angle=(ship.id%8)*Math.PI/4;
    const goal=['protect','raid'].includes(order.mode)&&window.nativeFleetMissions?window.nativeFleetMissions.patrol(state,ship,docking().center(destination,destination===1?3:0)):order.mode==='follow'?{x:player.x+(order.followOffset?.x??Math.cos(angle)*offset),y:player.y+(order.followOffset?.y??Math.sin(angle)*offset)}:
      order.mode==='travel'?docking().center(destination,destination===1?3:0):{x:order.x,y:order.y};
    if(!ship.task||ship.task.kind!=='player-fleet')task(state,ship,'player-fleet','Player fleet orders',
      {system:ship.system,port:ship.port},{system:destination,port:destination===1?3:0},{},at);
    ship.task.status='active';ship.task.destination={system:destination,port:destination===1?3:0};
    if(ship.system!==destination){
      delete ship.fleetFollow;
      delete ship.localLeg;docking().release(state,ship);const journey=createJourney(state,ship,destination,at);
      ship.task.phase='fleet-transit';schedule(state,ship,journey.arrivalAt);return;
    }
    if(ship.cargo?.tons>0&&['mine','raid','cargo'].includes(order.mode)){
      const cargo=ship.cargo,home=cargo.toSystem??ship.operatingBase??1,port=cargo.toPort??(home===1?3:0);
      cargo.toSystem=home;cargo.toPort=port;
      task(state,ship,'fleet-haul','Deliver recovered cargo to a funded refinery',{system:ship.system,port:ship.port},{system:home,port},{fleetCargo:true},at);
      if(home!==ship.system)depart(state,ship,at);else approachDock(state,ship,port,at,'unloading');return;
    }
    if(order.mode==='mine'){
      if(chooseMining(state,ship,at,{autonomous:true})){order.system=ship.task.requirements.miningSystem;delete ship.fleetActivity;return;}
      ship.phase='holding';ship.fleetActivity='Waiting for an unclaimed asteroid and a funded refinery';schedule(state,ship,at+15);return;
    }
    if(order.mode==='cargo'){
      const result=chooseDelivery(state,ship,at,{autonomous:true});
      if(result.ok){order.system=ship.task.destination.system;delete ship.fleetActivity;return;}
      ship.phase='holding';ship.fleetActivity=ship.credits<1?'Waiting for cargo funds':'Waiting for a profitable funded cargo job';schedule(state,ship,at+15);return;
    }
    if(['protect','raid'].includes(order.mode)&&window.nativeFleetMissions){
      window.nativeFleetMissions.orders(state);
      const victim=window.nativeFleetMissions.victim(state,ship);
      if(victim){
        if(Math.hypot(victim.x-ship.x,victim.y-ship.y)<=window.nativeShipLoot.range){
          const result=window.nativeShipLoot.raid(state,ship,victim);delete order.targetId;
          ship.fleetActivity=result.ok?(result.tons?'Cargo secured; returning to a refinery':'Latinum secured; resuming patrol'):result.error;
          schedule(state,ship,at+.1);return;
        }
        if(!ship.localLeg)localLeg(state,ship,{x:victim.x+120,y:victim.y+40},at,'fleet-boarding',true);
        else if(arriveLeg(state,ship,at))delete ship.localLeg;
        schedule(state,ship,Math.min(ship.nextActionAt||at+2,at+2));return;
      }
      const target=window.nativeFleetMissions.target(state,ship);
      if(target&&respondToThreat(state,ship,target,at))return;
      delete ship.fleetActivity;
    }
    if(order.mode==='follow'&&window.nativeFleetMissions?.canFollow(state,ship,goal)){
      docking().release(state,ship);delete ship.dockIntent;delete ship.dockingMove;
      delete ship.localLeg;delete ship.navigationRequest;delete ship.trafficControl;runtime.get(state)?.navigation?.delete(ship);
      ship.fleetFollow={version:1};ship.phase='cruise';ship.task.phase='fleet-escort';schedule(state,ship,at+2);return;
    }
    delete ship.fleetFollow;
    if(ship.localLeg){
      if(order.mode==='follow'&&Math.hypot(ship.localLeg.goal.x-goal.x,ship.localLeg.goal.y-goal.y)>220){delete ship.localLeg;}
      else if(!arriveLeg(state,ship,at)){if(order.mode==='follow')schedule(state,ship,Math.min(ship.nextActionAt,at+2));return;}
      else {delete ship.localLeg;window.nativeShipMotion.stop(ship,{preserveImpulse:true});}
    }
    if(order.mode==='park'&&Math.hypot(goal.x-ship.x,goal.y-ship.y)<8){order.mode='hold';order.x=ship.x;order.y=ship.y;}
    if(order.mode==='travel'){
      // Travel orders hold at an unobstructed arrival stand-off, without inventing a port job.
      order.mode='hold';order.x=ship.x;order.y=ship.y;
    }
    if(order.mode==='hold'||Math.hypot(goal.x-ship.x,goal.y-ship.y)<90){if(['protect','raid'].includes(order.mode))order.patrolIndex=(order.patrolIndex||0)+1;ship.phase='holding';ship.task.phase='fleet-hold';schedule(state,ship,at+(['follow','protect','raid'].includes(order.mode)?2:10));return;}
    if(!localLeg(state,ship,goal,at,'fleet-follow',true)){ship.phase='holding';ship.task.phase='fleet-blocked';schedule(state,ship,at+5);return;}
    if(['follow','protect','raid'].includes(order.mode))schedule(state,ship,Math.min(ship.nextActionAt,at+2));
  }
  function action(state,ship,at){
    if(['destroyed','disabled'].includes(ship.phase)){interrupt(state,ship,ship.phase,at);return;}
    if(ship.scriptedDemo||ship.disputeId||ship.retaliationId||['fighting','ore-theft'].includes(ship.phase)){schedule(state,ship,now(state)+5);return;}
    if(window.nativeNpcPrometheus?.active(ship)){schedule(state,ship,now(state)+1);return;}
    const job=ship.task;
    if(job?.phase==='fleet-refit'){
      if(!commissionFleetHull(state,ship,at))schedule(state,ship,Math.max(at,now(state))+1);
      return;
    }
    const responseTarget=ship.factionResponse && (window.nativeFactionDefence?.engagement(state,ship)||window.nativeCaptainContracts?.collectionTarget(state,ship));
    if(ship.factionResponse&&!responseTarget){resumeWork(state,ship,'System defence contact ended');return;}
    if(ship.navigationRequest){if(ship.navigationRequest.taskId===job?.id&&(job.status==='active'||ship.navigationRequest.phase==='parking'&&ship.dockingMove)){advanceNavigation(state,ship,at);return;}delete ship.navigationRequest;runtime.get(state)?.navigation?.delete(ship);}
    if(ship.factionResponse){
      const collecting=ship.factionResponse.collection && !window.nativeFactionDefence?.engagement(state,ship);
      respondToThreat(state,ship,responseTarget,at);
      if(collecting&&ship.factionResponse)ship.factionResponse.collection=true;
      return;
    }
    if(ship.playerOwned&&!(job?.status==='active'&&['mining','fleet-haul','fleet-cargo','freight','trade'].includes(job.kind))){playerFleetAction(state,ship,at);return;}
    if(ship.travelResume){if(ship.localLeg&&!arriveLeg(state,ship,at))return;localTravelLeg(state,ship,at);return;}
    if(job?.phase==='mining-departure'){
      if(at<job.requirements.departureAt){schedule(state,ship,job.requirements.departureAt);return;}
      const rock=rockById(job.requirements.rockId,ship.system);if(!rock||gone(state,rock.slotId)){interrupt(state,ship,'Reserved expedition resource unavailable',at);return;}
      docking().release(state,ship);delete ship.dockIntent;
      const journey=createJourney(state,ship,job.requirements.miningSystem,at);job.phase='mining-transit';schedule(state,ship,journey.arrivalAt);event(state,ship,'departure','Departed for the reserved prospect expedition',at);return;
    }
    if(job?.phase==='corridor-survey'){
      if(!arriveLeg(state,ship,at))return;delete ship.localLeg;window.nativeShipMotion.stop(ship);job.phase='corridor-watch';ship.phase='holding';
      event(state,ship,'corridor-watch','Inspecting the prospect and monitoring local traffic',at);window.nativeCivilianTraffic.hail(state,ship,'Traffic watch on station. Report any distress.');schedule(state,ship,at+25);return;
    }
    if(job?.phase==='corridor-watch'){if(job.destination.system===ship.system)approachDock(state,ship,job.destination.port,at,'unloading');else depart(state,ship,at);return;}
    if(job?.phase==='fleet-patrol'){
      if(!arriveLeg(state,ship,at))return;
      delete ship.localLeg;window.nativeShipMotion.stop(ship,{preserveImpulse:true});ship.patrolLegs=finite(ship.patrolLegs)+1;
      job.status='completed';job.phase='completed';job.progress=1;job.completedAt=at;ship.phase='holding';schedule(state,ship,at+4);return;
    }
    if(ship.combatReturn){
      if(ship.combatReturn.phase==='repairing'&&!ship.localLeg){returnPaidRepair(state,ship,at);return;}
      if(!ship.localLeg||!arriveLeg(state,ship,at))return;
      if(ship.combatReturn.phase==='repairing'){
        ship.port=ship.combatReturn.port;delete ship.localLeg;ship.phase='docked';
        if(!atBerth(state,ship)){schedule(state,ship,at+3);return;}
      }
      const recovery=ship.combatReturn;delete ship.combatReturn;delete ship.localLeg;ship.phase='docked';job.phase=recovery.phase;schedule(state,ship,at+Math.max(.01,recovery.remaining));return;
    }
    if(job?.kind==='medical'&&job.status==='active'){medicalAction(state,ship,at);return;}
    if(ship.dockingMove){
      if(!ship.localLeg||!arriveLeg(state,ship,at))return;
      const next=ship.dockingMove.resumeAt;delete ship.localLeg;delete ship.dockingMove;docking().parked(state,ship);ship.phase='docked';schedule(state,ship,Math.max(at+.01,finite(next,at)));return;
    }
    if(ship.needsDockRecovery){
      delete ship.needsDockRecovery;const resumeAt=ship.dockRecoveryResumeAt;delete ship.dockRecoveryResumeAt;
      if(job?.phase==='loading'||job?.phase==='unloading'){approachDock(state,ship,job.phase==='loading'?job.origin.port:job.destination.port,at,job.phase);return;}
      if(job&&(job.status!=='active'||job.phase==='idle'||job.phase==='repairing')){
        schedule(state,ship,Math.max(at+.01,finite(resumeAt,at)));park(state,ship,at);return;
      }
    }
    if(job?.phase==='holding-flight'){
      if(!arriveLeg(state,ship,at))return;delete ship.localLeg;ship.phase='docked';job.phase='dock-queue';schedule(state,ship,at+3);return;
    }
    if(job?.phase==='dock-queue'){approachDock(state,ship,ship.dockIntent.port,at,ship.dockIntent.handling);return;}
    if(job?.status==='blocked'&&job.phase==='payment-idle'){if(ship.cargo)recoverPayment(state,ship,at);else choose(state,ship,at);return;}
    if(!job||job.status!=='active'){choose(state,ship,at);return;}
    if(job.phase==='pickup-flight'){if(!arriveLeg(state,ship,at))return;ship.port=job.origin.port;if(!atBerth(state,ship)){approachDock(state,ship,job.origin.port,at,'loading');return;}delete ship.localLeg;job.phase='loading';ship.phase='docked';schedule(state,ship,at+initialize(state).config.handlingSeconds);return;}
    if(job.phase==='loading'){load(state,ship,at);return;}
    if(job.phase==='loaded'){depart(state,ship,at);return;}
    if(job.phase==='mining-transit'){
      const journey=ship.journey;if(!journey){interrupt(state,ship,'Mining journey unavailable',at);return;}
      const oldSystem=ship.system;ship.system=journey.destination;Object.assign(ship,journey.to);ship.lastJourney={...journey,progress:1,arrivedAt:at};delete ship.journey;delete ship.destinationSystem;ship.legs=finite(ship.legs)+1;indexMove(runtime.get(state),ship,oldSystem);
      const rock=rockById(job.requirements.rockId,ship.system);
      if(!rock||state.minedAsteroids?.includes(rock.slotId)||state.destroyedAsteroids?.includes(rock.slotId)){
        interrupt(state,ship,'Reserved asteroid depleted before arrival',at);returnToBase(state,ship,ship.operatingBase,at);return;
      }
      event(state,ship,'arrival',`Arrived at the reserved asteroid in ${system(ship.system)?.name}; no civilian port visit`,at);
      localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,'mining-flight');return;
    }
    if(job.phase==='transit'){
      const journey=ship.journey;if(!journey){depart(state,ship,at);return;}
      const oldSystem=ship.system;ship.system=journey.destination;Object.assign(ship,journey.to);ship.heading=Math.atan2(journey.galaxyTo.y-journey.galaxyFrom.y,journey.galaxyTo.x-journey.galaxyFrom.x);
      ship.lastJourney={...journey,progress:1,arrivedAt:at};ship.journey=null;ship.destinationSystem=null;ship.legs=finite(ship.legs)+1;indexMove(runtime.get(state),ship,oldSystem);
      if(job.requirements.fleetPatrol&&window.nativeFactionFleets?.militaryResidence(state,ship)){
        job.status='completed';job.phase='completed';job.progress=1;job.completedAt=at;ship.phase='holding';schedule(state,ship,at+.01);
        event(state,ship,'arrival',`Arrived at ${system(ship.system)?.name} for territorial patrol`,at);return;
      }
      event(state,ship,'arrival',`Arrived at ${system(ship.system)?.name}; approaching destination dock`,at);approachDock(state,ship,job.destination.port,at,'unloading');return;
    }
    if(job.phase==='approaching'){
      if(!arriveLeg(state,ship,at))return;ship.port=job.destination.port;if(!atBerth(state,ship)){approachDock(state,ship,job.destination.port,at,'unloading');return;}ship.phase='docked';delete ship.localLeg;job.phase='unloading';event(state,ship,'docked',`Docked at ${system(ship.system)?.name}${ship.system===1?' / '+window.nativeSolEconomy.names[ship.port]:''}`,at);if(job.requirements.fleetRefit){job.phase='fleet-refit';schedule(state,ship,at);return;}if(job.kind==='repair-supply'){window.nativeShipRepairs?.restock(state,ship);finish(state,ship,at);}else if(job.kind==='reposition'||job.requirements.returning)finish(state,ship,at);else schedule(state,ship,at+initialize(state).config.handlingSeconds);return;
    }
    if(job.phase==='waiting-payment'){
      // Migration can fund an old waiting delivery. Its own incoming reservation
      // must not make the already agreed buyer look unavailable to renegotiation.
      if(initialize(state).reservations[job.id]?.destinationReserved)depart(state,ship,at);
      else recoverPayment(state,ship,at);return;
    }
    if(job.phase==='unloading'){unload(state,ship,at);return;}
    if(job.phase==='mining-flight'){
      if(!arriveLeg(state,ship,at))return;
      const rock=rockById(job.requirements.rockId,ship.system);
      if(!rock||gone(state,rock.slotId)){interrupt(state,ship,'resource unavailable',at);return;}
      if(Math.hypot(ship.x-rock.x,ship.y-rock.y)>300){localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,'mining-flight');return;}
      delete ship.localLeg;
      if(job.requirements.workAt>at){job.phase='mining-survey';ship.phase='holding';schedule(state,ship,job.requirements.workAt);return;}
      beginMining(state,ship,rock,at);return;
    }
    if(job.phase==='mining-survey'){
      const rock=rockById(job.requirements.rockId,ship.system);if(!rock||gone(state,rock.slotId)){interrupt(state,ship,'resource unavailable',at);return;}
      if(at<job.requirements.workAt){schedule(state,ship,job.requirements.workAt);return;}
      if(Math.hypot(ship.x-rock.x,ship.y-rock.y)>300){localLeg(state,ship,{x:rock.x+110,y:rock.y+40},at,'mining-flight');return;}
      beginMining(state,ship,rock,at);return;
    }
    if(job.phase==='mining'){mine(state,ship,at);return;}
    if(job.phase==='collecting'){const rock=rockById(job.requirements.rockId,ship.system);if(rock)claimMined(state,ship,rock,at);else interrupt(state,ship,'resource unavailable',at);return;}
    if(job.phase==='repairing'){ship.hull=job.requirements.hull;ship.shields=job.requirements.shields;event(state,ship,'repaired','Paid repair completed',at);window.nativeCaptainExperiences?.record(ship,'repaired',ship.system,at,'We paid the yard to repair our ship.');finish(state,ship,at);return;}
    if(job.phase==='idle'){if(ship.activityOfferUntil>=at){job.status='completed';job.phase='completed';job.completedAt=at;choose(state,ship,at);}else finish(state,ship,at);return;}
    choose(state,ship,at);
  }
  function beginMining(state,ship,rock,at){const tool=window.nativeAsteroidCombat.miningProfile(state,ship,rock);if(!window.nativeAsteroidCombat.miningAccess(rock,tool).ok){interrupt(state,ship,'Mining laser tier is too low',at);return;}ship.miningTierVersion=1;const job=ship.task;job.phase='mining';ship.phase='mining';ship.miningStartedAt=at;ship.miningSourceX=ship.x;ship.miningSourceY=ship.y;ship.miningToolProfile=tool;const timing=window.nativeAsteroidCombat.timingFor(ship.miningToolProfile);schedule(state,ship,at+(rock.oreType==='deuranium'?2/(ship.miningToolProfile?.speed||1):timing.cutSeconds));}
  function playerPosition(state){return state.system===1&&window.vexedSolFlight?.shipPosition?window.vexedSolFlight.shipPosition(state):{x:finite(state.x),y:finite(state.y)};}
  function detail(state,ship,prepared){
    if(!ship||['destroyed','disabled'].includes(ship.phase))return 'inactive';if(ship.journey||ship.phase==='warp')return 'transit';
    if(window.nativeShipDetail)return window.nativeShipDetail.isDetailed(state,ship,{category:'civilian',pose:prepared||localPose(state,ship)})?'detailed':'distant';
    const p=playerPosition(state),radius=initializeConfig(state).detailedRadius,pose=prepared||localPose(state,ship);return ship.system===state.system&&!state.landed&&Math.hypot(pose.x-p.x,pose.y-p.y)<=radius?'detailed':'distant';
  }
  function sample(state,ship,at,prepared){
    const moving=ship.localLeg&&(ship.task?.status==='active'||ship.dockingMove||ship.factionResponse);
    const reuse=moving&&prepared?.sampledLeg===ship.localLeg&&prepared.sampledAt===at;
    const before=moving&&!reuse?{x:ship.x,y:ship.y,heading:ship.heading,system:ship.system,shipType:ship.shipType,speed:ship.speed,vx:ship.vx,vy:ship.vy}:null;
    if(reuse){Object.assign(ship,{x:prepared.x,y:prepared.y,heading:prepared.heading,speed:prepared.speed,vx:prepared.vx,vy:prepared.vy,previousX:prepared.previousX,previousY:prepared.previousY});
      for(const key of ['motionKick','motionSpin'])if(prepared[key])ship[key]=prepared[key];else delete ship[key];
    }else if(moving)window.nativeShipMotion.sampleLeg(ship,ship.localLeg,at);
    if(ship.journey){ship.journey.progress=clamp((at-ship.journey.departedAt)/ship.journey.duration,0,1);ship.timer=Math.max(0,ship.journey.arrivalAt-at);}
    if(ship.task){const job=ship.task;job.progress=job.status==='completed'?1:['transit','mining-transit'].includes(job.phase)?.2+(ship.journey?.progress||0)*.6:job.phase==='approaching'?.85:job.phase==='unloading'?.95:job.phase==='mining'?.5:0;}
    if(moving){const systems=window.nativeShipSystems;if(systems?.sampledShip)systems.sampledShip(state,ship,'civilian',ship.system,before);else systems?.refreshShip?.(state,ship,'civilian',ship.system);}
  }
  function advance(state,dt){
    if(window.nativeSimulation.blocked()||!Number.isFinite(dt)||dt<=0)return;
    window.nativeSolTraffic?.reconcile(state);
    const population=state.civilianTraffic?.population;
    if(population?.reductionPending&&now(state)>=population.nextReductionAt)window.nativeCivilianPopulation?.reconcile(state);
    const started=performance.now(),life=initialize(state),rt=runtime.get(state),at=now(state),m=rt.stats;m.detailedShips=0;m.distantUpdates=0;m.scheduledEvents=0;
    window.nativeFleetMissions?.initialize(state);
    if(access())auditAccess(state,life,rt);
    advanceEconomy(state,at);
    const activityPass=life.activity?.passes||0,activityStarted=performance.now();advanceActivity(state,life,rt,at);
    if((life.activity?.passes||0)!==activityPass){const metrics=rt.activityMetrics||={passes:0,maxMs:0,totalMs:0};const elapsed=performance.now()-activityStarted;metrics.passes++;metrics.totalMs+=elapsed;metrics.maxMs=Math.max(metrics.maxMs,elapsed);}
    advanceCorridors(state,at);
    const origin=playerPosition(state),radius=window.nativeShipDetail?.radius(state)||life.config.detailedRadius;
    const area=window.nativeShipDetail?.bounds(state)||{minX:origin.x-radius,minY:origin.y-radius,maxX:origin.x+radius,maxY:origin.y+radius};
    const local=window.nativeShipSystems?.query?[...new Map((window.nativeShipDetail?.areas(state)||[area]).flatMap(a=>window.nativeShipSystems.query(state,{...a,categories:['civilian']}).bystanders).map(d=>[d.id,d])).values()]:Array.from(rt.bySystem.get(state.system)||[],id=>rt.byId.get(id));
    // Sample the player and explicit mission neighborhoods, independently of
    // artwork, camera position or opening the map.
    for(const target of local){const ship=target.entity||target,prepared=target.entity?target:undefined;if(detail(state,ship,prepared)!=='detailed'||ship.scriptedDemo||ship.disputeId||ship.retaliationId)continue;sample(state,ship,at,prepared);m.detailedShips++;}
    let popped=0;const frame=window.nativeSimulationFrame?.current(state),work=frame&&rt.interactive?(frame.civilianWork||={ms:0}):null;
    // Admit a bounded share of explicit commands through this same task owner.
    // Due owned mining/haul steps use their original event timestamp and the
    // same transaction owner. Neither early completion nor warp starvation.
    const fleetIds=state.fleetCommand?.ships||[],fleetLimit=Math.min(2,Math.floor(life.config.eventBudget/2));let fleetActions=0;
    for(let checked=0;checked<Math.min(32,fleetIds.length)&&fleetActions<fleetLimit;checked++){
      const cursor=(rt.fleetCursor||0)%fleetIds.length;rt.fleetCursor=cursor+1;
      const ship=rt.byId.get(Number(fleetIds[cursor])),job=ship?.task;
      if(!ship?.playerOwned||!ship.fleetOrder||!Number.isFinite(ship.nextActionAt)||ship.nextActionAt>at||ship.hull<=0||['disabled','destroyed'].includes(ship.phase)||ship.retaliationId||ship.disputeId||ship.scriptedDemo||window.nativeNpcPrometheus?.active(ship))continue;
      if(job?.status==='active'&&['medical','freight','trade','repair'].includes(job.kind))continue;
      if(work&&work.ms>=2)break;
      if(window.nativeSimulationFrame?.take&&!window.nativeSimulationFrame.take(state,'civilianEvents',life.config.eventBudget))break;
      const actionAt=window.nativeFleetMissions?.working(ship)?ship.nextActionAt:at;
      const actionStarted=performance.now();sample(state,ship,actionAt);action(state,ship,actionAt);if(work)work.ms+=performance.now()-actionStarted;
      fleetActions++;m.scheduledEvents++;if(detail(state,ship)!=='detailed')m.distantUpdates++;
    }
    while(rt.heap.length&&rt.heap[0].at<=at&&m.scheduledEvents<life.config.eventBudget&&popped++<life.config.eventBudget*4){
      if(work&&work.ms>=2)break;
      if(window.nativeSimulationFrame?.take&&!window.nativeSimulationFrame.take(state,'civilianHeapPops',life.config.eventBudget*4))break;
      const due=pop(rt.heap),ship=rt.byId.get(due.id);if(!ship||due.token!==ship.lifeScheduleToken||ship.nextActionAt===null)continue;
      if(window.nativeSimulationFrame?.take&&!window.nativeSimulationFrame.take(state,'civilianEvents',life.config.eventBudget)){push(rt.heap,due);break;}
      const actionStarted=performance.now();sample(state,ship,due.at);action(state,ship,due.at);if(work)work.ms+=performance.now()-actionStarted;m.scheduledEvents++;if(detail(state,ship)!=='detailed')m.distantUpdates++;
    }
    // Budget exhaustion leaves exact saved deadlines pending, rather than dropping
    // work or recursively running an unbounded multi-day catch-up loop.
    m.backlog=rt.heap.length&&rt.heap[0].at<=at?rt.heap.filter(e=>e.at<=at).length:0;m.pendingEvents=rt.heap.length;m.simulationMs=performance.now()-started;
    life.metrics={...m,totalEvents:finite(life.metrics.totalEvents)+m.scheduledEvents};rt.lastNow=at;
  }
  function advanceEconomy(state,at){
    const life=initialize(state);if(life.config.economyEnabled===false)return;
    let cycles=0;
    while(life.nextEconomyAt<=at&&cycles++<life.config.economyBudget){
      if(window.nativeSimulationFrame?.take&&!window.nativeSimulationFrame.take(state,'civilianEconomy',life.config.economyBudget))break;
      const ledger=life.economicLedger,scale=life.config.economyInterval/30;
      // Households are an explicit external sector: their consumption removes
      // goods and pays the treasury. Offworld extraction/manufacture creates
      // specialty exports; Sol's existing production is not run a second time.
      for(const id of life.config.connectedSystems){if(!inhabited(state,id))continue;const m=market(state,id,id===1?3:0);
        const populationScale=m.populationScale||1;
        if(id!==1){const made=Math.max(0,Math.min(Math.floor(12*scale*populationScale),300*populationScale-finite(m.stock[m.specialty])));m.stock[m.specialty]+=made;ledger.produced[m.specialty]+=made;}
        for(let good=0;good<costs.length;good++)if(good!==m.specialty||minerals()&&good===0){
          const used=Math.min(Math.floor((minerals()&&good===0?12:4)*scale*populationScale),available(m,good)),payment=used*Math.ceil(costs[good]*1.35);
          m.stock[good]-=used;m.credits+=payment;ledger.consumed[good]+=used;ledger.householdSpending+=payment;
        }
        m.lastEconomyAt=life.nextEconomyAt;
      }
      ledger.cycles++;ledger.lastAt=life.nextEconomyAt;life.nextEconomyAt+=life.config.economyInterval;
    }
  }
  function find(state,id){initialize(state);return runtime.get(state).byId.get(Number(id))||null;}
  function members(state,systemId=state.system){initialize(state);const rt=runtime.get(state);let view=rt.memberViews.get(systemId);if(!view){view=Object.freeze(Array.from(rt.bySystem.get(systemId)||[],id=>rt.byId.get(id)).filter(Boolean));rt.memberViews.set(systemId,view);}return view;}
  function membershipRevision(state,systemId=state.system){initialize(state);const rt=runtime.get(state);return rt.collectionRevision+':'+(rt.systemRevisions.get(systemId)||0);}
  function invalidateMembership(state){const rt=runtime.get(state);if(rt)rt.collectionRevision=-1;}
  function transits(state){initialize(state);const rt=runtime.get(state);return rt.transitView||=Object.freeze(Array.from(rt.transit));}
  function mobile(state,systemId){initialize(state);const rt=runtime.get(state);if(systemId===undefined)return rt.mobileView||=Object.freeze(Array.from(rt.mobile));let view=rt.mobileSystemViews.get(systemId);if(!view){view=Object.freeze(Array.from(rt.mobileSystems.get(systemId)||[]));rt.mobileSystemViews.set(systemId,view);}return view;}
  function controlled(state){initialize(state);const rt=runtime.get(state);return rt.controlledView||=Object.freeze(Array.from(rt.controlled));}
  function mining(state){initialize(state);const rt=runtime.get(state);return rt.minerView||=Object.freeze(Array.from(rt.miners));}
  function observeMotion(state,ship){const rt=runtime.get(state);if(rt)updateTransit(rt,ship);}
  const pathDistance=points=>points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-points[i].x,p.y-points[i].y),0);
  function journeySample(j,at){
    const progress=clamp((at-j.departedAt)/j.duration,0,1),points=j.waypoints||[j.galaxyFrom,j.galaxyTo];let distance=progress*(Number.isFinite(j.distance)?j.distance:pathDistance(points));
    for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1],length=Math.hypot(b.x-a.x,b.y-a.y);if(distance<=length||i===points.length-2){const p=length?clamp(distance/length,0,1):1;return {x:a.x+(b.x-a.x)*p,y:a.y+(b.y-a.y)*p,index:i,heading:Math.atan2(b.y-a.y,b.x-a.x)};}distance-=length;}
  }
  function remainingWaypoints(point,points,nextIndex=1){
    if(!points)return null;let best=null;for(let i=Math.max(0,nextIndex-1);i<points.length-1;i++){const a=points[i],b=points[i+1],dx=b.x-a.x,dy=b.y-a.y,q=dx*dx+dy*dy,t=q?clamp(((point.x-a.x)*dx+(point.y-a.y)*dy)/q,0,1):1,distance=Math.hypot(point.x-a.x-dx*t,point.y-a.y-dy*t);if(!best||distance<best.distance)best={index:i,distance};}
    return [{...point},...points.slice((best?.index??points.length-2)+1).map(p=>({...p}))];
  }
  const travelHeading=(state,ship)=>ship.journey?journeySample(ship.journey,now(state)).heading:ship.heading;
  function galaxyPosition(state,ship){
    if(ship.journey){const {x,y}=journeySample(ship.journey,now(state));return {x,y};}
    const a=anchor(ship.system),pose=localPose(state,ship);return {x:a.x+pose.x,y:a.y+pose.y};
  }
  function localPose(state,ship){const pose={x:ship.x,y:ship.y,heading:ship.heading,speed:ship.speed,motionKick:ship.motionKick,motionSpin:ship.motionSpin};if(ship.localLeg)window.nativeShipMotion.sampleLeg(pose,ship.localLeg,Math.min(now(state),ship.nextActionAt));return pose;}
  function descriptor(state,ship){const pose=localPose(state,ship);return {id:ship.id,category:'civilian',entity:ship,name:ship.name,role:ship.role,faction:ship.ownerGovernmentId,system:ship.system,x:pose.x,y:pose.y,heading:pose.heading,detail:detail(state,ship),galaxy:galaxyPosition(state,ship),location:{kind:ship.journey?'transit':'local',system:ship.system,port:ship.port},task:ship.task||null,journey:ship.journey||null,events:ship.recentEvents,nextActionAt:ship.nextActionAt};}
  function descriptors(state){initialize(state);return state.civilianTraffic.ships.map(ship=>descriptor(state,ship));}
  function inspect(state,id){const ship=find(state,id);if(!ship)return null;const d=descriptor(state,ship);return {id:ship.id,name:ship.name,category:'civilian',system:d.system,role:ship.role,faction:ship.ownerGovernmentId,home:ship.homeBase,location:d.location,galaxy:d.galaxy,detail:d.detail,
    docking:docking().inspect(state,ship),task:ship.task,journey:ship.journey||null,lastJourney:ship.lastJourney||null,cargo:ship.cargo,oreHold:ship.oreHold,credits:ship.credits,hull:ship.hull,shields:ship.shields,equipment:ship.weaponLoadout||ship.weapons,events:ship.recentEvents,nextActionAt:ship.nextActionAt};}
  function startDemo(state){
    initialize(state);const ships=state.civilianTraffic.ships;
    let ship=ships.find(s=>s.lifeDemoName==='ISS Meridian');
    if(!ship)ship=ships.find(s=>s.id===2&&!['destroyed','disabled'].includes(s.phase))||ships.find(s=>s.role==='freight'&&!['destroyed','disabled'].includes(s.phase));
    if(!ship)return {ok:false,error:'No operational existing freighter is available.'};
    ship.lifeDemoName='ISS Meridian';ship.name='ISS Meridian';
    if(ship.task?.status==='active'&&['freight','trade'].includes(ship.task.kind))return {ok:true,resumed:true,id:ship.id,name:ship.name,origin:ship.task.origin,destination:ship.task.destination,tons:ship.task.requirements.tons,good:ship.task.requirements.good,taskId:ship.task.id};
    if(ship.journey||ship.cargo||ship.task?.status==='active'&&!['idle','selecting'].includes(ship.task.phase))return {ok:false,error:'The demonstration freighter is still working; inspect its current delivery.',id:ship.id};
    release(state,ship);
    const source=market(state,ship.system,ship.system===1?ship.port||3:0),to=ship.system===1?initialize(state).config.connectedSystems.find(id=>id!==1):1;
    let good=5;if(available(source,good)<1||ship.credits<costs[good])good=costs.findIndex((cost,g)=>available(source,g)>=1&&ship.credits>=cost);
    if(good<0)return {ok:false,error:'The freighter needs available stock and purchase funds.',id:ship.id};
    const result=startDelivery(state,ship.id,{fromSystem:ship.system,fromPort:source.port,toSystem:to,toPort:to===1?3:0,good,tons:4,reason:'Dev delivery demonstration using owned credits and real port stock'});
    return {...result,id:ship.id,name:ship.name,sourceBefore:source.stock[good],destinationBefore:market(state,to,to===1?3:0).stock[good]};
  }
  const metrics=state=>({...initialize(state).metrics});
  const configure=options=>{callbacks={...callbacks,...options};};
  function visit(state,id){const ship=find(state,id);return ship?callbacks.visit?.(state,ship,{galaxy:galaxyPosition(state,ship)})??{ok:false,error:'Local visitor is not configured'}:{ok:false,error:'Ship unavailable'};}
  function registerRole(name,policy){if(typeof name!=='string'||typeof policy!=='function')throw new TypeError('Role needs a name and decision function');roles.set(name,policy);}
  function refreshLocation(state,ship){initialize(state);indexMove(runtime.get(state),ship);}
  function mineralQuote(state,type,port,tons=1){
    const ore=minerals()?.ores[type],amount=Number(tons);
    if(!ore||!Number.isSafeInteger(amount)||amount<1)return {ok:false,error:'Choose a valid mineral amount.'};
    const m=market(state,state.system,port),good=oreGood(type),unit=minerals().orePrice(state.system,type),payment=unit*amount;
    const held=minerals().held(state,type),maximum=Math.max(0,Math.floor(Math.min(held,availableFunds(m)/unit,9999-m.stock[good]-m.incoming[good])));
    return {ok:true,type,name:ore.name,good,tons:amount,unit,total:payment,held,maximum,funded:availableFunds(m)>=payment,room:m.stock[good]+m.incoming[good]+amount<=9999};
  }
  function sellMineral(state,type,port,tons=1){
    const quote=mineralQuote(state,type,port,tons);if(!quote.ok)return quote;
    const result=exchange(state,market(state,state.system,port),state,{good:quote.good,tons:quote.tons,payment:quote.total,buy:false,player:true,mineral:type});
    return result.ok?{...result,message:`Sold ${quote.tons} ${quote.name} to the local refinery for ${quote.total} latinum.`}:result;
  }
  function refineDeuranium(state,port,tons=1){
    if(!minerals()||!inhabited(state,state.system)||!portsIn(state,state.system).includes(Number(port)))return {ok:false,error:'Reach an inhabited refinery port.'};
    if(!Number.isSafeInteger(tons)||tons<1||minerals().held(state,'deuranium')<tons)return {ok:false,error:'Not enough raw deuranium ore.'};
    state.minerals.deuranium-=tons;state.deuranium=finite(state.deuranium)+tons;
    const ledger=initialize(state).economicLedger;ledger.playerMineralsRefined||={};ledger.playerMineralsRefined.deuranium=finite(ledger.playerMineralsRefined.deuranium)+tons;
    return {ok:true,tons,message:`Refined ${tons} deuranium ore into repair supplies.`};
  }
  function upgradeMinerals(state,kind,port){
    const quote=minerals()?.upgradeQuote(state,kind);if(!quote)return {ok:false,error:'Unknown mineral technology.'};
    if(quote.level>=quote.max)return {ok:false,error:'This hull already has the maximum upgrade.'};
    if(window.nativeShipyardRefits&&!window.nativeShipyardRefits.canMineralUpgrade(state))return {ok:false,error:'Hull refit budget reached. Reconfigure your build at Mars Orbital Shipyard.'};
    if(finite(state.latinum)<quote.price||Object.entries(quote.materials).some(([ore,n])=>minerals().held(state,ore)<n))return {ok:false,error:'The upgrade requires the listed minerals and latinum.'};
    const m=market(state,state.system,port),before=window.nativeShipDefinitions.forEntity(state),ledger=initialize(state).economicLedger;
    ledger.technologyMineralsConsumed||={};
    for(const [ore,n] of Object.entries(quote.materials)){
      if(ore==='dilithium')state.dilithium=minerals().held(state,ore)-n;else{state.minerals||={};state.minerals[ore]=minerals().held(state,ore)-n;}
      ledger.technologyMineralsConsumed[ore]=finite(ledger.technologyMineralsConsumed[ore])+n;
    }
    state.latinum-=quote.price;m.credits+=quote.price;state.mineralUpgrades||={};state.mineralUpgrades[state.shipType]||={};state.mineralUpgrades[state.shipType][kind]=quote.level+1;
    const after=window.nativeShipDefinitions.forEntity(state);state.hull+=Math.max(0,after.hull-before.hull);state.shields+=Math.max(0,after.shields-before.shields);
    window.nativeShipSystems?.refreshShip?.(state,state,'player',state.system);
    return {ok:true,message:quote.name+' level '+(quote.level+1)+' installed on this hull.'};
  }
  function reroute(state,ship,leg){
    initialize(state);if(!ship.localLeg||ship.journey||!(ship.task?.status==='active'||ship.dockingMove)||leg.valid===false)return false;
    const due=leg.startedAt+leg.duration,following=ship.playerOwned&&ship.fleetOrder?.mode==='follow';
    ship.localLeg=leg;schedule(state,ship,following?Math.min(due,ship.nextActionAt??Infinity,now(state)+.25):due);return true;
  }
  window.nativeNpcLives={buyPlayerFreightPermit,playerFreightQuote,loadPlayerFreight,deliverPlayerFreight,initialize,prepare,advance,interactive(state,enabled=true){initialize(state);runtime.get(state).interactive=!!enabled;},descriptors,find,members,mobile,controlled,mining,observeMotion,observeCourse,activity(state){const value=state?.civilianTraffic?.life?.activity;return value?{...value,current:value.current?{...value.current}:undefined,assigned:{...value.assigned},assignments:value.assignments.map(a=>({...a,point:{...a.point}})),timing:{...runtime.get(state)?.activityMetrics},course:runtime.get(state)?.activityFocus?{x:runtime.get(state).activityFocus.x,y:runtime.get(state).activityFocus.y,ux:runtime.get(state).activityFocus.ux,uy:runtime.get(state).activityFocus.uy,speed:runtime.get(state).activityFocus.speed,route:runtime.get(state).activityFocus.route?{...runtime.get(state).activityFocus.route}:null}:null}:null;},ready:state=>!!runtime.get(state)&&!runtime.get(state).initializing,revision:membershipRevision,invalidateMembership,transits,queryTransits,travelHeading,systems:state=>{initialize(state);return Array.from(runtime.get(state).bySystem.keys());},galaxyPosition,pose:localPose,detail,inspect,metrics,promoteJourney,resumeJourney,social,registerRole,configure,visit,startDelivery,startDemo,interrupt,reassignBase,transfer,retire,seizeCargo,suspendCombat,respondToThreat,resumeWork,escapeRoute,market,exchange,refreshLocation,availableFunds,demand,mineralQuote,sellMineral,refineDeuranium,upgradeMinerals,reroute,startRescue,
    takeCommsOffer,tradeWithPlayer,tradePrices:Object.freeze(costs.slice()),followFrame,scheduled:state=>{initialize(state);return runtime.get(state).heap.length;}};
  function takeCommsOffer(state,ref,id,save){
    const offer=window.nativeShipComms.offerStatus(state,ref,id);if(!offer.ok)return offer;
    const holder=offer.target.entity,stages=[],owner=window.nativeShipEquipment,oldContacts=state.shipCommunications;
    const layouts=[state,holder].map(h=>({h,layout:h.inventoryLayout===undefined?undefined:JSON.parse(JSON.stringify(h.inventoryLayout))}));
    const refresh=()=>{window.nativeShipSystems?.refreshShip(state,state,'player');window.nativeShipSystems?.refreshShip(state,holder,ref.category);};
    const rollback=()=>{for(const stage of stages.reverse())stage.undo();state.shipCommunications=oldContacts;for(const {h,layout}of layouts){if(layout===undefined)delete h.inventoryLayout;else h.inventoryLayout=layout;}refresh();};
    try{
      if(offer.quantity>0){
        const row=offer.row;let stage;
        if(row.surrenderField){
          stage=ref.category==='tug'?window.nativeSolEconomy.surrenderCargo(state,holder,row.surrenderField,offer.quantity):seizeCargo(state,holder,row.surrenderField,offer.quantity,{surrender:true});
          if(!stage.ok)throw Error(stage.error);
          const [kind,key]=(row.destinationKey||row.key).split(':'),field=kind==='mineral'?'minerals':kind==='freight'?'solFreightHold':null,had=field?Object.hasOwn(state,field):true;
          const destination=field?(state[field]||={}):state,before=destination[key],undo=stage.undo;
          destination[key]=finite(before)+offer.quantity;
          stage={ok:true,undo(){undo();const current=field?state[field]:state;if(before===undefined)delete current[key];else current[key]=before;if(field&&!had)delete state[field];}};
        }else stage=window.nativeFleetTransfers.stage(state,holder,state,row.key,offer.quantity);
        if(!stage.ok)throw Error(stage.error);stages.push(stage);
      }
      if(offer.credits>0){const stage=window.nativeFleetTransfers.stage(state,holder,state,'supply:latinum',offer.credits);if(!stage.ok)throw Error(stage.error);stages.push(stage);}
      const contacts=JSON.parse(JSON.stringify(oldContacts)),contact=contacts.contacts[`${ref.category}:${ref.id}:${ref.generation||0}`];
      const remainder=offer.offer.item?offer.offer.item.quantity-offer.quantity:0;
      contact.extortionOffer=remainder>0?{...offer.offer,item:{...offer.offer.item,quantity:remainder},credits:0}:null;
      contact.acceptedDemands=finite(contact.acceptedDemands)+1;contact.lastTakenAt=now(state);
      const goods=offer.quantity>0?`${Number(offer.quantity.toFixed(3)).toLocaleString()}${offer.row.unit||''} ${offer.row.name}`:'',money=offer.credits>0?`${Number(offer.credits.toFixed(3)).toLocaleString()} latinum`:'';
      const message=`Taken ${[goods,money].filter(Boolean).join(' and ')}. No payment made.${remainder>0?' The rest stays in their offer until you have cargo space.':''}`;
      contacts.history.push({at:now(state),ship:`${ref.category}:${ref.id}:${ref.generation||0}`,name:holder.name,action:'take-offer',text:message});contacts.history=contacts.history.slice(-40);state.shipCommunications=contacts;
      owner.inventoryLayout(state);owner.inventoryLayout(state,holder);refresh();
      const written=(save||(()=>window.nativeSaveStorage.write(state)))();if(!written?.ok)throw Error(written?.error||'Unable to save the surrendered goods.');
      return {ok:true,message,quantity:offer.quantity,credits:offer.credits,partial:remainder>0};
    }catch(error){rollback();return {ok:false,error:error.message};}
  }
  // Voluntary peer trade settles against actual holders, never a fabricated
  // port market. Quoting protects active cargo and unspent job commitments.
  function tradeWithPlayer(state,ref,options,save){
    const offer=window.nativeShipComms.quote(state,ref,options);if(!offer.ok)return offer;
    const holder=offer.holder,oldJournal=holder.captainJournal,oldTrust=holder.captainTrust,oldMoney={player:state.latinum,npc:holder.credits};
    const result=window.nativeFleetTransfers.stage(state,offer.from,offer.to,offer.row.key,offer.quantity);
    if(!result.ok)return result;
    const refresh=()=>{window.nativeShipSystems?.refreshShip(state,state,'player');window.nativeShipSystems?.refreshShip(state,holder,ref.category);};
    try{
      const payment=offer.direction==='buy'?offer.total:-offer.total;
      state.latinum=finite(oldMoney.player)-payment;holder.credits=finite(oldMoney.npc)+payment;
      const verb=offer.direction==='buy'?'sold you':'bought from you';
      const lot=`${offer.quantity}${offer.row.unit||''} ${offer.row.name}`,bars=Number(offer.total.toFixed(3));
      window.nativeCaptainExperiences?.recordPlayer(state,holder,'trade',holder.system,now(state),`We ${verb} ${lot} for ${bars} bars.`,{verb:offer.direction==='buy'?'sold':'bought',lot,bars});
      refresh();const written=(save||(()=>window.nativeSaveStorage.write(state)))();
      if(!written?.ok)throw Error(written?.error||'Unable to save this trade.');
      return {ok:true,destinationKey:result.destinationKey,quantity:offer.quantity,total:offer.total,message:`${offer.direction==='buy'?'Bought':'Sold'} ${offer.quantity.toLocaleString()}${offer.row.unit||''} ${offer.row.name} for ${Number(offer.total.toFixed(3)).toLocaleString()} latinum.`};
    }catch(error){
      if(oldTrust===undefined)delete holder.captainTrust;else holder.captainTrust=oldTrust;
      if(oldJournal===undefined)delete holder.captainJournal;else holder.captainJournal=oldJournal;
      result.undo();if(oldMoney.player===undefined)delete state.latinum;else state.latinum=oldMoney.player;if(oldMoney.npc===undefined)delete holder.credits;else holder.credits=oldMoney.npc;refresh();
      return {ok:false,error:error.message};
    }
  }
})();
