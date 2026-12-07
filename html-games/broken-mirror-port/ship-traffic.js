/* Shared traffic intent and physical contact dispatch for the existing fleet.
   Geometry/integration live in ship-motion; job owners retain their deadlines. */
(() => {
  'use strict';
  const runtimes=new WeakMap(),key=s=>s.category+':'+s.id;
  const motion=()=>window.nativeShipMotion,time=s=>window.nativeSimulation.seconds(s);
  const eligible=e=>e&&e.hull>0&&!e.sporeDrive?.phase&&!window.nativeShipCloak?.collisionPhased(e)&&!e.journey&&!['destroyed','warp','arriving'].includes(e.phase);
  function runtime(state){let rt=runtimes.get(state);if(!rt){rt={plannedAt:-Infinity,offscreenAt:time(state),lastPoses:new Map(),contacts:new Map(),history:[],plans:0,checks:0,describedAt:-1,descriptions:new Map(),checkedLegs:new WeakMap()};runtimes.set(state,rt);}return rt;}
  // Independent systems cannot collide with one another. Keep their existing
  // five-Hz work, but phase its admission across the twelve physical steps.
  function dueSystems(state,rt,at,kind){
    if(!window.nativeCivilianPopulation)return null;
    const field=kind+'Systems',slots=rt[field]||=new Map(),due=new Set();
    for(const system of window.VexedMirrorWorld.systems){
      const phase=(system.id%12)/60,slot=Math.floor((at-phase+1e-8)/.2),previous=slots.get(system.id);
      if(previous===undefined){slots.set(system.id,slot);if(kind==='contacts')(rt.systemContactTimes||=new Map()).set(system.id,at);continue;}
      if(slot>previous){slots.set(system.id,slot);due.add(system.id);}
    }
    return due;
  }
  function descriptor(state,entity,category,at,base){
    const rt=runtime(state);if(rt.describedAt!==at){rt.describedAt=at;rt.descriptions.clear();}
    base||=rt.descriptions.get(entity);
    base||=window.nativeShipDefinitions.describe(state,entity,{category});rt.descriptions.set(entity,base);
    const pose={x:entity.x,y:entity.y,heading:entity.heading,speed:entity.speed,vx:entity.vx,vy:entity.vy,motionKick:entity.motionKick,motionSpin:entity.motionSpin},leg=entity.localLeg||entity.lifeLeg;
    if(leg)motion().sampleLeg(pose,leg,at);
    return {...base,entity,x:pose.x,y:pose.y,heading:pose.heading,speed:pose.speed,vx:pose.vx||0,vy:pose.vy||0,
      previousX:pose.previousX??pose.x,previousY:pose.previousY??pose.y,hull:entity.hull,shields:entity.shields,
      radii:window.nativeShipDefinitions.surfaceRadii(base.dimensions,entity.shields>0,base.definition),angularVelocity:motion().spinSample(pose.motionSpin,at).velocity,at};
  }
  function fleet(state,at,systems=null,forecast=true){
    const area=window.nativeShipDetail?.region(state);
    if(area)return [...new Map(window.nativeShipDetail.areas(state).flatMap(a=>window.nativeShipSystems.query(state,{...a,predictSeconds:forecast?6:0,categories:['player','tug','civilian','repair-drone','prometheus']}).bystanders).filter(s=>eligible(s.entity)).map(s=>[key(s),{...s,at}])).values()];
    const actors=[],found=new Map();
    if((!systems||systems.has(state.system))&&eligible(state)&&!state.landed&&!window.vexedWarp?.active)actors.push({...window.nativeShipDefinitions.describe(state,state,{category:'player'}),at});
    if(!systems||systems.has(1))for(const ship of window.nativeSolEconomy?.mobile?.(state)||state.solEconomy?.freighters||[])if(eligible(ship)&&(ship.lifeLeg||ship.motionKick||ship.motionSpin||ship.speed>0)){const current=window.nativeShipSystems.resolve(state,'tug:'+ship.id,1);if(current)actors.push({...current,at});}
    const civilians=systems&&window.nativeNpcLives?.mobile?Array.from(systems,id=>window.nativeNpcLives.mobile(state,id)).flat():window.nativeNpcLives?.mobile?.(state)||state.civilianTraffic?.ships||[];
    for(const ship of civilians)if((!systems||systems.has(ship.system))&&eligible(ship)&&(ship.localLeg||ship.motionKick||ship.motionSpin||ship.speed>0)){const current=window.nativeShipSystems.resolve(state,ship.id,ship.system);if(current)actors.push({...current,at});}
    for(const ship of window.nativeShipRepairs?.drones(state)||[])if((!systems||systems.has(ship.system))&&eligible(ship.entity))actors.push(descriptor(state,ship.entity,'repair-drone',at,ship));
    for(const ship of window.nativePrometheus?.descriptors(state)||[])if(!systems||systems.has(ship.system))actors.push({...ship,at});
    for(const ship of actors)found.set(key(ship),ship);
    if(!forecast)return Array.from(found.values());
    const regions=new Map();
    for(const ship of actors){const reach=Math.max(200,Math.hypot(ship.vx,ship.vy)*6+motion().shipRadius(ship)+80),region=ship.system+':'+Math.floor(ship.x/4096)+':'+Math.floor(ship.y/4096);
      const box={system:ship.system,minX:Math.min(ship.previousX,ship.x)-reach,minY:Math.min(ship.previousY,ship.y)-reach,maxX:Math.max(ship.previousX,ship.x)+reach,maxY:Math.max(ship.previousY,ship.y)+reach};
      const existing=regions.get(region);if(existing){existing.minX=Math.min(existing.minX,box.minX);existing.minY=Math.min(existing.minY,box.minY);existing.maxX=Math.max(existing.maxX,box.maxX);existing.maxY=Math.max(existing.maxY,box.maxY);}else regions.set(region,box);
    }
    for(const box of regions.values())for(const near of window.nativeShipSystems.query(state,{...box,predictSeconds:6,categories:['player','tug','civilian','repair-drone','prometheus']}).bystanders)if(eligible(near.entity)&&!found.has(key(near)))found.set(key(near),{...near,at});
    return Array.from(found.values());
  }
  function grid(state,ships,cell=768){
    const regions=new Map(),rt=runtime(state),empty={radius:0,speed:0,travel:0};
    for(let order=0;order<ships.length;order++){
      const ship=ships[order],system=String(ship.system);let region=regions.get(system);
      if(!region)regions.set(system,region={radius:0,speed:0,travel:0,buckets:new Map(),entries:[],ordered:false});
      const x=Math.floor(ship.x/cell),y=Math.floor(ship.y/cell),key=x+':'+y;let bucket=region.buckets.get(key);
      if(!bucket)region.buckets.set(key,bucket=[]);bucket.push(ship);region.entries.push({ship,x,y,order});
      region.radius=Math.max(region.radius,motion().shipRadius(ship));region.speed=Math.max(region.speed,Math.hypot(ship.vx,ship.vy));
      region.travel=Math.max(region.travel,Math.hypot(ship.x-(ship.previousX??ship.x),ship.y-(ship.previousY??ship.y)));
    }
    return {metrics:system=>regions.get(String(system))||empty,near(ship,reach){
      const region=regions.get(String(ship.system)),result=[];if(!region)return result;
      const minX=Math.floor((ship.x-reach)/cell),maxX=Math.floor((ship.x+reach)/cell),minY=Math.floor((ship.y-reach)/cell),maxY=Math.floor((ship.y+reach)/cell),cells=(maxX-minX+1)*(maxY-minY+1);
      // A few real hulls are cheaper to test than hundreds of empty cells.
      // Keep cell/insertion order so the same simultaneous snapshot chooses
      // the same right of way, including after an earlier contact moves a hull.
      if(cells>region.entries.length*2){
        if(!region.ordered){region.entries.sort((a,b)=>a.x-b.x||a.y-b.y||a.order-b.order);region.ordered=true;}
        rt.neighborEntryChecks=(rt.neighborEntryChecks||0)+region.entries.length;
        for(const entry of region.entries)if(entry.x>=minX&&entry.x<=maxX&&entry.y>=minY&&entry.y<=maxY){const other=entry.ship;if(other!==ship&&Math.hypot(ship.x-other.x,ship.y-other.y)<=reach)result.push(other);}
      }else{
        rt.neighborCellChecks=(rt.neighborCellChecks||0)+cells;
        for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
          const bucket=region.buckets.get(x+':'+y);if(!bucket)continue;
          for(const other of bucket)if(other!==ship&&Math.hypot(ship.x-other.x,ship.y-other.y)<=reach)result.push(other);
        }
      }
      return result;
    }};
  }
  function replaceLeg(state,ship,leg){
    const previous=ship.entity.localLeg||ship.entity.lifeLeg;
    if(previous?.pathEnd&&!leg.pathEnd)leg={...leg,pathEnd:previous.pathEnd};
    if(ship.category==='civilian')return window.nativeNpcLives?.reroute(state,ship.entity,leg);
    if(ship.category==='tug')return window.nativeSolEconomy?.reroute(state,ship.entity,leg);
    if(ship.category==='repair-drone')return window.nativeShipRepairs?.reroute(state,ship.entity,leg);
    return false;
  }
  function encounter(state,ship,neighbors,command,profile){
    const at=time(state),e=ship.entity,advice=motion().trafficAdvice(ship,neighbors,profile);
    let intent=e.avoidanceIntent;
    if(intent&&(!Number.isFinite(intent.at)||at-intent.at>2))intent=null;
    const previous=intent&&neighbors.find(other=>key(other)===intent.obstacle);
    if(intent&&previous){
      const clearance=motion().shipRadius(ship)+motion().shipRadius(previous)+24,dx=ship.x-previous.x,dy=ship.y-previous.y;
      const separating=dx*(ship.vx-previous.vx)+dy*(ship.vy-previous.vy)>=0;
      const past=dx*intent.ux+dy*intent.uy>clearance;
      const offCourse=Math.abs(dx*-intent.uy+dy*intent.ux)>clearance*1.5;
      if(!advice&&offCourse)intent=null;
      else if(past&&separating&&Math.hypot(dx,dy)>clearance*1.3){intent.clearAt??=at;if(at-intent.clearAt>.5)intent=null;}
      else delete intent.clearAt;
    }else if(intent&&!previous)intent=null;
    if(advice?.overtaking&&intent?.obstacle===key(advice.other))intent=null;
    if(advice&&!advice.overtaking&&(!intent||intent.obstacle!==key(advice.other))){
      const heading=Number.isFinite(command.heading)?command.heading:command.goal?Math.atan2(command.goal.y-ship.y,command.goal.x-ship.x):ship.heading;
      intent={version:1,obstacle:key(advice.other),ux:Math.cos(heading),uy:Math.sin(heading),side:1,startedAt:at,at,progressAt:at,x:ship.x,y:ship.y,mode:advice.yield?'yielding':'passing'};
    }
    if(intent){
      intent={...intent,at};const other=neighbors.find(other=>key(other)===intent.obstacle);
      if(other){
        if(Math.hypot(ship.x-intent.x,ship.y-intent.y)>8){intent.progressAt=at;intent.x=ship.x;intent.y=ship.y;}
        const clearance=motion().shipRadius(ship)+motion().shipRadius(other)+36;
        const along=(ship.x-other.x)*intent.ux+(ship.y-other.y)*intent.uy;
        const lateral=(ship.x-other.x)*-intent.uy+(ship.y-other.y)*intent.ux;
        // Retain a starboard corridor in the encounter's original frame. A
        // changing nose or a nearly tied neighbor cannot reverse this choice.
        const forward=along<0&&lateral<clearance*.8?-clearance:clearance*1.4;
        intent.point={x:other.x+intent.ux*forward-intent.uy*clearance,y:other.y+intent.uy*forward+intent.ux*clearance};
        if(at-intent.progressAt>3){intent.mode='passing';intent.recovering=true;}
      }
      const goal=command.goal||(e.localLeg||e.lifeLeg)?.goal;
      const blocked=other&&goal&&Math.hypot(goal.x-other.x,goal.y-other.y)<motion().shipRadius(ship)+motion().shipRadius(other)+6&&Math.hypot(other.vx,other.vy)<5;
      intent.blockedGoal=!!blocked;
      if(blocked)intent.mode='yielding';
      e.avoidanceIntent=intent;
      if((e.localLeg||e.lifeLeg)?.version===4)e.trafficControl={version:3,mode:intent.mode,obstacle:intent.obstacle,nextPlanAt:at+.2,until:at+.6,progressAt:intent.progressAt};
    }else {delete e.avoidanceIntent;if(e.trafficControl?.version===3)delete e.trafficControl;}
  }
  function avoidance(state,ship,neighbors,command,profile){
    neighbors=neighbors.filter(other=>!window.nativePrometheus?.ignoreContact(state,ship,other));
    if(!profile.serviceApproach)encounter(state,ship,neighbors,command,profile);
    if(ship.entity?.avoidanceIntent?.blockedGoal)return {...command,goal:undefined,heading:ship.heading,desiredSpeed:0,brake:true};
    const result=motion().avoidShips(ship,neighbors,command,profile);
    if(!profile.serviceApproach&&motion().brakingThreat(ship,neighbors,profile))return {...result,desiredSpeed:0,brake:true};
    return result;
  }
  function steerWith(state,ship,neighbors,command,profile){
    return motion().avoidBodies(ship,avoidance(state,ship,neighbors,command,profile),profile);
  }
  function pilotActive(state,ships,dt,at){
    const rt=runtime(state);rt.pilots||=new Map();const area=window.nativeShipDetail?.region(state);
    // A demoted pilot rejoins the existing analytical owner from its actual
    // pose, retaining the same destination, berth lease, cargo and escrow.
    for(const [entity,category] of rt.pilots){
      const leg=entity.localLeg||entity.lifeLeg;
      if(leg?.version!==4){rt.pilots.delete(entity);continue;}
      if(!area||!window.nativeShipDetail.contains(state,entity,entity.system)){
        const profile=window.nativeShipDefinitions.movementFor(state,entity,{category});
        motion().sampleLeg(entity,leg,at);
        const tail={...motion().routeLeg(entity,leg.goal,leg.pilot.points.slice(leg.pilot.index,-1),profile,at),...(leg.pathEnd?{pathEnd:leg.pathEnd}:{})};
        if(replaceLeg(state,{entity,category},tail))window.nativeShipSystems.refreshShip(state,entity,category,entity.system);
        rt.pilots.delete(entity);
      }
    }
    if(!area)return;
    const space=grid(state,ships),commands=[];
    for(const ship of ships){
      const e=ship.entity,leg=e.localLeg||e.lifeLeg,profile=ship.definition.movement;
      if(!['civilian','tug'].includes(ship.category)||!leg||leg.valid===false||e.disputeId||e.retaliationId||e.projectileEvade||e.scriptedDemo||e.phase==='disabled'||!window.nativeShipDetail.contains(state,ship,ship.system))continue;
      if(leg.version!==4){
        if(leg.startedAt+leg.duration<=at)continue;
        motion().sampleLeg(e,leg,Math.max(leg.startedAt,at-dt));
        let route=leg;
        if(ship.category==='tug'&&Array.isArray(e.path)&&e.path.length>e.routeIndex+1&&e.path.length-e.routeIndex<=64){
          const path=e.path.slice(e.routeIndex);
          if(path.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))route={...motion().routeLeg(e,path.at(-1),path.slice(0,-1),profile,at-dt),pathEnd:e.path.length};
        }
        const promoted=motion().pilotLeg(e,route,profile,at-dt);
        if(!replaceLeg(state,ship,promoted))continue;
        rt.pilots.set(e,ship.category);
      }
      const current=e.localLeg||e.lifeLeg;rt.pilots.set(e,ship.category);if(current.pilot.arrived)continue;
      const intent=motion().pilotCommand(e,current,profile),reach=Math.max(240,(Math.hypot(e.vx,e.vy)+(profile.maxSpeed||100))*6+motion().shipRadius(ship)+80);
      const neighbors=space.near(ship,reach),command=steerWith(state,{...ship,x:e.x,y:e.y,heading:e.heading,vx:e.vx,vy:e.vy,speed:e.speed},neighbors,intent.command,profile);
      commands.push({ship,profile,leg:current,index:intent.index,arrived:intent.arrived,command:{...command,trafficHandled:true}});
    }
    for(const {ship,profile,leg,index,arrived,command} of commands){
      const e=ship.entity,beforeHull=e.hull,beforeShields=e.shields;
      const actor={...ship,x:e.x,y:e.y,heading:e.heading,speed:e.speed,vx:e.vx,vy:e.vy};
      window.nativeShipSystems.move(state,e,ship.category,command,motion().pilotProfile(profile),dt,{actor,deferPublish:true});
      if(arrived){e.x=leg.goal.x;e.y=leg.goal.y;motion().stop(e,{preserveImpulse:true});}
      let next=motion().checkpointPilot(e,leg,command,index,at,arrived);
      const refresh=arrived||at-leg.pilot.at>.1||at>=(leg.pilot.continuedAt??leg.startedAt)+.2;
      if(refresh&&!arrived){
        const rebuilt=motion().pilotLeg(e,next,profile,at);
        next={...next,continuation:rebuilt.continuation,pilot:{...next.pilot,continuedAt:at},duration:Math.max(next.duration,rebuilt.duration)};
      }
      if(arrived||Math.abs(next.duration-leg.duration)>.1||next.startedAt+next.duration<at+.3){
        if(!arrived)next={...next,duration:Math.max(at-next.startedAt+1,next.duration)};
        replaceLeg(state,ship,next);
      }else if(e.localLeg===leg)e.localLeg=next;else if(e.lifeLeg===leg)e.lifeLeg=next;
      // Publish the committed checkpoint once. The same-step hardware snapshot
      // remains valid unless environmental damage changed the fitted hull.
      const prepared=e.hull===beforeHull&&e.shields===beforeShields?{...actor,x:e.x,y:e.y,heading:e.heading,speed:e.speed,vx:e.vx,vy:e.vy,
        previousX:e.previousX,previousY:e.previousY,sampledAt:at,sampledLeg:next,motionKick:e.motionKick,motionSpin:e.motionSpin,angularVelocity:motion().spinSample(e.motionSpin,at).velocity}:undefined;
      window.nativeShipSystems.refreshShip(state,e,ship.category,ship.system,prepared);
    }
  }
  function advance(state,dt){
    if(!state||!(dt>0)||window.nativeSimulation.blocked())return;
    const rt=runtime(state),at=time(state),area=window.nativeShipDetail?.region(state);
    // Admit a conservative six-second roster at the existing planning cadence.
    // Resolve its current poses on every physical step: cached membership must
    // never mean cached positions, delayed contacts or fewer integration steps.
    let activeShips=null;
    if(area){
      if(rt.pilotArea!==area||at-(rt.pilotRosterAt??-Infinity)>=.2-1e-8){rt.pilotRoster=fleet(state,at);rt.pilotRosterAt=at;rt.pilotArea=area;}
      activeShips=rt.pilotRoster.map(ship=>window.nativeShipSystems.resolve(state,ship.id,ship.category==='tug'?1:ship.entity.system)).filter(ship=>ship&&eligible(ship.entity)).map(ship=>({...ship,at}));
    }
    pilotActive(state,activeShips||[],dt,at);
    const systems=area?null:dueSystems(state,rt,at,'planning');
    if(area?rt.planningRegion===area&&at-rt.plannedAt<.2-1e-8:systems?!systems.size:at-rt.plannedAt<.2-1e-8)return;rt.plannedAt=at;rt.planningRegion=area;
    const ships=fleet(state,at,systems),space=grid(state,ships);
    // Read a single simultaneous snapshot: enumeration order cannot change who yields.
    for(const ship of ships){
      const e=ship.entity,leg=e.localLeg||e.lifeLeg;
      if(area&&!window.nativeShipDetail.contains(state,ship,ship.system))continue;
      if(ship.category==='player'||!leg||leg.version===4||leg.startedAt+leg.duration<=at||e.disputeId||e.retaliationId||e.scriptedDemo||e.phase==='disabled')continue;
      const profile=ship.definition.movement,region=space.metrics(ship.system),neighbors=space.near(ship,Math.max(200,(Math.hypot(ship.vx,ship.vy)+region.speed)*6+region.radius+motion().shipRadius(ship)+80));
      let bodies=motion().navigationBodies(ship.system);const bodyPadding=motion().shipRadius(ship)+24,revision=window.nativeSolAsteroids?.geometryRevision?.(ship.system)||0;
      if(rt.checkedLegs.get(leg)!==revision){
        rt.checkedLegs.set(leg,revision);bodies=motion().navigationObstacles(state,ship.system,ship,leg.goal,bodyPadding);
        const segments=leg.segments||[leg];
        if(segments.some(p=>!motion().clearSegment(p.start,p.goal,bodies,bodyPadding))){
          const points=motion().obstaclePoints(ship,leg.goal,bodies,bodyPadding);
          if(points){const route=motion().routeLeg(ship,leg.goal,points,profile,at);if(replaceLeg(state,ship,route)){rt.checkedLegs.set(route,revision);rt.plans++;window.nativeShipSystems.refreshShip(state,ship.entity,ship.category,ship.system);continue;}}
        }
      }
      rt.checks+=neighbors.length;
      const advice=motion().trafficAdvice(ship,neighbors,profile);
      if(!advice){if(e.trafficControl&&at>=e.trafficControl.until)delete e.trafficControl;continue;}
      const control=e.trafficControl;
      if(control){
        control.progressAt??=at;control.progressX??=ship.x;control.progressY??=ship.y;
        if(Math.hypot(ship.x-control.progressX,ship.y-control.progressY)>5){control.progressAt=at;control.progressX=ship.x;control.progressY=ship.y;}
        const horizon=Math.min(1.5,Math.max(.25,ship.speed/Math.max(1,profile.braking||225)+.25)),other=advice.other;
        const forecast=s=>({...s,previousX:s.x,previousY:s.y,x:s.x+s.vx*horizon,y:s.y+s.vy*horizon});
        const imminent=!!motion().shipPairContact(forecast(ship),forecast(other),horizon);
        const committed=control.mode==='passing'&&at<control.until&&at-control.progressAt<3;
        // Predicting the same passing neighbor again is not a reason to throw
        // away a useful maneuver. Actual new collision risk may interrupt it;
        // a stalled route gets a bounded recovery opportunity instead.
        if(!imminent&&(at<(control.nextPlanAt||0)||committed&&control.obstacle===key(other)))continue;
      }
      const goal=leg.goal,dx=goal.x-ship.x,dy=goal.y-ship.y,distance=Math.hypot(dx,dy);if(distance<.01)continue;
      bodies=motion().navigationObstacles(state,ship.system,ship,goal,bodyPadding);
      const ux=dx/distance,uy=dy/distance,side={x:-uy,y:ux},other=advice.other,clearance=profile.serviceApproach?advice.clearance*1.45:motion().shipRadius(ship)+motion().shipRadius(other)+18;
      // A clear berth can be closer than the margin used while cruising.
      // Judge its final physical corridor separately from passing at speed.
      const arrivalClearance=motion().shipRadius(ship)+motion().shipRadius(other)+6;
      const blockedGoal=Math.hypot(goal.x-other.x,goal.y-other.y)<arrivalClearance&&advice.stationary;
      // A distant prediction or soft passing margin does not justify stopping
      // ordinary travel. Respond locally to a real crossing corridor instead.
      if(!profile.serviceApproach&&!blockedGoal&&(advice.t>1.5||advice.miss>=clearance&&advice.distance>clearance))continue;
      if(blockedGoal&&advice.distance>advice.clearance+ship.speed**2/(2*Math.max(1,profile.braking||225))+(profile.maxSpeed||100)*.5)continue;
      // A service craft whose clear docking point is behind its assigned hull
      // needs a physical bypass. Repeatedly yielding can never expose that goal.
      const service=profile.serviceApproach&&e.approachTarget?.category===other.category&&String(e.approachTarget.id)===String(other.id);
      const serviceGoalClear=service&&!motion().shipPairContact({...ship,x:goal.x,y:goal.y,previousX:goal.x,previousY:goal.y},{...other,previousX:other.x,previousY:other.y},1);
      // A parked hull cannot move aside to repay a right-of-way yield. Build a
      // physical bypass unless it actually occupies the destination corridor.
      let waiting=!serviceGoalClear&&(blockedGoal||profile.serviceApproach&&advice.yield&&!advice.stationary);const points=[];
      if(!waiting){
        const projection=(other.x-ship.x)*ux+(other.y-ship.y)*uy;
        const entry={x:other.x-ux*clearance+side.x*clearance,y:other.y-uy*clearance+side.y*clearance};
        if(projection>clearance+20)points.push(entry);
        else points.push({x:ship.x+side.x*clearance,y:ship.y+side.y*clearance});
        points.push({x:other.x+ux*clearance+side.x*clearance,y:other.y+uy*clearance+side.y*clearance});
      }
      // Validate the entire maneuver against planets and stationary neighboring
      // hulls. A diversion around one ship cannot cut through a second obstacle.
      const stationary=neighbors.filter(n=>Math.hypot(n.vx,n.vy)<5&&!(serviceGoalClear&&n===other)).map(n=>{
        const radius=motion().shipRadius(n),nearGoal=Math.hypot(goal.x-n.x,goal.y-n.y)<motion().shipRadius(ship)+radius+20;
        // The path query adds the pilot's radius plus 12. At a clear adjacent
        // berth retain six units of hull clearance rather than the cruise gap.
        return {x:n.x,y:n.y,radius:nearGoal?Math.max(0,radius-6):radius+8};
      });
      const obstacles=[...bodies,...stationary],safePoints=[];let from=ship;
      if(!waiting)for(const to of [...points,goal]){
        const bypass=motion().obstaclePoints(from,to,obstacles,motion().shipRadius(ship)+12);
        if(bypass===null){waiting=true;break;}
        safePoints.push(...bypass,to);from=to;
      }
      if(waiting&&!blockedGoal&&(!profile.serviceApproach||!advice.yield||advice.stationary)){
        // A proposed passing waypoint may itself be blocked. Find a complete
        // alternative around the combined obstacles rather than yielding forever.
        // Parked hulls are already in obstacles, including the approach margin.
        // Adding a larger duplicate makes a clear final berth unreachable.
        const predicted=serviceGoalClear||advice.stationary?[]:[{x:other.x+other.vx*advice.t,y:other.y+other.vy*advice.t,radius:motion().shipRadius(other)+14}];
        const alternative=motion().obstaclePoints(ship,goal,[...obstacles,...predicted],motion().shipRadius(ship)+12);
        if(alternative){waiting=false;safePoints.splice(0,safePoints.length,...alternative,goal);}
      }
      const pose={...e,x:ship.x,y:ship.y,heading:ship.heading,speed:ship.speed,vx:ship.vx,vy:ship.vy};
      const routePoints=waiting?motion().obstaclePoints(pose,goal,bodies,bodyPadding)||[]:safePoints.slice(0,-1);
      const route=motion().routeLeg(pose,goal,routePoints,profile,at,waiting?.8:0);
      if(route.valid===false)continue;
      // Rebase a previous environmental kick at the new start; never replay its displacement.
      const kick=motion().kickSample(e.motionKick,at);
      const spin=motion().spinSample(e.motionSpin,at);
      if(!replaceLeg(state,ship,route))continue;
      rt.checkedLegs.set(route,revision);
      Object.assign(e,{x:ship.x,y:ship.y,heading:ship.heading,previousX:ship.previousX,previousY:ship.previousY});
      if(e.motionKick)e.motionKick={version:1,mode:'scheduled',at,duration:Math.max(.05,Math.min(3,route.duration)),x:0,y:0,vx:kick.vx,vy:kick.vy};
      if(e.motionSpin)e.motionSpin={version:1,mode:'scheduled',at,angle:0,velocity:spin.velocity};
      const maneuver=route.segments.at(-2)||route.segments[0];
      e.trafficControl={version:2,mode:waiting?'yielding':'passing',obstacle:key(other),nextPlanAt:at+(waiting?.6:1),until:maneuver.startedAt+maneuver.duration,
        progressAt:at,progressX:ship.x,progressY:ship.y};rt.plans++;
      window.nativeShipSystems.refreshShip(state,e,ship.category,ship.system);
    }
  }
  function steer(state,ship,command,profile){
    if(ship.collisionPhased||ship.category==='player'||command.trafficHandled||command.hold||command.coast)return command;
    const reach=Math.max(200,Math.hypot(ship.vx,ship.vy)*6+motion().shipRadius(ship)+80);
    const ships=window.nativeShipSystems.query(state,{system:ship.system,minX:ship.x-reach,minY:ship.y-reach,maxX:ship.x+reach,maxY:ship.y+reach,predictSeconds:6,categories:['player','tug','civilian','repair-drone','prometheus']}).bystanders.filter(s=>eligible(s.entity));
    if(command.velocity){
      const available=ships.filter(other=>!window.nativePrometheus?.ignoreContact(state,ship,other)),adjusted=motion().avoidVectorShips(ship,available,command,profile);
      const speed=Math.hypot(adjusted.velocity.x,adjusted.velocity.y),heading=speed>.01?Math.atan2(adjusted.velocity.y,adjusted.velocity.x):ship.heading;
      const intent={...adjusted,velocity:undefined,heading,speed,goal:adjusted.navigationGoal},steered=motion().avoidBodies(ship,intent,profile);
      if(steered===intent)return adjusted;
      const wanted=steered.brake?0:Math.min(speed,steered.desiredSpeed??steered.speed??speed),angle=steered.heading??heading;
      return {...adjusted,velocity:{x:Math.cos(angle)*wanted,y:Math.sin(angle)*wanted},heading:angle,angularVelocity:0,acceleration:undefined,brake:!!steered.brake};
    }
    return steerWith(state,ship,ships,command,profile);
  }
  function push(state,ship,pose){return window.nativeShipSystems.applyContact(state,ship,pose);}
  function clearSpawn(state,{nearTraffic=false,view=null}={}){
    const at=time(state),player=window.nativeShipDefinitions.describe(state),radius=motion().shipRadius(player);
    const neighbors=fleet(state,at).filter(s=>s.entity!==state&&s.system===state.system);
    const clear=p=>motion().clearSegment(p,p,motion().navigationObstacles(state,state.system,p,p,radius+24),radius+24)&&neighbors.every(s=>Math.hypot(p.x-s.x,p.y-s.y)>radius+motion().shipRadius(s)+24);
    let moving=nearTraffic?neighbors.filter(s=>s.speed>5&&Math.hypot(s.x-player.x,s.y-player.y)<2400).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)):[];
    const continuing=moving.filter(s=>{const leg=s.entity.localLeg||s.entity.lifeLeg;return !leg||leg.startedAt+leg.duration-at>2;});
    if(continuing.length)moving=continuing;
    const visible=(p,s)=>Math.abs(s.x-p.x)<(view?.w||600)/2-50&&Math.abs(s.y-p.y)<(view?.h||450)/2-50;
    if(clear(player)&&(!moving.length||moving.some(s=>visible(player,s))))return true;
    // Join existing local activity by inserting only the new player nearby.
    // Empty/excluded origins stay empty; no crew is created or teleported.
    const starts=moving.slice(0,3).flatMap(s=>{
      const speed=Math.hypot(s.vx,s.vy)||1,gap=Math.max(140,radius+motion().shipRadius(s)+65),dx=-s.vy/speed*gap,dy=s.vx/speed*gap;
      return [{x:s.x+dx,y:s.y+dy,activity:s},{x:s.x-dx,y:s.y-dy,activity:s}].sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
    });
    starts.push(player);
    for(const start of starts)for(let ring=0;ring<=24;ring++)for(let i=0;i<(ring?16:1);i++){
      const angle=i*Math.PI/8,p={x:start.x+Math.cos(angle)*ring*40,y:start.y+Math.sin(angle)*ring*40};
      if(start.activity&&!visible(p,start.activity))continue;
      if(clear(p)){state.x+=p.x-player.x;state.y+=p.y-player.y;state.previousX=p.x;state.previousY=p.y;window.nativeShipSystems.refreshShip(state,state,'player',state.system);return true;}
    }
    return false;
  }
  function collide(state,dt){
    if(!state||!(dt>0)||window.nativeSimulation.blocked())return;
    const rt=runtime(state),at=time(state),area=window.nativeShipDetail?.region(state),systems=area?null:dueSystems(state,rt,at,'contacts'),offscreen=!area&&(systems?systems.size>0:at-rt.offscreenAt>=.2-1e-8);
    const player=state.system===1?window.vexedSolFlight?.shipPosition(state)||state:state,radius=window.nativeShipDetail?.radius(state)||6500;
    const localBounds=area||{minX:player.x-radius,minY:player.y-radius,maxX:player.x+radius,maxY:player.y+radius};
    const active=[...new Map((window.nativeShipDetail?.areas(state)||[{system:state.system,...localBounds}]).flatMap(a=>window.nativeShipSystems.query(state,{...a,categories:['player','tug','civilian','repair-drone','prometheus']}).bystanders).filter(s=>eligible(s.entity)).map(s=>[key(s),s.entity.localLeg||s.entity.lifeLeg?descriptor(state,s.entity,s.category,at,s):{...s}])).values()];
    const activeIds=new Set(active.map(key));
    for(const entity of window.nativeNpcLives?.mobile?.(state,state.system)||[])if(!entity.localLeg&&(entity.motionKick||entity.motionSpin||entity.speed>0)){
      if(area&&!window.nativeShipDetail.contains(state,entity,entity.system))continue;
      if(activeIds.has('civilian:'+entity.id))continue;
      const current=window.nativeShipSystems.resolve(state,entity.id,entity.system);if(current&&!activeIds.has(key(current))){active.push({...current});activeIds.add(key(current));}
    }
    if(state.system===1)for(const entity of window.nativeSolEconomy?.mobile?.(state)||[])if(!entity.lifeLeg&&(entity.motionKick||entity.motionSpin||entity.speed>0)){
      if(area&&!window.nativeShipDetail.contains(state,entity,1))continue;
      if(activeIds.has('tug:tug:'+entity.id))continue;
      const current=window.nativeShipSystems.resolve(state,'tug:'+entity.id,1);if(current&&!activeIds.has(key(current))){active.push({...current});activeIds.add(key(current));}
    }
    let ships=active;
    if(offscreen){
      // Route forecasting and current contact discovery have different bounds.
      // Seed contacts with actual movers; the swept queries below admit every
      // stationary blocker and connected contact chain they can reach now.
      const current=new Set(active.map(key)),distant=fleet(state,at,systems,false).filter(s=>!current.has(key(s)));
      const previousTimes=rt.systemContactTimes||=new Map();
      for(const s of distant){
        const previousAt=systems?previousTimes.get(s.system)??rt.offscreenAt:rt.offscreenAt,prev=rt.lastPoses.get(key(s)),entity=s.entity,leg=entity.localLeg||entity.lifeLeg;
        let before=prev?.system===s.system?prev:null;
        if(!before&&leg){
          before={x:entity.x,y:entity.y,heading:entity.heading,speed:entity.speed,motionKick:entity.motionKick,motionSpin:entity.motionSpin};
          motion().sampleLeg(before,leg,Math.min(previousAt,entity.nextActionAt??entity.lifeEventAt??Infinity));
        }
        s.previousX=before?.x??s.x;s.previousY=before?.y??s.y;s.contactDt=at-previousAt;
      }
      if(systems)for(const system of systems)previousTimes.set(system,at);
      rt.offscreenAt=at;ships=[...active,...distant];
    }
    for(const s of ships){
      const previous=rt.lastPoses.get(key(s));
      if(s.system===state.system&&previous?.system===s.system&&(!area||at-previous.at<=dt+1e-8)){s.previousX=previous.x;s.previousY=previous.y;}
      const elapsed=s.contactDt||dt,travel=Math.hypot(s.x-s.previousX,s.y-s.previousY);
      if(travel>Math.max(500,Math.hypot(s.vx,s.vy)*elapsed*3+50)){s.previousX=s.x;s.previousY=s.y;}
      if(s.category!=='player'&&s.category!=='repair-drone'&&!s.entity.localLeg&&!s.entity.lifeLeg&&(s.entity.motionKick||s.entity.motionSpin)&&!motion().wasIntegrated(state,s.entity)&&!['fighting','ore-theft'].includes(s.entity.phase)){
        const oldHeading=s.heading,pose={...s,heading:s.heading,motionKick:s.entity.motionKick,motionSpin:s.entity.motionSpin,motionTime:at};motion().step(pose,s.entity.phase==='disabled'?{}:{hold:true},s.definition.movement,elapsed,state,s.entity);
        Object.assign(s.entity,{x:pose.x,y:pose.y,heading:pose.heading,vx:pose.vx,vy:pose.vy,speed:pose.speed,motionKick:pose.motionKick,motionSpin:pose.motionSpin,previousX:pose.previousX,previousY:pose.previousY});Object.assign(s,{x:pose.x,y:pose.y,heading:pose.heading,vx:pose.vx,vy:pose.vy,previousX:pose.previousX,previousY:pose.previousY,angularVelocity:motion().spinSample(pose.motionSpin,at).velocity});
        if(pose.x!==pose.previousX||pose.y!==pose.previousY||pose.heading!==oldHeading)window.nativeShipSystems.refreshShip(state,s.entity,s.category,s.system);
      }
    }
    // Free movers keep physical contacts outside the observer's detailed area.
    // Admit their stationary neighbors and connected contact chains through the
    // same conservative grid; an idle hull is still a physical blocker.
    const neighbors=new Set(ships.map(key));
    for(const s of ships){const padding=motion().shipRadius(s)+2,box={minX:Math.min(s.x,s.previousX)-padding,minY:Math.min(s.y,s.previousY)-padding,maxX:Math.max(s.x,s.previousX)+padding,maxY:Math.max(s.y,s.previousY)+padding};
      if(s.system===state.system&&box.minX>=localBounds.minX&&box.maxX<=localBounds.maxX&&box.minY>=localBounds.minY&&box.maxY<=localBounds.maxY)continue;
      const nearby=window.nativeShipSystems.query(state,{system:s.system,...box,categories:['player','tug','civilian','repair-drone','prometheus']}).bystanders;
      window.nativeSimulationFrame?.count(state,'shipContactNeighborhoods');window.nativeSimulationFrame?.count(state,'shipContactCandidates',nearby.length);
      for(const target of nearby)if(eligible(target.entity)&&!neighbors.has(key(target))){neighbors.add(key(target));const next=target.entity.localLeg||target.entity.lifeLeg?descriptor(state,target.entity,target.category,at,target):{...target},previous=rt.lastPoses.get(key(next));if(previous?.system===next.system&&(!area||at-previous.at<=dt+1e-8)){next.previousX=previous.x;next.previousY=previous.y;}ships.push(next);}
    }
    const space=grid(state,ships),seen=new Set(),ordinals=new Map(ships.map((ship,index)=>[ship,index])),pairStride=ships.length;
    for(const a of ships){
      const elapsed=a.contactDt||dt,region=space.metrics(a.system),reach=motion().shipRadius(a)+region.radius+Math.hypot(a.x-a.previousX,a.y-a.previousY)+region.travel+2;
      for(const b of space.near(a,reach)){
        const ai=ordinals.get(a),bi=ordinals.get(b),pairId=ai<bi?ai*pairStride+bi:bi*pairStride+ai;
        if(seen.has(pairId))continue;seen.add(pairId);
        if(window.nativePrometheus?.ignoreContact(state,a,b))continue;
        const result=motion().shipPairContact(a,b,elapsed);if(!result)continue;
        // Physical contact reveals ordinary cloaks even at zero closing speed
        // and without hull damage. Phase cloaks never produce this contact.
        for(const ship of [a,b])if(window.nativeShipCloak?.active(ship.entity)){
          window.nativeShipCloak.deactivate(state,ship.entity,'Ship contact revealed the cloak');
          Object.assign(ship,window.nativeShipDefinitions.describe(state,ship.entity,{category:ship.category}));
        }
        // Stable history keys are needed only for actual contacts, not every
        // broad-phase candidate and its reverse ordering.
        const pair=[key(a),key(b)].sort().join('|');
        push(state,a,result.a);push(state,b,result.b);
        Object.assign(a,result.a);Object.assign(b,result.b);
        const last=rt.contacts.get(pair)??-Infinity;
        if(at-last>.25&&result.closing>.5){
          const energy=Math.min(1,result.closing/150);
          window.nativeShipSystems.visualImpact(state,a,{kind:'ship',visualOnly:true,physicalContact:true,from:result.pointA,point:result.pointA,energy});
          window.nativeShipSystems.visualImpact(state,b,{kind:'ship',visualOnly:true,physicalContact:true,from:result.pointB,point:result.pointB,energy});
          rt.history.push({a:key(a),b:key(b),at,system:a.system,closing:result.closing,shieldA:a.shields>0,shieldB:b.shields>0});if(rt.history.length>80)rt.history.shift();
        }
        rt.contacts.set(pair,at);
      }
    }
    for(const s of ships)rt.lastPoses.set(key(s),{x:s.x,y:s.y,system:s.system,at});
    for(const [k,t] of rt.contacts)if(at-t>1)rt.contacts.delete(k);
  }
  function forgetPose(state,ship){const rt=runtimes.get(state);if(!rt)return;rt.lastPoses.delete(key(ship));rt.descriptions.delete(ship.entity);rt.describedAt=-Infinity;}
  window.nativeShipTraffic=Object.freeze({advance,collide,steer,avoidance,clearSpawn,forgetPose,snapshot(state){const rt=runtime(state);return {plans:rt.plans,neighborChecks:rt.checks,neighborCellChecks:rt.neighborCellChecks||0,neighborEntryChecks:rt.neighborEntryChecks||0,contacts:rt.history.map(e=>({...e}))};}});
})();
