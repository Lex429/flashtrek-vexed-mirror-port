/* Fitted cloaking and tachyon abilities. Shared owners retain motion and hits. */
(() => {
  'use strict';
  const crews=new WeakMap(),initialized=new WeakSet(),clock=s=>window.nativeSimulation.seconds(s);
  const device=h=>h?.shipEquipment?.instances[h.cloak?.instanceId];
  const profile=item=>window.nativeShipEquipment.model(item?.modelId)?.cloak;
  const fitted=(s,h,id)=>{
    const eq=window.nativeShipEquipment.ensure(s,h),items=eq.slots.ability.map(key=>eq.instances[key]).filter(Boolean);
    if(id!==22)return items.find(item=>String(item.modelId)===String(id))||null;
    if(h.cloak?.active&&items.includes(device(h)))return device(h);
    return items.filter(item=>profile(item)).sort((a,b)=>(profile(b).tier||1)-(profile(a).tier||1))[0]||null;
  };
  const active=h=>!!h?.cloak?.active&&h.cloak.hullType===Number(h.shipType)&&h.hull>0&&h.shipEquipment?.slots.ability.includes(h.cloak.instanceId)&&!!profile(device(h));
  const collisionPhased=h=>active(h)&&!!profile(device(h)).phase;
  const actors=s=>{let set=crews.get(s);if(!set)crews.set(s,set=new Set());return set;};
  const cutting=h=>!!h.miningOperation&&!h.miningOperation.finished||h.task?.kind==='mining'&&h.task.status==='active'&&h.task.phase==='mining';
  const category=(s,h)=>h===s?'player':s.solEconomy?.freighters?.includes(h)?'tug':'civilian';
  const publish=(s,h)=>window.nativeShipSystems?.refreshShip(s,h,category(s,h));
  function presentation(s,h=s){
    const change=h.cloak?.change,maximum=window.nativeShipDefinitions.forEntity(s,h,{category:category(s,h)}).hull;
    return {design:Number(h.shipType),hull:Math.max(0,Math.min(100,100*h.hull/Math.max(1,maximum))),cloaked:!!h.cloak?.active,
      cloakTransition:change?{from:change.from,to:change.to,born:change.at*1000,duration:(change.duration??1.4)*1000}:null};
  }
  function amount(s,h){
    const change=h?.cloak?.change;if(!change)return active(h)?1:0;
    if(window.CinematicCloakRenderer)return window.CinematicCloakRenderer.snapshot(presentation(s,h),clock(s)*1000).amount;
    const t=Math.max(0,Math.min(1,(clock(s)-change.at)/Math.max(.001,change.duration??1.4))),mix=t*t*(3-2*t);
    return change.from+(change.to-change.from)*mix;
  }
  function transition(s,h,to){
    if(!window.CinematicCloakRenderer)return {at:clock(s),from:amount(s,h),to,duration:1.4};
    const owner=presentation(s,h);window.CinematicCloakRenderer.set(owner,!!to,clock(s)*1000);
    const tr=owner.cloakTransition;return tr?{at:tr.born/1000,from:tr.from,to:tr.to,duration:tr.duration/1000}:null;
  }
  function status(s,h=s,id=22){
    const item=fitted(s,h,id),model=window.nativeShipEquipment.model(item?.modelId??id),spec=model.cloak||model.tachyon,remaining=Math.max(0,(Number(item?.readyAt)||0)-clock(s)),isCloak=!!model.cloak;
    if(!item)return {ok:false,fitted:false,message:`Fit a ${model.name} in an ability bay.`,remaining:0};
    if(isCloak&&active(h))return {ok:true,fitted:true,active:true,item,spec,remaining:0,message:'Decloak in clear space. Shields return to their stored charge.'};
    if(isCloak&&cutting(h))return {ok:false,fitted:true,item,spec,remaining,message:'Stop mining before engaging the cloak.'};
    if(!(h.hull>0)||h.phase==='disabled'||h.phase==='destroyed'||h.journey||h.localLeg&&h===s||h.landed||h.localCruise||h.arrivalApproach||window.nativeShipDefinitions.isPhased?.(s,h)||h===s&&(window.vexedWarp?.active||window.nativeShipyardServices?.busy||window.nativeShipyardServices?.docked)||window.nativeSimulation.blocked())return {ok:false,fitted:true,item,spec,remaining,message:'Use this ability in open flight.'};
    if(h===s&&window.nativePrometheus?.active(s))return {ok:false,fitted:true,item,spec,remaining,message:'Recall your ship sections before using cloak tools.'};
    if(remaining>0)return {ok:false,fitted:true,item,spec,remaining,message:`${model.name} recharging: ${remaining.toFixed(1)} s.`};
    if((Number(h.antimatter)||0)<spec.cost)return {ok:false,fitted:true,item,spec,remaining,message:`${model.name} needs ${spec.cost} antimatter.`};
    return {ok:true,fitted:true,item,spec,remaining:0,message:isCloak?`${model.name}: shields down; ${spec.drain} antimatter per second. ${spec.phase?'Passes through ships and asteroids.':'Ship contact immediately reveals you.'}`:'Reveal cloaked ships within 900 units.'};
  }
  function deactivate(s,h=s,reason='Cloak disengaged'){
    const old=h.cloak;if(!old?.active)return {ok:false,error:'Cloak is already disengaged.'};
    const change=transition(s,h,0),item=device(h),model=window.nativeShipEquipment.model(item?.modelId??old.modelId??22);
    // Re-entry is a shared spatial operation, including forced reveals and fuel
    // exhaustion. Never restore a solid hull inside the object just crossed.
    if((model?.cloak?.phase||old.collisionPhased)&&old.hullType===Number(h.shipType)&&h.hull>0&&(h.system??s.system)===old.origin.system){
      const pose=window.nativeShipDefinitions.describe(s,h,{category:category(s,h)}),destination=window.nativeShipSystems.clearArrival(s,pose,[old.origin]);
      if(!destination)return {ok:false,error:'No clear space to decloak. Steer clear and try again.'};
      if(destination.x!==pose.x||destination.y!==pose.y)window.nativeShipSystems.relocate(s,h,category(s,h),destination,{heading:pose.heading,velocity:{x:pose.vx,y:pose.vy}});
    }
    if(item)item.readyAt=Math.max(Number(item.readyAt)||0,clock(s)+model.recharge/13);
    const maximum=old.hullType===Number(h.shipType)&&h.hull>0?window.nativeShipDefinitions.forEntity(s,h,{category:category(s,h)}).shields:0;
    h.shields=Math.max(0,Math.min(Math.max(Number(old.shieldReserve)||0,Number(h.shields)||0),maximum));
    h.cloak={...old,active:false,reason,change};
    actors(s).delete(h);publish(s,h);return {ok:true,active:false,message:reason+'.'};
  }
  function reconcile(s,h=s){
    if(h.cloak?.active&&!active(h))deactivate(s,h,'Cloaking device is no longer fitted to this hull');
  }
  function toggle(s,h=s){
    if(window.nativeSimulation.blocked())return {ok:false,error:'Resume flight before using cloak tools.'};
    reconcile(s,h);if(active(h))return deactivate(s,h);
    const q=status(s,h);if(!q.ok)return {ok:false,error:q.message};
    const pose=window.nativeShipDefinitions.describe(s,h,{category:category(s,h)}),change=transition(s,h,1);
    h.antimatter-=q.spec.cost;
    h.cloak={version:1,active:true,hullType:Number(h.shipType),instanceId:q.item.id,modelId:q.item.modelId,collisionPhased:!!q.spec.phase,shieldReserve:Math.max(0,Number(h.shields)||0),lastAt:clock(s),origin:{x:pose.x,y:pose.y,system:pose.system,heading:pose.heading},change};
    h.shields=0;actors(s).add(h);window.nativeCombatShots?.breakLocks(s,pose);publish(s,h);
    return {ok:true,active:true,message:q.spec.phase?'Phase cloak engaged. Ships and asteroids pass through you; shields down.':'Cloaked. Ship contact, weapons or mining reveal your ship; shields down.'};
  }
  function canTrack(s,source,target){
    const h=target?.entity||target;
    return !active(h)||source?.id!==undefined&&source.id===target?.id||source?.entity===h||source?.id==='player'&&!!h.playerOwned;
  }
  function perceivedTarget(s,source,target){
    if(canTrack(s,source,target))return target;
    const p=(target.entity||target).cloak.origin;
    return {...target,x:p.x,y:p.y,previousX:p.x,previousY:p.y,heading:p.heading,vx:0,vy:0,speed:0};
  }
  function maintain(s,h){
    if(h.phase==='retired'){actors(s).delete(h);return;}
    reconcile(s,h);if(!h.cloak?.active)return;
    if(h.shields>0){deactivate(s,h,'Raised shields revealed the ship');return;}
    if(cutting(h)){deactivate(s,h,'Mining revealed the ship');return;}
    const spec=profile(device(h));
    if(h.phase==='disabled'||h.phase==='destroyed'||h.journey||h.landed||h.localCruise||h.arrivalApproach||(h.system??s.system)!==h.cloak.origin.system||window.nativeShipDefinitions.isPhased?.(s,h)||h===s&&(window.vexedWarp?.active||window.nativeShipyardServices?.docked||window.nativePrometheus?.active(s))){deactivate(s,h,'Cloak disengaged for ship operations');return;}
    const fuel=Math.max(0,Number(h.antimatter)||0),spent=Math.max(0,clock(s)-(Number(h.cloak.lastAt)||0))*spec.drain;
    h.antimatter=Math.max(0,fuel-spent);h.cloak.lastAt=clock(s);h.shields=0;
    if(h.antimatter<=0)deactivate(s,h,'Cloak exhausted its antimatter supply');
  }
  function initialize(s){
    initialized.add(s);
    crews.set(s,new Set());
    for(const h of [s,...(s.civilianTraffic?.ships||[]),...(s.solEconomy?.freighters||[])])if(h.cloak?.active){actors(s).add(h);maintain(s,h);}
  }
  function advance(s,dt){if(!(dt>0)||window.nativeSimulation.blocked())return;if(!initialized.has(s))initialize(s);for(const h of crews.get(s)||[])maintain(s,h);}
  function pulse(s,h=s){
    const q=status(s,h,24);if(!q.ok)return {ok:false,error:q.message};
    const source=window.nativeShipDefinitions.describe(s,h,{category:category(s,h)}),r=q.spec.range;
    const nearby=window.nativeShipSystems.query(s,{system:source.system,minX:source.x-r,maxX:source.x+r,minY:source.y-r,maxY:source.y+r,swept:false,categories:['player','civilian','tug']}).bystanders;
    h.antimatter-=q.spec.cost;q.item.readyAt=clock(s)+window.nativeShipEquipment.model(24).recharge/13;
    let revealed=0;
    for(const target of nearby)if(target.entity!==h&&active(target.entity)&&Math.hypot(target.x-source.x,target.y-source.y)<=r){
      const item=device(target.entity),result=deactivate(s,target.entity,'Tachyon field disrupted the cloak');if(result.ok){if(item)item.readyAt=Math.max(item.readyAt,clock(s)+q.spec.revealSeconds);revealed++;}
    }
    if(active(h))deactivate(s,h,'Tachyon field activated');
    return {ok:true,revealed,message:`Tachyon field: ${revealed} cloaked ship${revealed===1?'':'s'} revealed.`};
  }
  window.nativeShipCloak=Object.freeze({active,collisionPhased,amount,presentation,status,toggle,deactivate,reconcile,canTrack,perceivedTarget,initialize,advance,pulse});
})();
