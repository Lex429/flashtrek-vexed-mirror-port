/* Common world-target interface. Controllers register consequences, not physics. */
(() => {
  'use strict';
  const kinds=new Map(),rockGeometry=new WeakMap(),collections=new WeakMap(),saveArrays=new WeakMap(),persistent=new WeakMap(),indexedRecords=new WeakMap(),membershipStamps=new WeakMap(),cellSize=256;let registryRevision=0;
  const clock=state=>window.nativeSimulation?.seconds?.(state)||(Number(state?.shipSimulation?.seconds)||0);
  const cacheRevisions=new WeakMap();
  function caches(state){
    const result=window.nativeSimulationFrame?.cache?.(state)||window.nativeSimulationFrame?.current(state)?.caches;
    if(result){
      const definitions=window.nativeShipDefinitions?.revision?.()||0,previous=cacheRevisions.get(result),quiet=!!window.nativeDevTraffic?.active(state);
      if(!previous||previous.registry!==registryRevision||previous.definitions!==definitions||previous.quiet!==quiet){result.clear();cacheRevisions.set(result,{registry:registryRevision,definitions,quiet});}
    }
    return result;
  }
  const register=(kind,adapter)=>{if(!adapter?.collect||!adapter?.hit)throw Error('A target adapter needs collect and hit');kinds.set(kind,adapter);registryRevision++;};
  // Observe membership, not ship state. The saved arrays remain ordinary JSON
  // arrays; no runtime index or observer is serialized. Retained raw aliases
  // must use explicit invalidate after same-length edits.
  function observeCollection(owner,field){
    if(!owner||!Array.isArray(owner[field]))return null;
    let fields=collections.get(owner);if(!fields)collections.set(owner,fields=new Map());
    let record=fields.get(field),items=owner[field];
    if(!record||items!==record.items&&items!==record.raw){
      record={raw:items,items:null,revision:(record?.revision||0)+1,length:items.length};
      record.items=new Proxy(items,{set(array,key,value){const changed=array[key]!==value,result=Reflect.set(array,key,value);if(changed){record.revision++;record.length=array.length;}return result;},
        deleteProperty(array,key){const present=key in array,result=Reflect.deleteProperty(array,key);if(present)record.revision++;return result;}});
      saveArrays.set(record.items,record.raw);fields.set(field,record);owner[field]=record.items;
    }
    if(record.length!==record.raw.length){record.length=record.raw.length;record.revision++;}
    return record;
  }
  const idKey=id=>String(id);
  // The native worker clone captures these original arrays synchronously. No
  // observer/index is saved, and the live published array is never replaced.
  function saveCollection(owner,field){const record=owner&&collections.get(owner)?.get(field);return record&&owner[field]===record.items?record.raw:owner?.[field];}
  const living=target=>target&&!target.phased&&!window.nativeDevTraffic?.excludes(target.state,target)&&(!target.entity||!(target.entity.hull<=0)&&!['destroyed','warp','arriving'].includes(target.entity.phase)&&(target.entity.system??target.system)===target.system)&&
    (target.category!=='player'||!target.state?.landed&&!window.vexedWarp?.active&&target.state?.system===target.system);
  function rockTarget(state,rock,system){
    const cached=rockGeometry.get(rock);
    if(cached&&['x','y','size','angle','vx','vy','previousX','previousY'].every(key=>cached[key]===rock[key]))return cached.target;
    const old=cached?.target,dimensions=old?.size===rock.size?old.dimensions:{width:rock.size,height:rock.size};
    const target={...rock,id:'rock:'+rock.slotId,rockId:rock.slotId,category:'asteroid',system,heading:rock.angle||0,
      dimensions,radius:rock.size*.43,entity:rock,targetable:true};
    rockGeometry.set(rock,{target,...Object.fromEntries(['x','y','size','angle','vx','vy','previousX','previousY'].map(key=>[key,rock[key]]))});
    if(!old||old.size!==rock.size)window.nativeSimulationFrame?.count(state,'asteroidGeometryBuilds');
    window.nativeSimulationFrame?.count(state,'asteroidDescriptors');return target;
  }
  const rockGone=(state,id)=>state.minedAsteroids?.includes(id)||state.destroyedAsteroids?.includes(id);
  function destructibleTargets(state,system,box,allowed){
    const result=[];
    for(const [category,adapter] of kinds)if(adapter.destructible&&(!allowed||allowed.has(category)))for(const target of adapter.collect(state,system)||[]){
      if(target.targetable===false||box&&!intersects(box,bounds(target)))continue;
      result.push({...target,category:target.category||category});
    }
    return result;
  }
  function asteroidTargets(state,system){
    return (window.nativeSolAsteroids?.forSystem?.(system)||(system===1?window.nativeSolAsteroids?.placements:[])||[])
      .filter(rock=>!rockGone(state,rock.slotId)).map(rock=>rockTarget(state,rock,system));
  }
  function collect(state,system=state.system){
    const targets=[];
    for(const [category,adapter] of kinds)if(window.nativeDevTraffic?.allowsCategory(state,category)!==false)for(const target of adapter.collect(state,system)||[])if(!window.nativeDevTraffic?.excludes(state,target,category))targets.push({...target,category:target.category||category});
    return targets;
  }
  function collectShips(state,system=state.system){
    const frameCache=caches(state),key='ships:'+system,cached=frameCache?.get(key);if(cached)return cached;
    const record=shipRecord(state,system);
    // Full inspection explicitly asks for all local actors. Bounded queries do
    // not perform this census; their candidates are sampled lazily below.
    for(const entry of Array.from(record.space.entries.values()))touch(state,record,entry);
    frameCache?.set(key,record.ships);return record.ships;
  }
  const poseFields=['x','y','angle','heading','previousX','previousY','vx','vy','speed','hull','shields','phase','journey','system','shipType','dimensions','localLeg','lifeLeg','motionKick','motionSpin','shipEquipment','sporeDrive','cloak'];
  const mineralFields=['shield','hull','engine','weapons','drive'];
  const hardwareBanks=['engineering','shield'];
  function hardwareValues(entity,definition){
    const eq=entity?.shipEquipment,values=[],levels=entity?.mineralUpgrades?.[entity.shipType];
    for(const kind of ['engineering','shield']){const slots=eq?.slots?.[kind]||[];values.push(slots.length);for(const id of slots)values.push(id,!!eq.instances?.[id]);}
    for(const upgrade of definition?.statUpgrades||[])values.push(eq?eq.instances?.[eq.slots?.engineering?.[0]]?.upgrades?.[upgrade.levelField]:entity[upgrade.levelField]);
    for(const key of mineralFields)values.push(levels?.[key]);return values;
  }
  function sameHardware(entry,entity){
    const values=entry.hardware,eq=entity?.shipEquipment,levels=entity?.mineralUpgrades?.[entity.shipType];if(!values)return false;let index=0;
    for(const kind of hardwareBanks){const slots=eq?.slots?.[kind],length=slots?.length||0;if(values[index++]!==length)return false;for(let slot=0;slot<length;slot++){const id=slots[slot];if(values[index++]!==id||values[index++]!==!!eq.instances?.[id])return false;}}
    const upgrades=entry.target.definition?.statUpgrades;if(upgrades)for(const upgrade of upgrades){const level=eq?eq.instances?.[eq.slots?.engineering?.[0]]?.upgrades?.[upgrade.levelField]:entity[upgrade.levelField];if(values[index++]!==level)return false;}
    for(const key of mineralFields)if(values[index++]!==levels?.[key])return false;
    return index===values.length;
  }
  function reusableRoute(entry,entity){
    if(!['civilian','tug'].includes(entry.target.category)||!(entity?.localLeg||entity?.lifeLeg)||typeof entry.target.definition?.dimensions==='function'||entry.definitionRevision!==(window.nativeShipDefinitions?.revision?.()||0))return false;
    const f=entry.fields;
    if(f[9]!==entity.hull||f[10]!==entity.shields||f[11]!==entity.phase||f[12]!==entity.journey||f[13]!==entity.system||f[14]!==entity.shipType||f[15]!==entity.dimensions||f[16]!==entity.localLeg||f[17]!==entity.lifeLeg||f[18]!==entity.motionKick||f[19]!==entity.motionSpin||f[20]!==entity.shipEquipment||f[21]!==entity.sporeDrive||f[22]!==entity.cloak)return false;
    return sameHardware(entry,entity);
  }
  function rememberPose(entity){return poseFields.map(key=>entity?.[key]);}
  function changed(entry){
    // These direct reads match poseFields in order. This is the inner loop of
    // every bounded query, including repeated unchanged reads within a step.
    const e=entry.target.entity,f=entry.fields;
    return f[0]!==e?.x||f[1]!==e?.y||f[2]!==e?.angle||f[3]!==e?.heading||f[4]!==e?.previousX||f[5]!==e?.previousY||f[6]!==e?.vx||f[7]!==e?.vy||f[8]!==e?.speed||f[9]!==e?.hull||f[10]!==e?.shields||f[11]!==e?.phase||f[12]!==e?.journey||f[13]!==e?.system||f[14]!==e?.shipType||f[15]!==e?.dimensions||f[16]!==e?.localLeg||f[17]!==e?.lifeLeg||f[18]!==e?.motionKick||f[19]!==e?.motionSpin||f[20]!==e?.shipEquipment||f[21]!==e?.sporeDrive||f[22]!==e?.cloak;
  }
  function describeActor(state,entity,category,id,supplied,reuse=false){
    const adapter=kinds.get(category);
    const definitions=window.nativeShipDefinitions;
    let target=reuse?{...supplied,x:entity.x,y:entity.y,heading:entity.heading??entity.angle??0,speed:entity.speed||0,vx:entity.vx||0,vy:entity.vy||0,previousX:entity.previousX??entity.x,previousY:entity.previousY??entity.y,angularVelocity:window.nativeShipMotion?.spinSample?.(entity.motionSpin,clock(state))?.velocity||0}:['player','civilian','tug'].includes(category)?(definitions.snapshot||definitions.describe)(state,entity,{category}):supplied||(adapter?.resolve?adapter.resolve(state,id,entity?.system??state.system):adapter?.collect(state,entity?.system??state.system)?.find(target=>entity?target.entity===entity:idKey(target.id)===idKey(id)));
    if(!target)return null;
    if(!target.category||target.system===undefined)target={...target,category:target.category||category,system:target.system??entity?.system??state.system};
    const leg=entity?.localLeg||entity?.lifeLeg;
    if(leg&&!entity.journey&&!entity.disputeId&&!entity.retaliationId&&!entity.projectileEvade){
      const at=clock(state),deadline=entity.nextActionAt??entity.lifeEventAt??Infinity,dt=window.nativeSimulationFrame?.fixedStep||1/60;
      const previous={x:entity.x,y:entity.y,heading:entity.heading,speed:entity.speed,motionKick:entity.motionKick,motionSpin:entity.motionSpin};
      const pose={...previous},previousAt=Math.min(at-dt,deadline);
      if(reuse&&supplied.sampledLeg===leg&&Math.abs(supplied.sampledAt-previousAt)<1e-9)Object.assign(previous,{x:supplied.x,y:supplied.y,heading:supplied.heading,speed:supplied.speed});else window.nativeShipMotion.sampleLeg(previous,leg,previousAt);
      window.nativeShipMotion.sampleLeg(pose,leg,Math.min(at,deadline));
      target={...target,x:pose.x,y:pose.y,heading:pose.heading,speed:pose.speed,vx:pose.vx||0,vy:pose.vy||0,previousX:previous.x,previousY:previous.y,
        sampledAt:Math.min(at,deadline),sampledLeg:leg,motionKick:pose.motionKick,motionSpin:pose.motionSpin};
    }
    window.nativeSimulationFrame?.count(state,reuse?'shipPoseDescriptions':'shipDescriptorBuilds');return target;
  }
  function membership(state,system){
    const npc=window.nativeNpcLives,sol=window.nativeSolEconomy,c=observeCollection(state.civilianTraffic,'ships'),t=observeCollection(state.solEconomy,'freighters');
    const definitions=window.nativeShipDefinitions.revision?.()||0,civilian=npc?.revision?.(state,system)??c?.revision??0,tugs=sol?.revision?.(state)??t?.revision??0,quiet=!!window.nativeDevTraffic?.active(state);
    let stamps=membershipStamps.get(state);if(!stamps)membershipStamps.set(state,stamps=new Map());const old=stamps.get(system);
    if(old&&old.registry===registryRevision&&old.definitions===definitions&&old.civilian===civilian&&old.tugs===tugs&&old.system===state.system&&old.quiet===quiet&&old.ships===c?.items&&old.freighters===t?.items)return old;
    const stamp={registry:registryRevision,definitions,civilian,tugs,system:state.system,quiet,ships:c?.items,freighters:t?.items};stamps.set(system,stamp);return stamp;
  }
  function shipRecord(state,system){
    let systems=persistent.get(state);if(!systems)persistent.set(state,systems=new Map());
    let record=systems.get(system);if(record?.building)return record;
    const revision=membership(state,system);if(record&&!record.dirty&&record.revision===revision)return record;
    if(record)for(const target of record.ships)indexedRecords.get(target.entity||target)?.delete(record);
    record={state,system,revision,building:true,ships:[],slots:new Map(),space:{grid:new Map(),entries:new Map(),overflow:new Set(),maxVelocity:0}};systems.set(system,record);
    for(const [category,adapter] of kinds)if(category!=='asteroid'&&!adapter.destructible&&window.nativeDevTraffic?.allowsCategory(state,category)!==false)for(const supplied of adapter.collect(state,system)||[]){
      if(window.nativeDevTraffic?.excludes(state,supplied,category))continue;
      const target=describeActor(state,supplied.entity,category,supplied.id,supplied)||supplied;if(living(target))insertTarget(record,{...target,category:target.category||category});
    }
    record.building=false;window.nativeSimulationFrame?.count(state,'shipSpatialBuilds');window.nativeSimulationFrame?.count(state,'shipMembershipBuilds');return record;
  }
  function insertTarget(record,target,reuseRoute=false){
    const identity=target.entity||target;let slots=record.slots.get(identity);if(!slots)record.slots.set(identity,slots=new Map());const old=slots.get(target.category);
    let owners=indexedRecords.get(identity);if(!owners)indexedRecords.set(identity,owners=new Set());owners.add(record);
    if(old===undefined){slots.set(target.category,record.ships.length);record.ships.push(target);}else record.ships[old]=target;
    let entry=record.space.entries.get(idKey(target.id));if(reuseRoute&&entry){entry.target=target;velocityBand(record.space,entry,Math.max(Math.abs(target.vx||0),Math.abs(target.vy||0)));}else{updateSpatial(record.space,target);entry=record.space.entries.get(idKey(target.id));entry.hardware=hardwareValues(target.entity,target.definition);entry.routeMotion=routeMotion(target);}
    entry.fields=rememberPose(target.entity);entry.at=Number(target.state?.shipSimulation?.seconds)||0;entry.definitionRevision=window.nativeShipDefinitions?.revision?.()||0;
  }
  function removeTarget(record,entry){
    const target=entry.target,identity=target.entity||target,index=record.slots.get(identity)?.get(target.category);if(index!==undefined){record.ships.splice(index,1);const slots=record.slots.get(identity);slots.delete(target.category);if(!slots.size){record.slots.delete(identity);indexedRecords.get(identity)?.delete(record);}for(let i=index;i<record.ships.length;i++)record.slots.get(record.ships[i].entity||record.ships[i]).set(record.ships[i].category,i);}
    velocityBand(record.space,entry,0);
    for(const key of entry.cells){const bucket=record.space.grid.get(key);bucket?.delete(idKey(target.id));if(!bucket?.size)record.space.grid.delete(key);}record.space.entries.delete(idKey(target.id));record.space.overflow.delete(idKey(target.id));
  }
  function touch(state,record,entry,reusableHint,changedHint){
    window.nativeSimulationFrame?.count(state,'shipPoseChecks');
    const entity=entry.target.entity,at=clock(state),scheduled=entity?.localLeg||entity?.lifeLeg;
    const reusable=reusableHint===undefined?reusableRoute(entry,entity):reusableHint,poseChanged=changedHint===undefined?changed(entry):changedHint;
    const retained=kinds.get(entry.target.category)?.retainedPose&&entry.definitionRevision===(window.nativeShipDefinitions?.revision?.()||0);
    if(!poseChanged&&(!scheduled||entry.at===at)&&(!scheduled||reusable||retained))return entry.target;
    const target=describeActor(state,entity,entry.target.category,entry.target.id,reusable?entry.target:undefined,reusable);
    if(!reusable&&entry.target.category==='civilian')window.nativeNpcLives?.observeMotion?.(state,entity);
    if(!living(target)||target.system!==record.system){removeTarget(record,entry);clearCaches(state,record.system);return null;}
    const previous=entry.target;insertTarget(record,target,reusable);window.nativeSimulationFrame?.trackPose?.(state,entity,previous,target);
    const scene=caches(state)?.get('targets:'+record.system);if(scene){const index=scene.scene.targets.indexOf(previous);if(index>=0)scene.scene.targets[index]=target;scene.byId.set(idKey(target.id),target);}updateNeighborhoods(state,record.system,target);return target;
  }
  function presentation(state,entity=state,category=entity===state?'player':'civilian',system=entity.system??state.system){
    const frame=window.nativeSimulationFrame?.current(state);
    if(!frame)return window.nativeShipDefinitions.describe(state,entity,{category});
    const cacheKey='presentation:'+system;let cached=frame.caches.get(cacheKey);
    if(!cached){cached=new Map(collectShips(state,system).map(target=>[target.entity,target]));frame.caches.set(cacheKey,cached);}
    const target=cached.get(entity);
    return target?.category===category?target:window.nativeShipDefinitions.describe(state,entity,{category});
  }
  function scene(state,{system=state.system}={}){
    const frameCache=caches(state),cacheKey='targets:'+system,cached=frameCache?.get(cacheKey);
    if(cached)return cached.scene;
    const ships=collectShips(state,system),rocks=asteroidTargets(state,system),destructibles=destructibleTargets(state,system),targets=[...ships,...rocks,...destructibles];
    const bodies=bodyTargets(state,system);
    const result={state,targets,bystanders:ships,rocks,destructibles,bodies,
      querySwept:(from,to,padding=0,{instant=false,horizon=0}={})=>query(state,{system,
        minX:Math.min(from.x,to.x)-padding,minY:Math.min(from.y,to.y)-padding,maxX:Math.max(from.x,to.x)+padding,maxY:Math.max(from.y,to.y)+padding,swept:!instant,predictSeconds:horizon})};
    frameCache?.set(cacheKey,{scene:result,byId:new Map(targets.map(target=>[idKey(target.id),target])),space:null});
    window.nativeSimulationFrame?.count(state,'sceneCollections');
    return result;
  }
  function clearCaches(state,system){
    const frameCache=caches(state);if(!frameCache)return;
    if(system===undefined)frameCache.clear();else{frameCache.delete('targets:'+system);frameCache.delete('ships:'+system);frameCache.delete('shipSlots:'+system);frameCache.delete('spatial:'+system);frameCache.delete('neighborhood:'+system);}
  }
  function refreshDestructibles(state){
    const cache=caches(state);if(cache)for(const key of cache.keys())if(typeof key==='string'&&(key.startsWith('targets:')||key.startsWith('collision:')))cache.delete(key);
  }
  function invalidate(state,system){
    window.nativeSolAsteroids?.invalidateIndex?.(system);
    window.nativeNpcLives?.invalidateMembership?.(state);window.nativeSolEconomy?.invalidateMembership?.(state);invalidateShips(state,system);
  }
  function invalidateShips(state,system){const records=persistent.get(state);if(system===undefined){for(const record of records?.values()||[])record.dirty=true;}else{const record=records?.get(system);if(record)record.dirty=true;}window.nativeShipRepairs?.invalidateMembership?.(state);clearCaches(state,system);}
  function acknowledge(state,record){if(!record.dirty&&!record.building&&(!window.nativeNpcLives?.ready||window.nativeNpcLives.ready(state)))record.revision=membership(state,record.system);}
  // A scene is a live registry view for this integration step. Replace only the
  // changed descriptor; previously returned descriptor snapshots stay immutable.
  function refreshShip(state,entity,category,system=category==='tug'?1:entity.system??state.system,prepared){
    if(category==='civilian')window.nativeNpcLives?.observeMotion?.(state,entity);
    if(category==='tug')window.nativeSolEconomy?.observeMotion?.(state,entity);
    window.nativeShipRepairs?.observe?.(state,entity,category);
    const records=persistent.get(state);if(!records)return;
    // A mutation belongs to the actor's indexed records, not every system ever
    // inspected. Rebuild/removal keep this reverse view with the same owner.
    for(const owned of indexedRecords.get(entity)||[]){window.nativeSimulationFrame?.count(state,'shipRefreshRecordChecks');const otherSystem=owned.system;if(owned.state===state&&records.get(otherSystem)===owned&&otherSystem!==system&&!owned.building){const index=owned.slots.get(entity)?.get(category);if(index!==undefined){removeTarget(owned,owned.space.entries.get(idKey(owned.ships[index].id)));acknowledge(state,owned);clearCaches(state,otherSystem);}}}
    const record=records.get(system);if(!record||record.building)return;
    const index=record.slots.get(entity)?.get(category),previous=index===undefined?null:record.ships[index],oldEntry=previous&&record.space.entries.get(idKey(previous.id));
    // An explicit notification may change nested equipment/upgrades without
    // changing any pose field. Only pure query touch() may reuse that signature.
    let target=prepared||describeActor(state,entity,category,previous?.id??entity.id);
    if(prepared&&target&&target===previous)return previous;
    if(!target&&!previous&&!['player','civilian','tug'].includes(category))target=kinds.get(category)?.collect(state,system)?.find(t=>t.entity===entity);
    if(!living(target)||target.system!==system){if(oldEntry){removeTarget(record,oldEntry);acknowledge(state,record);clearCaches(state,system);}return null;}
    insertTarget(record,target);window.nativeSimulationFrame?.trackPose?.(state,entity,previous||target,target);
    acknowledge(state,record);
    const frameCache=caches(state),scene=frameCache?.get('targets:'+system);
    if(scene&&previous){const sceneIndex=scene.scene.targets.indexOf(previous);if(sceneIndex>=0)scene.scene.targets[sceneIndex]=target;scene.byId.set(idKey(target.id),target);}else if(!previous)clearCaches(state,system);
    updateNeighborhoods(state,system,target);return target;
  }
  // Route owners call this only after sampling an unchanged committed leg.
  // Its full swept route remains indexed; an unobserved pose needs no new
  // equipment/geometry description until a bounded query actually reads it.
  function sampledShip(state,entity,category,system=category==='tug'?1:entity.system??state.system,before){
    const record=persistent.get(state)?.get(system);if(!record||record.building)return;
    const index=record.slots.get(entity)?.get(category),entry=index===undefined?null:record.space.entries.get(idKey(record.ships[index].id)),leg=entity.localLeg||entity.lifeLeg;
    if(!entry||record.dirty||!leg||!reusableRoute(entry,entity))return refreshShip(state,entity,category,system);
    const target=entry.target,at=clock(state),heading=entity.heading??entity.angle??0;
    velocityBand(record.space,entry,Math.max(Math.abs(entity.vx||0),Math.abs(entity.vy||0)));
    window.nativeSimulationFrame?.count(state,'shipPoseNotifications');
    if(entry.at===at&&target.x===entity.x&&target.y===entity.y&&target.heading===heading&&target.speed===entity.speed&&target.vx===(entity.vx||0)&&target.vy===(entity.vy||0)){
      entry.fields=rememberPose(entity);window.nativeSimulationFrame?.count(state,'shipPoseAcknowledgements');return target;
    }
    const frameCache=caches(state);if(frameCache?.has('targets:'+system)||frameCache?.has('ships:'+system)||frameCache?.has('neighborhood:'+system))return refreshShip(state,entity,category,system);
    entry.fields=rememberPose(entity);entry.at=-Infinity;
    const current={x:entity.x,y:entity.y,heading,system,shipType:entity.shipType,speed:entity.speed,vx:entity.vx,vy:entity.vy};
    window.nativeSimulationFrame?.trackPose?.(state,entity,before||target,current);window.nativeSimulationFrame?.count(state,'shipPoseDeferrals');return target;
  }
  function refreshAsteroid(state,rock){
    const frameCache=caches(state),system=rock.system??1,record=frameCache?.get('targets:'+system);
    // Query-only consumers read the existing asteroid index and authoritative
    // pose lazily. Offscreen motion needs no display/collision descriptor until
    // a full scene already retains one or a bounded query actually finds it.
    if(!record&&!frameCache?.has('neighborhood:'+system))return;
    if(rockGone(state,rock.slotId)){frameCache?.delete('targets:'+system);updateNeighborhoods(state,system,rockTarget(state,rock,system));return null;}
    const target=rockTarget(state,rock,system);
    updateNeighborhoods(state,system,target);if(!record)return target;
    const previous=record.byId.get(idKey(target.id));
    if(previous){record.scene.rocks[record.scene.rocks.indexOf(previous)]=target;record.scene.targets[record.scene.targets.indexOf(previous)]=target;record.byId.set(idKey(target.id),target);}
    else frameCache.delete('targets:'+system);
    return target;
  }
  function extent(target){return Math.max(1,target.radius||15,target.category==='asteroid'?0:Math.hypot(target.dimensions?.width||0,target.dimensions?.height||0)*.5,target.radii?.rx||0,target.radii?.ry||0,target.hullRadii?.rx||0,target.hullRadii?.ry||0);}
  function bounds(target,swept=true,predictSeconds=0){
    const radius=extent(target),x0=swept?(target.previousX??target.x):target.x,y0=swept?(target.previousY??target.y):target.y;
    const x1=target.x+(target.vx||0)*predictSeconds,y1=target.y+(target.vy||0)*predictSeconds;
    return {minX:Math.min(x0,target.x,x1)-radius,minY:Math.min(y0,target.y,y1)-radius,maxX:Math.max(x0,target.x,x1)+radius,maxY:Math.max(y0,target.y,y1)+radius};
  }
  const intersects=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minY<=b.maxY&&a.maxY>=b.minY;
  function cells(box){const minX=Math.floor(box.minX/cellSize),maxX=Math.floor(box.maxX/cellSize),minY=Math.floor(box.minY/cellSize),maxY=Math.floor(box.maxY/cellSize);return {minX,maxX,minY,maxY,count:(maxX-minX+1)*(maxY-minY+1)};}
  function updateSpatial(space,target){
    const id=idKey(target.id),old=space.entries.get(id);
    const box=indexBounds(target),range=cells(box);
    const band=velocityBand(space,old,Math.max(Math.abs(target.vx||0),Math.abs(target.vy||0)));
    if(old&&range.minX===old.range.minX&&range.maxX===old.range.maxX&&range.minY===old.range.minY&&range.maxY===old.range.maxY){old.target=target;old.box=box;return;}
    if(old){for(const key of old.cells){const bucket=space.grid.get(key);bucket?.delete(id);if(!bucket?.size)space.grid.delete(key);}space.overflow.delete(id);}
    const entry={target,box,range,cells:[],velocityBand:band};space.entries.set(id,entry);
    if(range.count>4096)space.overflow.add(id);
    else for(let x=range.minX;x<=range.maxX;x++)for(let y=range.minY;y<=range.maxY;y++){
      const key=x+':'+y;let bucket=space.grid.get(key);if(!bucket)space.grid.set(key,bucket=new Set());bucket.add(id);entry.cells.push(key);
    }
  }
  function velocityBand(space,entry,velocity){
    const band=velocity>0?2**Math.ceil(Math.log2(velocity)):0,old=entry?.velocityBand||0;if(old===band)return band;
    const counts=space.velocities||=new Map();if(old){const count=(counts.get(old)||0)-1;if(count>0)counts.set(old,count);else counts.delete(old);}
    if(band)counts.set(band,(counts.get(band)||0)+1);if(entry)entry.velocityBand=band;
    if(band>space.maxVelocity)space.maxVelocity=band;else if(old===space.maxVelocity&&!counts.has(old)){space.maxVelocity=0;for(const value of counts.keys())space.maxVelocity=Math.max(space.maxVelocity,value);}return band;
  }
  function indexBounds(target){
    const box=bounds(target),entity=target.entity,leg=entity?.localLeg||entity?.lifeLeg;if(!leg||entity.journey)return box;
    const radius=extent(target),include=part=>{for(const point of [part.start,part.goal])if(point){box.minX=Math.min(box.minX,point.x-radius);box.minY=Math.min(box.minY,point.y-radius);box.maxX=Math.max(box.maxX,point.x+radius);box.maxY=Math.max(box.maxY,point.y+radius);}for(const child of part.segments||[])include(child);};include(leg);
    const kick=entity.motionKick;if(kick){const duration=Math.max(0,kick.duration||3),dx=Math.abs(kick.x||0)+Math.abs(kick.vx||0)*duration,dy=Math.abs(kick.y||0)+Math.abs(kick.vy||0)*duration;box.minX-=dx;box.maxX+=dx;box.minY-=dy;box.maxY+=dy;}return box;
  }
  const routeNumbers=['startedAt','duration','distance','heading','headingStart','turnSeconds','initialSpeed','peakSpeed','acceleration','braking','accelSeconds','cruiseSeconds','brakeSeconds','accelDistance'];
  const pointDistance=(a,b)=>a&&b&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&Number.isFinite(b.x)&&Number.isFinite(b.y)?Math.hypot(a.x-b.x,a.y-b.y):Infinity;
  const closeRoute=(a,b)=>Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(a),Math.abs(b));
  // Keep the complete route in the spatial owner. This extra bound only proves
  // that an unchanged, supported route cannot reach a query at the requested
  // time. Invalid/legacy commands without sufficient metadata use normal touch.
  function routeMotion(target){
    const leg=target.entity?.localLeg||target.entity?.lifeLeg;if(!leg)return null;
    function inspect(part){
      if(!part||part.valid===false||!Number.isFinite(pointDistance(part.start,part.goal))||!Number.isFinite(part.startedAt)||!Number.isFinite(part.duration)||part.duration<0)return null;
      if(part.version===3){
        if(!part.segments?.length)return null;let speed=0,padding=0,cursor=part.startedAt,previous=part.start;
        for(const child of part.segments){const value=inspect(child),gap=pointDistance(previous,child?.start);if(!value||!closeRoute(cursor,child.startedAt)||!Number.isFinite(gap))return null;speed=Math.max(speed,value.speed);padding+=value.padding+gap+value.speed*Math.abs(cursor-child.startedAt);cursor=child.startedAt+child.duration;previous=child.goal;}
        if(!closeRoute(cursor,part.startedAt+part.duration))return null;padding+=pointDistance(previous,part.goal);return Number.isFinite(padding)?{speed,padding}:null;
      }
      if(part.version!==2||!routeNumbers.every(key=>Number.isFinite(part[key]))||['initialSpeed','peakSpeed','acceleration','braking','accelSeconds','cruiseSeconds','brakeSeconds','accelDistance'].some(key=>part[key]<0))return null;
      const distance=pointDistance(part.start,part.goal);if(distance<=1e-6)return {speed:0,padding:distance};if(!(part.distance>0))return null;
      const endSpeed=part.initialSpeed+part.acceleration*part.accelSeconds,accelDistance=(part.initialSpeed+endSpeed)*part.accelSeconds/2,
        totalDistance=part.accelDistance+part.peakSpeed*part.cruiseSeconds+(part.peakSpeed+Math.max(0,part.peakSpeed-part.braking*part.brakeSeconds))*part.brakeSeconds/2,
        travelSeconds=part.accelSeconds+part.cruiseSeconds+part.brakeSeconds;
      if(!closeRoute(endSpeed,part.peakSpeed)||!closeRoute(accelDistance,part.accelDistance)||!closeRoute(totalDistance,part.distance)||part.duration<travelSeconds||part.travelSeconds!==undefined&&(!Number.isFinite(part.travelSeconds)||!closeRoute(part.travelSeconds,travelSeconds)))return null;
      const scale=distance/part.distance,speed=Math.max(part.initialSpeed,endSpeed,part.peakSpeed)*Math.max(1,scale),padding=(Math.abs(accelDistance-part.accelDistance)+Math.abs(totalDistance-part.distance))*scale+speed*Math.abs((part.travelSeconds??travelSeconds)-travelSeconds);
      return Number.isFinite(speed+padding)?{speed,padding}:null;
    }
    const result=inspect(leg);return result?{...result,leg,radius:extent(target)}:null;
  }
  function temporallyDistant(state,entry,box,swept,predictSeconds,reusable,poseChanged){
    const target=entry.target,entity=target.entity,motion=entry.routeMotion;
    if(!reusable||poseChanged||!motion||motion.leg!==target.sampledLeg||entity.motionKick||entity.motionSpin||entity.journey||entity.disputeId||entity.retaliationId||entity.projectileEvade||!Number.isFinite(target.sampledAt))return false;
    const at=clock(state),deadline=entity.nextActionAt??entity.lifeEventAt??Infinity,currentAt=Math.min(at,deadline),previousAt=Math.min(at-(window.nativeSimulationFrame?.fixedStep||1/60),deadline),
      elapsed=Math.max(Math.abs(currentAt-target.sampledAt),swept?Math.abs(previousAt-target.sampledAt):0),radius=motion.radius+motion.padding+motion.speed*(elapsed+predictSeconds)+1e-6;
    if(!Number.isFinite(radius))return false;window.nativeSimulationFrame?.count(state,'spatialShipTemporalChecks');
    const outside=target.x+radius<box.minX||target.y+radius<box.minY||target.x-radius>box.maxX||target.y-radius>box.maxY;
    if(outside)window.nativeSimulationFrame?.count(state,'spatialShipTemporalRejects');return outside;
  }
  function spatial(record){
    if(!record.space){record.space={grid:new Map(),entries:new Map(),overflow:new Set(),maxVelocity:0};for(const target of record.scene.bystanders)updateSpatial(record.space,target);}
    return record.space;
  }
  function query(state,{system=state.system,minX,minY,maxX,maxY,swept=true,predictSeconds=0,categories}={}){
    const record=shipRecord(state,system),space=record.space;
    const box={minX,minY,maxX,maxY};
    if(![minX,minY,maxX,maxY].every(Number.isFinite))return scene(state,{system});
    predictSeconds=Number.isFinite(Number(predictSeconds))?Math.max(0,Number(predictSeconds)):0;
    const reach=space.maxVelocity*predictSeconds,searchBox={minX:minX-reach,minY:minY-reach,maxX:maxX+reach,maxY:maxY+reach},range=cells(searchBox),ids=new Set();
    // A large mostly empty window should not visit thousands of empty cells
    // when this system has only a few physical entries. Dense/local queries
    // retain the grid; both paths use identical conservative swept bounds.
    if(range.count>space.entries.size*2){
      for(const [id,entry] of space.entries)if(intersects(searchBox,entry.box))ids.add(id);
      window.nativeSimulationFrame?.count(state,'spatialShipEntryBounds',space.entries.size);window.nativeSimulationFrame?.count(state,'spatialShipEntryQueries');
    }else{
      for(const id of space.overflow)ids.add(id);
      for(let x=range.minX;x<=range.maxX;x++)for(let y=range.minY;y<=range.maxY;y++)for(const id of space.grid.get(x+':'+y)||[])ids.add(id);
      window.nativeSimulationFrame?.count(state,'spatialShipGridCells',range.count);
    }
    const allowed=categories?new Set(Array.isArray(categories)?categories:[categories]):null,bystanders=[];
    for(const id of ids){const entry=space.entries.get(id);if(!entry||allowed&&!allowed.has(entry.target.category))continue;const reusable=reusableRoute(entry,entry.target.entity),poseChanged=changed(entry);if(temporallyDistant(state,entry,box,swept,predictSeconds,reusable,poseChanged))continue;const target=touch(state,record,entry,reusable,poseChanged);if(target&&living(target)&&intersects(box,bounds(target,swept,predictSeconds)))bystanders.push(target);}
    const asteroids=window.nativeSolAsteroids,nearRocks=allowed&&!allowed.has('asteroid')?[]:asteroids?.queryBounds?asteroids.queryBounds(system,box,{swept,predictSeconds}):asteroids?.forSystem?.(system)||(system===1?asteroids?.placements:[])||[];
    const rocks=[];for(const rock of nearRocks)if(!rockGone(state,rock.slotId)){
      const target=rockTarget(state,rock,system);if(intersects(box,bounds(target,swept,predictSeconds)))rocks.push(target);
    }
    window.nativeSimulationFrame?.count(state,'spatialQueries');window.nativeSimulationFrame?.count(state,'spatialShipCandidates',ids.size);window.nativeSimulationFrame?.count(state,'spatialAsteroidCandidates',nearRocks.length);
    const bodies=bodyTargets(state,system);
    const destructibles=destructibleTargets(state,system,box,allowed);
    return {state,targets:[...bystanders,...rocks,...destructibles],bystanders,rocks,destructibles,bodies,
      querySwept:(from,to,padding=0,{instant=false,horizon=0}={})=>query(state,{system,minX:Math.min(from.x,to.x)-padding,minY:Math.min(from.y,to.y)-padding,maxX:Math.max(from.x,to.x)+padding,maxY:Math.max(from.y,to.y)+padding,swept:!instant,predictSeconds:horizon})};
  }
  function updateNeighborhoods(state,system,target){
    const groups=caches(state)?.get('neighborhood:'+system);if(!groups)return;
    const asteroid=target.category==='asteroid',id=idKey(target.id);
    for(const record of groups.values()){
      const targets=asteroid?record.rocks:record.ships;
      const include=(asteroid?!rockGone(state,target.rockId):living(target))&&intersects(record.box,bounds(target,true,record.predictSeconds));
      if(include)targets.set(id,target);else targets.delete(id);
    }
  }
  // A bounded read model for controllers whose movement/geometry mutations are
  // published through refreshShip/refreshAsteroid. It lasts one physical step,
  // updates when each actor moves, and never substitutes for ordinary query's
  // validation of arbitrary raw edits. Geometry still belongs to this owner.
  function neighborhood(state,options={}){
    const {system=state.system,minX,minY,maxX,maxY,categories}=options,area=window.nativeShipDetail?.region?.(state),frameCache=caches(state);
    if(!area||area.system!==system||!frameCache||![minX,minY,maxX,maxY].every(Number.isFinite))return query(state,options);
    const predictSeconds=Number.isFinite(options.predictSeconds)?Math.max(0,options.predictSeconds):0;
    const swept=options.swept!==false,reach=Math.max(1,(maxX-minX)/2,(maxY-minY)/2),band=Math.max(1024,2**Math.ceil(Math.log2(reach)));
    if(minX<area.minX-band||minY<area.minY-band||maxX>area.maxX+band||maxY>area.maxY+band)return query(state,options);
    const owner=shipRecord(state,system),groupKey='neighborhood:'+system;
    let groups=frameCache.get(groupKey);if(!groups)frameCache.set(groupKey,groups=new Map());
    const key=area.generation+':'+band+':'+predictSeconds,box={minX,minY,maxX,maxY};let record=groups.get(key);
    if(!record||record.owner!==owner||!intersects(record.box,box)||minX<record.box.minX||minY<record.box.minY||maxX>record.box.maxX||maxY>record.box.maxY){
      const broad={minX:area.minX-band,minY:area.minY-band,maxX:area.maxX+band,maxY:area.maxY+band};
      const found=query(state,{system,...broad,predictSeconds});
      record={owner,box:broad,predictSeconds,ships:new Map(found.bystanders.map(t=>[idKey(t.id),t])),rocks:new Map(found.rocks.map(t=>[idKey(t.id),t])),bodies:found.bodies};
      if(!groups.has(key)&&groups.size>=32)groups.delete(groups.keys().next().value);
      groups.set(key,record);window.nativeSimulationFrame?.count(state,'steeringNeighborhoodBuilds');
    }
    const allowed=categories?new Set(Array.isArray(categories)?categories:[categories]):null,bystanders=[],rocks=[];
    for(const target of record.ships.values())if((!allowed||allowed.has(target.category))&&living(target)&&intersects(box,bounds(target,swept,predictSeconds)))bystanders.push(target);
    if(!allowed||allowed.has('asteroid'))for(const target of record.rocks.values())if(!rockGone(state,target.rockId)&&intersects(box,bounds(target,swept,predictSeconds)))rocks.push(target);
    window.nativeSimulationFrame?.count(state,'steeringNeighborhoodReads');
    return {state,targets:[...bystanders,...rocks],bystanders,rocks,destructibles:[],bodies:record.bodies,
      querySwept:(from,to,padding=0,{instant=false,horizon=0}={})=>query(state,{system,minX:Math.min(from.x,to.x)-padding,minY:Math.min(from.y,to.y)-padding,maxX:Math.max(from.x,to.x)+padding,maxY:Math.max(from.y,to.y)+padding,swept:!instant,predictSeconds:horizon})};
  }
  function bodyTargets(state,system){
    const frameCache=caches(state),key='bodies:'+system,cached=frameCache?.get(key);if(cached)return cached;
    const bodies=window.nativeSystemCatalog?window.nativeSystemCatalog.bodies(system).filter(b=>b.kind!=='belt'&&!b.occludedBy).map(b=>({x:b.x-220,y:b.y+75,radius:(b.size||100)*.44})):system===1?(window.nativeSystemHub?.sol||[]).filter(body=>body.id!==6).map(body=>({x:body.x-220,y:body.y+75,radius:(window.vexedSolFlight?.bodySize(body)||100)*.44})):[];
    frameCache?.set(key,bodies);return bodies;
  }
  function collisionScene(state,{system=state.system}={}){
    const frameCache=caches(state),key='collision:'+system,cached=frameCache?.get(key);if(cached)return cached;
    const result={state,bystanders:[],rocks:[],destructibles:[],bodies:bodyTargets(state,system),querySwept:(from,to,padding=0,{instant=false,horizon=0}={})=>query(state,{system,minX:Math.min(from.x,to.x)-padding,minY:Math.min(from.y,to.y)-padding,maxX:Math.max(from.x,to.x)+padding,maxY:Math.max(from.y,to.y)+padding,swept:!instant,predictSeconds:horizon})};
    frameCache?.set(key,result);return result;
  }
  function resolve(state,id,system=state.system){
    const frameCache=caches(state);
    // An ID lookup must not prepare a complete asteroid scene to find one ship.
    const key=idKey(id);let entity,category;
    const retained=persistent.get(state)?.get(system),retainedEntry=retained?.space.entries.get(key);
    if(retainedEntry&&!retained.dirty&&retained.revision===membership(state,system)&&kinds.get(retainedEntry.target.category)?.retainedPose){
      const target=touch(state,retained,retainedEntry);return living(target)&&target.system===system?target:null;
    }
    if(key==='player'){entity=state;category='player';if(system!==state.system||state.hull<=0||state.landed||window.vexedWarp?.active||window.nativeShipDefinitions.isPhased(state))return null;}
    else if(key.startsWith('tug:')){entity=window.nativeSolEconomy?.find?window.nativeSolEconomy.find(state,key.slice(4)):state.solEconomy?.freighters?.find(ship=>idKey(ship.id)===key.slice(4));category='tug';}
    else{entity=window.nativeNpcLives?.find?.(state,key)??(!window.nativeNpcLives?.find?state.civilianTraffic?.ships?.find(ship=>idKey(ship.id)===key):null);category='civilian';}
    if(entity){const record=persistent.get(state)?.get(system),index=record?.slots.get(entity)?.get(category),entry=index===undefined?null:record.space.entries.get(idKey(record.ships[index].id));const target=entry?touch(state,record,entry):describeActor(state,entity,category,key);if(!living(target)||target.system!==system)return null;return refreshShip(state,entity,category,system,target)||target;}
    if(key.startsWith('rock:')){const rock=window.nativeSolAsteroids?.find?.(Number(key.slice(5)),system)||(window.nativeSolAsteroids?.forSystem?.(system)||window.nativeSolAsteroids?.placements||[]).find(rock=>idKey(rock.slotId)===key.slice(5));return rock&&!rockGone(state,rock.slotId)?rockTarget(state,rock,system):null;}
    // Optional category resolvers (including owned repair drones) already know
    // their entities. Consult them before preparing unrelated fleet/rock views.
    for(const [registeredCategory,adapter] of kinds){
      if(!adapter.resolve)continue;
      const resolved=adapter.resolve(state,id,system);if(!resolved||idKey(resolved.id)!==key)continue;
      const target={...resolved,category:resolved.category||registeredCategory,system:resolved.system??resolved.entity?.system??system};
      if(!living(target)||target.system!==system)return null;
      return target.entity?refreshShip(state,target.entity,target.category,system,target)||target:target;
    }
    if(!frameCache)return collect(state,system).find(target=>idKey(target.id)===key)||null;
    scene(state,{system});
    const target=frameCache.get('targets:'+system)?.byId.get(idKey(id));if(!target)return null;
    const targetEntity=target.entity;
    if(target.category==='asteroid')return state.minedAsteroids?.includes(target.rockId)||state.destroyedAsteroids?.includes(target.rockId)?null:target;
    if(targetEntity&&(targetEntity.hull<=0||['destroyed','warp','arriving'].includes(targetEntity.phase)||(targetEntity.system??system)!==system))return null;
    // A resolver's missing result is authoritative, for example a stowed drone;
    // do not fall back to a stale cached descriptor for that category.
    return kinds.get(target.category)?.resolve?null:target;
  }
  // Inspection is a lightweight read model, not collision collection or simulation activation.
  // Categories with transit/dead entities supply inspect; ordinary extensions inherit collect.
  function inspectAll(state){
    if(!state)return [];
    const result=[],seen=new Set();
    for(const [category,adapter] of kinds){
      if(category==='asteroid'||adapter.destructible||window.nativeDevTraffic?.allowsCategory(state,category)===false)continue;
      const entries=adapter.inspect?adapter.inspect(state):
        (window.VexedMirrorWorld.systems||[{id:state.system}]).flatMap(system=>adapter.collect(state,system.id)||[]);
      for(const target of entries||[]){
        if(window.nativeDevTraffic?.excludes(state,target,category))continue;
        const key=String(target.id);if(seen.has(key))continue;seen.add(key);
        result.push({...target,category:target.category||category});
      }
    }
    return result;
  }
  function applyHit(state,result,event,source){
    const collisionTarget=result.target;if(!collisionTarget)return {ok:false};
    // Refresh after every collision: earlier shots may already have destroyed it.
    const target=resolve(state,collisionTarget.id,collisionTarget.system??source.system??state.system);
    if(!target)return {ok:false};
    const impact={from:result.from||result.point,point:result.point,contact:result.contact,collision:result,
      kind:event.kind,weaponEventId:event.id,source:source.id==='player'?'player':'ai',sourceId:source.id,sourceGovernmentId:event.sourceGovernmentId??source.entity?.ownerGovernmentId,sourcePlayerOwned:event.sourcePlayerOwned??window.nativeWeaponRules?.playerOwned?.(state,source)};
    return applyDamage(state,target,event.damage,impact);
  }
  function applyDamage(state,target,amount,impact={}){
    if(impact?.sourceId!=null&&!impact.physicalContact&&window.nativeWeaponRules?.canHit?.({id:impact.sourceId},target)===false)return {ok:false,reason:'own-ship'};
    const damageResult=kinds.get(target.category)?.hit(state,target,amount,impact)||{ok:false};
    if(kinds.get(target.category)?.destructible)refreshDestructibles(state);
    else if(['player','civilian','tug'].includes(target.category))refreshShip(state,target.entity,target.category,target.system);
    else if(target.category==='asteroid')refreshAsteroid(state,target.entity);
    else if(target.entity)refreshShip(state,target.entity,target.category,target.system);
    else invalidate(state,target.system);return damageResult;
  }
  function visualImpact(state,target,event){return kinds.get(target.category)?.visualImpact?.(state,target,event);}
  function resolved(state,result,event){for(const adapter of kinds.values())adapter.onResolved?.(state,result,event);}
  // Conservative surface-free arrival for abilities that cross solid hulls.
  // Uses the ordinary spatial registry, including moving and saved rock poses.
  function clearArrival(state,ship,fallbacks=[]){
    // Continue can accept a decloak before its first physics step. Restore saved
    // displaced rock poses before choosing a solid arrival surface.
    window.nativeAsteroidMotion?.ensure(state);
    const radius=window.nativeShipMotion.shipRadius(ship)+20;
    const clear=point=>{
      const scene=query(state,{system:ship.system,minX:point.x-radius,maxX:point.x+radius,minY:point.y-radius,maxY:point.y+radius,swept:false});
      for(const obstacle of [...scene.bystanders,...scene.destructibles,...scene.rocks]){
        if(obstacle.entity===ship.entity||obstacle.phased||obstacle.collisionPhased)continue;
        const size=obstacle.category==='asteroid'?(obstacle.radius||obstacle.size*.5):window.nativeShipMotion.shipRadius(obstacle);
        if(Math.hypot(point.x-obstacle.x,point.y-obstacle.y)<radius+size)return false;
      }
      return window.nativeShipMotion.navigationBodies(ship.system).every(body=>Math.hypot(point.x-body.x,point.y-body.y)>=radius+body.radius+30);
    };
    for(const center of [ship,...fallbacks]){
      if(!Number.isFinite(center?.x)||!Number.isFinite(center?.y))continue;
      if(clear(center))return {x:center.x,y:center.y};
      for(const distance of [48,96,180,320,640,1280,2560,4096,8192,16384,32768,65536])for(let i=0;i<16;i++){
        const angle=ship.heading+i*Math.PI/8,point={x:center.x+Math.cos(angle)*distance,y:center.y+Math.sin(angle)*distance};
        if(clear(point))return point;
      }
    }
    return null;
  }
  function applyContact(state,ship,pose){
    if(ship.phased||ship.collisionPhased||window.nativeShipDefinitions.isPhased(state,ship.entity)||window.nativeShipCloak?.collisionPhased(ship.entity))return;
    const entity=ship.entity,offsetX=ship.category==='player'?ship.x-entity.x:0,offsetY=ship.category==='player'?ship.y-entity.y:0;
    window.nativeShipMotion.applyImpulse(entity,{x:pose.vx-ship.vx,y:pose.vy-ship.vy},window.nativeSimulation.seconds(state),{x:pose.x-ship.x,y:pose.y-ship.y});
    Object.assign(entity,{x:pose.x-offsetX,y:pose.y-offsetY,vx:pose.vx,vy:pose.vy,speed:Math.hypot(pose.vx,pose.vy)});
    if(Number.isFinite(pose.angularVelocity)){
      window.nativeShipMotion.applySpinImpulse(entity,pose.angularVelocity-(ship.angularVelocity||0),window.nativeSimulation.seconds(state),window.nativeShipMotion.wrap(pose.heading-ship.heading));
      if(ship.category==='player')entity.angle=pose.heading;else entity.heading=pose.heading;
    }
    const leg=entity.localLeg||entity.lifeLeg;
    if(leg?.version===4){const next=window.nativeShipMotion.checkpointPilot(entity,leg,leg.pilot.command,leg.pilot.index,window.nativeSimulation.seconds(state));if(entity.localLeg===leg)entity.localLeg=next;else entity.lifeLeg=next;}
    refreshShip(state,entity,ship.category,ship.system);
  }
  // Discontinuous movement publishes only the arrival surface. No collision or
  // interpolation query may sweep the intervening route as ordinary flight.
  function relocate(state,entity,category,destination,{heading,speed=0,velocity}={}){
    if(!Number.isFinite(destination?.x)||!Number.isFinite(destination?.y))return null;
    const before=window.nativeShipDefinitions.describe(state,entity,{category});
    const origin={x:before.x-entity.x,y:before.y-entity.y};
    window.nativeShipMotion.stop(entity);
    entity.x=destination.x-origin.x;entity.y=destination.y-origin.y;
    const angle=Number.isFinite(heading)?heading:before.heading;
    entity[category==='player'?'angle':'heading']=angle;
    entity.speed=Math.max(0,Number(speed)||0);entity.vx=Math.cos(angle)*entity.speed;entity.vy=Math.sin(angle)*entity.speed;
    if(Number.isFinite(velocity?.x)&&Number.isFinite(velocity?.y)){entity.vx=velocity.x;entity.vy=velocity.y;entity.speed=Math.hypot(velocity.x,velocity.y);}
    entity.motionAngularVelocity=0;delete entity.motionActuation;
    entity.previousX=destination.x;entity.previousY=destination.y;
    window.nativeShipTraffic?.forgetPose?.(state,before);
    refreshShip(state,entity,category,before.system);window.nativeSimulationFrame?.snapPose?.(state,entity);
    return window.nativeShipDefinitions.describe(state,entity,{category});
  }
  function move(state,entity,category,command,profile,dt,options={}){
    if(!(dt>0)||window.nativeSimulation.blocked())return {arrived:false,moved:0};
    const descriptor=options.actor?.entity===entity&&options.actor.category===category?options.actor:window.nativeShipDefinitions.describe(state,entity,{category});
    const pose={x:descriptor.x,y:descriptor.y,heading:descriptor.heading,speed:entity.speed||0,
      vx:entity.vx,vy:entity.vy,motionReverse:entity.motionReverse,motionDrift:entity.motionDrift,motionAngularVelocity:entity.motionAngularVelocity,motionActuation:entity.motionActuation,motionKick:entity.motionKick,motionSpin:entity.motionSpin,motionFlow:entity.motionFlow,motionTime:window.nativeSimulation.seconds(state)};
    const origin={x:descriptor.x-entity.x,y:descriptor.y-entity.y};
    profile||=descriptor.definition.movement;
    if(descriptor.definition.thrusterOnly&&profile!==descriptor.definition.movement){
      const reserve=descriptor.definition.movement;
      profile={...profile,...Object.fromEntries(['maxSpeed','acceleration','braking','turnRate','lateralAcceleration'].map(key=>[key,Math.min(profile[key]??Infinity,reserve[key])])),softSpeedLimit:true};
    }
    // Explicit cruise/combat profiles still respect fitted engine damage.
    if(descriptor.definition.engineCondition>0&&descriptor.definition.engineCondition<100&&!profile.softSpeedLimit)profile={...profile,softSpeedLimit:true};
    // A surviving player keeps manual propulsion at the actual fitted-engine
    // or permanent-thruster limits. Critical hull still suspends autopilot.
    const manualPlayer=category==='player'&&entity.hull>0&&command?.manualFlight===true;
    const recoveringSection=category==='prometheus'&&descriptor.definition.capabilities.multiVectorSection&&command?.recoverSection===true&&(entity.carrier?.id==='player'&&['separating','recalling'].includes(state.prometheus?.mode)||window.nativeNpcPrometheus?.recovering(state,entity));
    if(entity.hull<=0||entity.phase==='destroyed'||entity.phase==='disabled'&&!manualPlayer&&!recoveringSection){command={coast:true};profile={maxSpeed:Infinity,turnRate:0,damping:0,inertial:true};}
    if(!descriptor.phased)command=window.nativeShipTraffic?.steer(state,descriptor,command,profile)||command;
    if(command.forwardFlight&&!profile.propulsion){command=window.nativeShipMotion.forwardCommand(descriptor,command,profile);profile=window.nativeShipMotion.pilotProfile(profile);}
    const vortex=descriptor.phased?null:window.nativePlasmaVortices?.sample(state,descriptor),current=descriptor.phased?null:window.nativeBadlandsCurrents?.sample(state,descriptor);
    const flow=current?window.nativeBadlandsCurrents.combine(vortex,current):vortex;
    if(flow)command={...command,externalFlow:flow};
    if(!profile.propulsion)pose.motionActuation=undefined;
    const result=window.nativeShipMotion.step(pose,command,profile,dt,state,entity);
    Object.assign(entity,{x:pose.x-origin.x,y:pose.y-origin.y,speed:pose.speed,vx:pose.vx,vy:pose.vy,motionReverse:pose.motionReverse,motionDrift:pose.motionDrift,motionAngularVelocity:pose.motionAngularVelocity,
      previousX:pose.previousX,previousY:pose.previousY,motionActuation:pose.motionActuation,motionKick:pose.motionKick,motionSpin:pose.motionSpin,motionFlow:pose.motionFlow});
    if(category==='player')entity.angle=pose.heading;else entity.heading=pose.heading;
    if(!options.deferPublish)refreshShip(state,entity,category,descriptor.system);
    if(descriptor.phased)window.nativeSimulationFrame?.trackPose?.(state,entity,descriptor,window.nativeShipDefinitions.describe(state,entity,{category}));
    if(flow?.damageRate>0)applyDamage(state,descriptor,flow.damageRate*dt,{kind:'plasma',source:'environment',sourceId:flow.id,from:flow.from});
    return result;
  }
  function player(state,system){
    if(system!==state.system||state.hull<=0||state.landed||window.vexedWarp?.active||window.nativeShipDefinitions.isPhased(state))return [];
    return [window.nativeShipDefinitions.describe(state,state,{category:'player'})];
  }
  function inspectPlayer(state){
    const cargo=[...Object.entries(state.solFreightHold||{}).filter(([,tons])=>Number(tons)>0).map(([good,tons])=>({good:Number(good),tons:Number(tons)})),
      ...(state.localContracts||[]).map(job=>({good:job.good,tons:job.tons,contractId:job.id,destination:job.to}))];
    return [{...window.nativeShipDefinitions.describe(state,state,{category:'player'}),name:state.shipName||'Player',role:'player',detail:state.hull>0?'detailed':'inactive',faction:state.government||state.faction,credits:Number(state.latinum)||0,cargo}];
  }
  register('player',{collect:player,inspect:inspectPlayer,hit:(state,_,amount,impact)=>window.nativeCombatShots.onPlayerHit?.(state,amount,impact),
    visualImpact:(state,_,event)=>window.nativePlayerCombat.visualImpact(state,event)});
  register('tug',{collect:(state,system)=>system===1?(state.solEconomy?.freighters||[]).filter(ship=>ship.phase!=='destroyed').map(ship=>window.nativeShipDefinitions.describe(state,ship,{category:'tug'})):[],
    inspect:state=>window.nativeSolEconomy.lifeDescriptors?.(state)||(state.solEconomy?.freighters||[]).map(ship=>window.nativeShipDefinitions.describe(state,ship,{category:'tug'})),
    hit:(state,target,amount,impact)=>window.nativeSolEconomy.hit(state,target.entity.id,amount,impact),
    visualImpact:(state,target,event)=>window.nativeSolEconomy.visualImpact(state,target.entity.id,event)});
  register('civilian',{collect:(state,system)=>(window.nativeNpcLives?.members?.(state,system)||state.civilianTraffic?.ships||[]).filter(ship=>ship.system===system&&!['warp','arriving','destroyed'].includes(ship.phase)).map(ship=>window.nativeShipDefinitions.describe(state,ship,{category:'civilian'})),
    inspect:state=>window.nativeNpcLives?.descriptors(state)||(state.civilianTraffic?.ships||[]).map(ship=>window.nativeShipDefinitions.describe(state,ship,{category:'civilian'})),
    hit:(state,target,amount,impact)=>window.nativeCivilianTraffic.hit(state,target.entity.id,amount,impact),
    visualImpact:(state,target,event)=>window.nativeCivilianTraffic.visualImpact(state,target.entity.id,event),
    onResolved(state,result,event){
      const traffic=state.civilianTraffic;
      const conflict=[...(traffic?.disputes||[]),...(traffic?.retaliations||[])].find(record=>record.id===event.owner);
      if(conflict){if(result.kind==='hit')conflict.hits=(conflict.hits||0)+1;else conflict.misses=(conflict.misses||0)+1;}
    }});
  register('asteroid',{collect:asteroidTargets,hit:(state,target,amount,impact)=>window.nativeAsteroidCombat.weaponHit(state,target.rockId,amount,impact)});
  function inspect(state,id){if(String(id)==='player')return inspectPlayer(state)[0];if(String(id).startsWith('tug:'))return window.nativeSolEconomy?.inspect?.(state,String(id).slice(4))||null;return window.nativeNpcLives?.inspect?.(state,id)||null;}
  window.nativeShipSystems=Object.freeze({register,registered:()=>[...kinds.keys()],collect,collectShips,presentation,countShips:(state,system=state.system)=>shipRecord(state,system).ships.length,scene,collisionScene,query,neighborhood,resolve,applyHit,applyDamage,visualImpact,resolved,move,relocate,clearArrival,applyContact,inspectAll,inspect,observeCollection,saveCollection,saveValue:value=>saveArrays.get(value)||value,invalidate,invalidateShips,refreshShip,sampledShip,refreshAsteroid,refreshDestructibles});
})();
