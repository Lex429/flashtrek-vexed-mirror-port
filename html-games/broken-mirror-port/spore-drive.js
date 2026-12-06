/* Tactical jump intent. Shared motion, spatial queries and weapons own physics. */
(() => {
  'use strict';
  const clock=state=>window.nativeSimulation.seconds(state);
  const profile=state=>state&&window.nativeShipDefinitions.forEntity(state,state,{category:'player'}).capabilities.sporeDrive;
  const radius=ship=>Math.max(12,ship.radius||0,ship.radii?.rx||0,ship.radii?.ry||0,Math.hypot(ship.dimensions?.width||0,ship.dimensions?.height||0)/2);
  function status(state){
    const spec=profile(state),remaining=spec?Math.max(0,(Number(state.sporeDrive?.readyAt)||0)-clock(state)):0;
    if(!spec)return {ok:false,reason:'unsupported',message:'This hull has no spore drive.'};
    if(state.hull<=0||state.phase==='destroyed'||state.landed||state.localCruise||state.arrivalApproach||window.vexedWarp?.active||window.nativeShipyardServices?.busy||window.nativeShipyardServices?.docked||window.nativeSimulation.blocked())return {ok:false,reason:'flight',message:'Spore drive requires open flight.',spec,remaining};
    if(remaining>0)return {ok:false,reason:'cooldown',message:`Spore drive recharging · ${remaining.toFixed(1)} s`,spec,remaining};
    if(!(Number(state.antimatter)>=spec.cost))return {ok:false,reason:'fuel',message:`Spore drive needs ${spec.cost} antimatter.`,spec,remaining};
    return {ok:true,spec,remaining:0};
  }
  function canTrack(state,source,target){
    const last=state?.sporeDrive?.last;
    return !(target?.id==='player'&&source?.id!=='player'&&last?.system===target.system&&clock(state)<last.lostUntil);
  }
  function perceivedTarget(state,source,target){
    if(canTrack(state,source,target))return target;
    const from=state.sporeDrive.last.from;
    return {...target,x:from.x,y:from.y,previousX:from.x,previousY:from.y,heading:from.heading,vx:0,vy:0,speed:0};
  }
  function attacker(state,ship){
    const events=state.weaponCombat?.events||[],at=clock(state);
    for(let i=events.length-1;i>=0;i--){
      const event=events[i];if(event.cancelled||event.targetId!=='player'||at-event.launchedAt>4)continue;
      const source=window.nativeShipSystems.resolve(state,event.sourceId,ship.system);if(source&&source.hull>0)return source;
    }
    // Beams leave the projectile owner quickly. Keep an actual engaged crew
    // as the escape reference between volleys, using its existing task record.
    let closest=null,distance=Infinity;
    for(const record of state.civilianTraffic?.retaliations||[]){
      if(record.b!=='player'||record.system!==ship.system)continue;
      const source=window.nativeShipSystems.resolve(state,record.a,ship.system);
      if(!source||source.hull<=0)continue;
      const d=Math.hypot(source.x-ship.x,source.y-ship.y);if(d<distance){closest=source;distance=d;}
    }
    return closest;
  }
  function clear(state,ship,point){
    const r=radius(ship)+20,scene=window.nativeShipSystems.query(state,{system:ship.system,minX:point.x-r,maxX:point.x+r,minY:point.y-r,maxY:point.y+r,swept:false});
    for(const obstacle of [...(scene.bystanders||[]),...(scene.destructibles||[]),...(scene.rocks||[])]){
      if(obstacle.id===ship.id||obstacle.targetable===false)continue;
      const size=obstacle.category==='asteroid'?(obstacle.radius||obstacle.size*.5):radius(obstacle);
      if(Math.hypot(point.x-obstacle.x,point.y-obstacle.y)<r+size)return false;
    }
    for(const body of window.nativeShipMotion.navigationBodies(ship.system))if(Math.hypot(point.x-body.x,point.y-body.y)<r+body.radius+30)return false;
    return true;
  }
  function jump(state,{target=null,escape=false}={}){
    const available=status(state);if(!available.ok)return available;
    const {spec}=available,ship=window.nativeShipDefinitions.describe(state,state,{category:'player'}),threat=attacker(state,ship);
    const shipTarget=target&&target.shipType&&target.id!=='player'&&target.system===ship.system&&target.hull>0&&target.category!=='repair-drone';
    const flank=!escape&&shipTarget&&Math.hypot(target.x-ship.x,target.y-ship.y)<spec.maxRange-radius(target);
    let direction=ship.heading,origin=ship,distance=spec.escapeDistance;
    if(flank){origin=target;direction=target.heading+Math.PI;distance=radius(ship)+radius(target)+125;}
    else {
      const danger=threat||(shipTarget?target:null);
      if(danger&&danger.system===ship.system){
        direction=Math.atan2(ship.y-danger.y,ship.x-danger.x);
        const range=window.nativeCombatShots.firingStatus(state,danger,ship).maxRange||0;
        distance=Math.min(spec.maxRange-150,Math.max(distance,range+260-Math.hypot(ship.x-danger.x,ship.y-danger.y)));
      }
    }
    let destination=null;
    // Bounded, deterministic arrival search; no swept path across blockers.
    for(const extra of [0,85,180,300]){
      for(const turn of [0,.22,-.22,.45,-.45,.7,-.7]){
        const angle=direction+turn,point={x:origin.x+Math.cos(angle)*(distance+extra),y:origin.y+Math.sin(angle)*(distance+extra)};
        if(Math.hypot(point.x-ship.x,point.y-ship.y)>spec.maxRange)continue;
        if(clear(state,ship,point)){destination=point;break;}
      }
      if(destination)break;
    }
    if(!destination)return {ok:false,reason:'obstructed',message:'No clear spore-jump arrival. Turn and try again.'};
    const heading=flank?Math.atan2(target.y-destination.y,target.x-destination.x):Math.atan2(destination.y-ship.y,destination.x-ship.x);
    const from={x:ship.x,y:ship.y,heading:ship.heading},at=clock(state),sequence=(Number(state.sporeDrive?.sequence)||0)+1;
    window.nativeCombatShots.breakLocks(state,ship);
    window.nativeShipSystems.relocate(state,state,'player',destination,{heading,speed:Math.min(ship.speed||0,ship.definition.movement.maxSpeed)});
    state.antimatter-=spec.cost;
    state.sporeDrive={version:1,sequence,readyAt:at+spec.cooldown,last:{at,system:ship.system,from,to:{...destination,heading},lostUntil:at+spec.reacquire,mode:flank?'flank':'escape'}};
    window.nativeGameSounds?.sporeJump(state);
    return {ok:true,mode:flank?'flank':'escape',from,to:{...destination,heading},sequence};
  }
  window.nativeSporeDrive=Object.freeze({status,jump,canTrack,perceivedTarget});
})();
