/* Shared ship data and world-space target descriptors. No controller behavior. */
(() => {
  'use strict';
  const overrides=new Map(),definitionCache=new Map(),effectiveCache=new WeakMap(),geometryCache=new WeakMap();let revision=0;
  const profiles={
    player:{artwork:'flight',disableRatio:.25,dimensions:'flight'},
    tug:{artwork:'showcase',disableRatio:.25,dimensions:'regular-tug',shipType:10},
    civilian:{artwork:'showcase',disableRatio:.25,dimensions:'civilian',displayHeights:{23:22.5,47:72,52:90}}
  };
  const number=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
  // Fixed pre-refit benchmarks: original Intrepid (95), original Saber (20).
  // Hull class and controller ownership never select the installed engine's speed.
  const engineSpeeds=Object.freeze({standard:95,unfitted:20});
  const thrusterLevels=3;
  const thrusterType=entity=>Number(entity.shipType??entity.type??7);
  const thrusterGeneration=entity=>Math.max(0,Math.floor(number(entity.lifeGeneration)));
  function thrusterLevel(entity){
    const saved=entity?.shipThrusters;
    return saved?.version===1&&saved.hullType===thrusterType(entity)&&number(saved.generation)===thrusterGeneration(entity)?Math.max(0,Math.min(thrusterLevels,Math.floor(number(saved.level)))):0;
  }
  function resetThrusters(entity){return entity.shipThrusters={version:1,hullType:thrusterType(entity),generation:thrusterGeneration(entity),level:0};}
  function ensureThrusters(entity){
    const saved=entity.shipThrusters;
    if(saved?.version!==1||saved.hullType!==thrusterType(entity)||number(saved.generation)!==thrusterGeneration(entity))return resetThrusters(entity);
    saved.level=thrusterLevel(entity);return saved;
  }
  function thrusterProfile(entity,base){
    const level=entity?thrusterLevel(entity):0,linear=1+.2*level,handling=1+.1*level;
    return {...base,level,maxLevel:thrusterLevels,maxSpeed:base.maxSpeed*linear,acceleration:base.acceleration*linear,braking:base.braking*linear,turnRate:base.turnRate*handling,handling};
  }
  function thrusterQuote(entity){
    const definition=get(thrusterType(entity)),level=thrusterLevel(entity),before=thrusterProfile(entity,definition.thrusters);
    const draft={...entity,shipThrusters:{version:1,hullType:thrusterType(entity),generation:thrusterGeneration(entity),level:Math.min(thrusterLevels,level+1)}};
    const mass=number(definition.mass,8),tier=mass>=32?3:mass>=8?2:1;
    return {name:'Built-in thrusters',level,max:thrusterLevels,price:level<thrusterLevels?1000*tier*[1,3,6][level]:0,materials:{},allowed:level<thrusterLevels,before,after:thrusterProfile(draft,definition.thrusters)};
  }
  // Preserve the established active civilian fleet, then use the recovered
  // flight scale for the remaining classes. These are gameplay units, not metres.
  const displayHeights=Object.freeze({18:11.7,23:22.5,47:72,52:90,58:75});
  const references=new Map((window.VexedFlightReference?.shipSizes||[]).map(s=>[s.id,s]));
  const specialProfiles=new Map();
  const scaleEntry=type=>window.nativeShipScaleSettings?.gameplayShips?.[type]||window.nativeShipScaleSettings?.ships?.[type];
  function artworkProfile(type){
    type=Number(type);if(overrides.get(type)?.artworkProfile)return overrides.get(type).artworkProfile;const standard=window.starterShips?.get(type);if(standard)return standard;
    if(specialProfiles.has(type))return specialProfiles.get(type);
    const special={56:[254,512,'constitutionTug'],57:[278,512,'tug'],58:[201,512,'olympic'],59:[365,512,'cthia']}[type];
    if(!special)return null;const [width,height,name]=special,effects=window[name+'Effects'];if(!effects)return null;
    const profile={width,height,effects,breakAnchors:window[name+'BreakAnchors'],destruction:window[name+'DestructionConfig'],
      align:(image,stage)=>type===57?window.alignTugFrame(image,stage):type===58?window.alignOlympicFrame(image,stage):image};
    specialProfiles.set(type,profile);return profile;
  }
  function presentation(type){
    type=Number(type);const scaled=scaleEntry(type)?.dimensions;
    if(scaled)return {...scaled};
    const reference=references.get(type);if(!reference)return null;
    const maximum=Math.max(reference.playerWidth,reference.playerHeight),display=maximum<=100?maximum:100+40*(1-Math.exp(-(maximum-100)/90));
    const profile=artworkProfile(type),ratio=number(profile?.displayRatio)||number(profile?.width)/number(profile?.height,1)||reference.playerWidth/reference.playerHeight;
    const height=displayHeights[type]??reference.playerHeight*display/maximum;
    return {width:height*ratio,height};
  }
  const policies=Object.freeze({
    medical:{activities:['trade','travel'],supplies:{material:'deuranium',good:7,price:55,low:60,target:200,buy:true,mine:true},combat:{caution:.9,aggression:.12,retreatHull:.8,retreatShield:.35,survivalFirst:true,protectCargo:true,distanceFactor:.8}},
    cargo:{activities:['trade','travel'],combat:{caution:.78,aggression:.28,retreatHull:.65,retreatShield:.22,protectCargo:true,distanceFactor:.78}},
    civilian:{activities:['trade','mining','travel'],combat:{caution:.5,aggression:.6,retreatHull:.45,retreatShield:.12,protectCargo:false,distanceFactor:.7}}
  });
  // Class differences belong here, never in the identity of the controller.
  const classes={18:{npcPolicy:'civilian',defaultRole:'mining'},23:{npcPolicy:'civilian',defaultRole:'trading'},
    10:{npcPolicy:'cargo'},56:{npcPolicy:'cargo'},57:{npcPolicy:'cargo'},
    58:{slots:{repairDrone:6},npcPolicy:'medical',capabilities:{medical:true},repair:{bay:{x:.5,y:-1}}},
    450:{capabilities:{sporeDrive:Object.freeze({cooldown:3,cost:4,maxRange:2400,escapeDistance:1200,reacquire:6,sensorDisruption:.9})}}};
  // Artwork crops may change aspect ratio without changing the established
  // hull mass, rotational inertia, engine speed or installed thruster behavior.
  for(const [type,physical] of Object.entries({
    4:{mass:67.97807579189957,inertia:51648.06092561764},
    6:{mass:1.419998500903397,inertia:86.61480016432274},
    10:{mass:12.499130672448924,inertia:6477.0742761377405},
    13:{mass:30.932790138791198,inertia:16561.91661964802},
    35:{mass:74.62169803207007,inertia:68502.50997460836},
    36:{mass:9.784704428231391,inertia:3571.7493749226833},
    38:{mass:38.893792942945836,inertia:32451.59199522473},
    49:{mass:82.92480320531374,inertia:80071.4342765204},
    58:{mass:7.060672361525183,inertia:2099.1642984861305},
    60:{mass:62.63133070853635,inertia:63937.62908428597},
    433:{mass:70.77753821476108,inertia:66752.59769463535},
    438:{mass:19.310724653139804,inertia:7949.646332715121},
    440:{mass:115.33786494468859,inertia:126750.7654181062}
  }))classes[type]={...classes[type],physical};
  // Directions are in the aligned artwork frame. The repair owner projects
  // them onto this hull's shared physical ellipse, including custom hull sizes.
  const repairAttachments=Object.freeze({bay:Object.freeze({x:0,y:1}),standOff:2,
    work:Object.freeze([{x:-1,y:0},{x:1,y:0},{x:-.7,y:-.7},{x:.7,y:-.7},{x:-.7,y:.7},{x:.7,y:.7}].map(Object.freeze))});
  function validate(definition){
    const errors=[],d=definition.dimensions;
    if(!definition.name)errors.push('Missing ship name');
    for(const key of ['hull','shields','cargo'])if(definition[key]!==undefined&&(!Number.isFinite(definition[key])||definition[key]<0))errors.push('Invalid '+key);
    if(definition.mass!==undefined&&(!(definition.mass>0)||!Number.isFinite(definition.mass)))errors.push('Invalid physical mass');
    for(const field of ['maxSpeed','acceleration','braking','turnRate'])if(!(definition.thrusters?.[field]>0)||!Number.isFinite(definition.thrusters[field]))errors.push('Invalid thruster '+field);
    if(!definition.renderer&&(!definition.artworkProfile||!(definition.artworkProfile.width>0&&definition.artworkProfile.height>0)))errors.push('Missing artwork profile');
    if(!d||!(d.width>0&&d.height>0)||!Number.isFinite(d.width+d.height))errors.push('Invalid display dimensions');
    for(const [kind,n] of Object.entries(definition.slots))if(!Number.isInteger(n)||n<0||n>64)errors.push('Invalid '+kind+' capacity');
    if(definition.slots.engineering!==1||definition.slots.shield!==1)errors.push('Engineering and shield capacities must each be one');
    if(Array.isArray(definition.artwork.frames)&&definition.artwork.frames.length!==4)errors.push('Four aligned damage frames are required');
    const supply=definition.npcPolicy?.supplies;if(supply&&(!(supply.low>=0&&supply.target>=supply.low)||!Number.isFinite(supply.low+supply.target)||!(supply.price>0)||!Number.isInteger(supply.good)||supply.good<0||supply.good>8))errors.push('Invalid medical supply settings');
    const combat=definition.npcPolicy?.combat;
    for(const key of ['caution','aggression','retreatHull','retreatShield'])if(combat?.[key]!==undefined&&(!Number.isFinite(combat[key])||combat[key]<0||combat[key]>1))errors.push('Invalid combat '+key);
    if(combat?.distanceFactor!==undefined&&(!Number.isFinite(combat.distanceFactor)||combat.distanceFactor<=0||combat.distanceFactor>1))errors.push('Invalid combat distanceFactor');
    for(const key of ['protectCargo','survivalFirst'])if(combat?.[key]!==undefined&&typeof combat[key]!=='boolean')errors.push('Invalid combat '+key);
    const repair=definition.repair;
    if(repair){
      const direction=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.hypot(p.x,p.y)>0;
      if(!direction(repair.bay)||!Array.isArray(repair.work)||!repair.work.length||repair.work.some(p=>!direction(p)))errors.push('Invalid repair attachment directions');
      if(!Number.isFinite(repair.standOff)||repair.standOff<0||repair.standOff>20)errors.push('Invalid repair work clearance');
    }
    if(!policies[definition.npcPolicy?.name])errors.push('Unknown NPC policy');
    for(const activity of definition.npcPolicy?.activities||[])if(!['trade','mining','travel'].includes(activity))errors.push('Unknown activity '+activity);
    for(const [kind,items] of Object.entries(definition.startingEquipment)){
      if(!Array.isArray(items)||items.length>definition.slots[kind]){errors.push('Starting equipment exceeds '+kind+' capacity');continue;}
      for(const id of items.filter(Boolean))if(window.nativeShipEquipment&&!window.nativeShipEquipment.compatible(kind,id))errors.push('Incompatible starting '+kind+' item '+id);
    }
    for(const [kind,items] of Object.entries(definition.npcStartingEquipment||{})){if(!Array.isArray(items)||items.length+(definition.startingEquipment[kind]?.filter(Boolean).length||0)>definition.slots[kind])errors.push('NPC starting equipment exceeds '+kind+' capacity');else for(const id of items)if(window.nativeShipEquipment&&!window.nativeShipEquipment.compatible(kind,id))errors.push('Incompatible NPC starting equipment');}
    for(const [bank,value]of Object.entries(definition.emitters||{})){
      const points=Array.isArray(value)?value:[value];
      if(!points.length||points.length>16||points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>.5||Math.abs(p.y)>.5))errors.push('Invalid weapon emitter '+bank);
    }
    return errors;
  }
  function register(type,data){
    type=Number(type);const previous=overrides.get(type);overrides.set(type,data||{});definitionCache.clear();revision++;
    const definition=get(type),errors=validate(definition).filter(e=>references.size||!['Missing ship name','Missing artwork profile','Invalid display dimensions'].includes(e));
    if(errors.length){if(previous)overrides.set(type,previous);else overrides.delete(type);definitionCache.clear();throw new TypeError(errors.join('; '));}
    return definition;
  }
  function get(type,category='player'){
    type=Number(type);const cacheKey=type+':'+category;if(definitionCache.has(cacheKey))return {...definitionCache.get(cacheKey)};
    const scale=scaleEntry(type);
    const stats=window.VexedMirrorWorld.ships.find(ship=>ship.id===type)||{id:type,hull:100,shields:100};
    const custom={...classes[type],...overrides.get(type)},role={...(profiles[category]||profiles.player)};
    const slots={weapon:3,repairDrone:(custom.cargo??stats.cargo)<100?1:2,ability:2,engineering:1,shield:1,...classes[type]?.slots,...custom.slots};
    const initial=custom.equipment||stats.defaultWeapons||[];
    const itemKind=id=>window.VexedMirrorWeapons?.find(w=>w.id===Number(id))?.category||'weapon';
    const policyName=typeof custom.npcPolicy==='string'?custom.npcPolicy:custom.npcPolicy?.name||'civilian';
    const npcPolicy={name:policyName,...policies[policyName],...(typeof custom.npcPolicy==='object'?custom.npcPolicy:{})};
    if(policies[policyName]?.supplies)npcPolicy.supplies={...policies[policyName].supplies,...custom.npcPolicy?.supplies};
    npcPolicy.combat={...policies[policyName]?.combat,...custom.npcPolicy?.combat};
    const result={...stats,...custom,speedOrOtherStationValue:engineSpeeds.standard,id:type,category,profile:role,slots,npcPolicy,
      defaultRole:custom.defaultRole||(policyName==='medical'?'medical':'freight'),artworkProfile:custom.artworkProfile||artworkProfile(type),dimensions:scale?.dimensions||custom.dimensions||presentation(type),
      startingEquipment:{weapon:initial.map(id=>itemKind(id)!=='weapon'?null:id||null),repairDrone:Array.from({length:Number.isInteger(slots.repairDrone)&&slots.repairDrone>=0&&slots.repairDrone<=64?slots.repairDrone:0},()=> 'basic-dot'),ability:initial.filter(id=>itemKind(id)==='ability'),engineering:['standard-engine'],shield:(custom.shields??stats.shields)>0?['standard-shield']:[],...custom.startingEquipment},
      npcStartingEquipment:custom.npcStartingEquipment||{ability:custom.capabilities?.canMine!==false&&(npcPolicy.activities?.includes('mining')||npcPolicy.supplies?.mine)?['mining-laser']:[]},
      artwork:{source:role.artwork,frames:4,...custom.artwork},
      damageStages:custom.damageStages||[.75,.5,.25],
      geometry:{hull:{width:.34,height:.44,minX:8,minY:12},...custom.geometry},
      emitters:custom.emitters||window.nativeShipWeaponMounts?.get(type)?.emitters||artworkProfile(type)?.artworkEmitters||{beam:{x:0,y:-.36},beamAft:{x:0,y:.36},projectile:{x:0,y:-.36}},
      repair:{...repairAttachments,...custom.repair},
      repairBayGeometry:custom.repairBayGeometry||{hatch:{x:0,y:.3},outward:{x:0,y:1},clearance:30},
      // Physical fragment topology is definition data, available before a
      // camera requests pixels. Custom artwork must supply matching topology.
      debrisGeometry:custom.debrisGeometry||(!custom.artworkProfile&&!custom.artwork&&!custom.renderer?window.VexedMirrorDebrisGeometry?.ships?.[type]:null),
      equipment:custom.equipment||stats.defaultWeapons||[],
      statUpgrades:custom.statUpgrades||(type===10?[{levelField:'tugEngineLevel',stat:'speedOrOtherStationValue',base:95,perLevel:15,maxLevel:2}]:[]),
      capabilities:{armed:true,canMine:true,canDock:true,canTrade:true,medical:policyName==='medical',disableRatio:.25,defensiveWeapon:type===47?1:10,...custom.capabilities}};
    result.equipment=result.startingEquipment.weapon;
    const d=result.dimensions;
    if(d?.width>0&&d?.height>0){result.mass=custom.physical?.mass??custom.mass??scale?.physical.mass??Math.max(.5,8*(d.width*d.height/2400)**1.5);const hull=surfaceRadii(d,false,result);result.inertia=custom.physical?.inertia??custom.inertia??scale?.physical.inertia??Math.max(.01,result.mass*(hull.rx**2+hull.ry**2)/4);}
    result.physical={mass:result.mass,inertia:result.inertia,...custom.physical};
    if(custom.physical?.mass!==undefined)result.mass=custom.physical.mass;
    if(custom.physical?.inertia!==undefined)result.inertia=custom.physical.inertia;
    const mass=Math.max(.5,number(result.mass,8)),speed=Math.max(18,Math.min(65,48*Math.pow(8/mass,.16)));
    result.thrusters={maxSpeed:speed,acceleration:speed*.4,braking:speed*.6,turnRate:Math.max(.5,number(result.turn,2)/4),...custom.thrusters,level:0,maxLevel:thrusterLevels,handling:1};
    // Apply fleet-wide propulsion tuning after each hull's baseline and overrides.
    for(const field of ['maxSpeed','acceleration','braking'])result.thrusters[field]*=1.5;
    result.movement=custom.movement||window.nativeShipMotion?.profiles.manual(result);
    definitionCache.set(cacheKey,result);return {...result};
  }
  const statBanks=['engineering','shield'],statMinerals=['shield','hull','engine','weapons','drive'];
  function hardwareMatches(cached,entity,base){
    if(cached.equipment!==!!entity.shipEquipment)return false;
    const eq=entity.shipEquipment,slots=eq?.slots,instances=eq?.instances,values=cached.hardware;let at=0;
    for(const kind of statBanks){const bank=slots?.[kind]||[];if(values[at++]!==bank.length)return false;
      for(const id of bank)if(values[at++]!==id||values[at++]!==instances?.[id]?.modelId||values[at++]!==instances?.[id]?.condition)return false;}
    for(const upgrade of base.statUpgrades)if(values[at++]!==number(eq?instances?.[slots?.engineering?.[0]]?.upgrades?.[upgrade.levelField]:entity[upgrade.levelField]))return false;
    const levels=entity.mineralUpgrades?.[entity.shipType];for(const kind of statMinerals)if(values[at++]!==number(levels?.[kind]))return false;
    return values[at]===thrusterLevel(entity)&&cached.refit===(entity.shipRefit==null?null:JSON.stringify(entity.shipRefit))&&cached.shieldResponse===(entity.shieldResponse==null?null:JSON.stringify(entity.shieldResponse));
  }
  function rememberHardware(entity,base){
    const eq=entity.shipEquipment,slots=eq?.slots,instances=eq?.instances,values=[];
    for(const kind of statBanks){const bank=slots?.[kind]||[];values.push(bank.length);for(const id of bank)values.push(id,instances?.[id]?.modelId,instances?.[id]?.condition);}
    for(const upgrade of base.statUpgrades)values.push(number(eq?instances?.[slots?.engineering?.[0]]?.upgrades?.[upgrade.levelField]:entity[upgrade.levelField]));
    const levels=entity.mineralUpgrades?.[entity.shipType];for(const kind of statMinerals)values.push(number(levels?.[kind]));values.push(thrusterLevel(entity));return values;
  }
  function effective(state,entity,category){
    const type=Number(window.nativePrometheus?.typeFor(entity)??entity.shipType??(category==='tug'?10:entity.type??entity.id)),cacheKey=type+':'+category;
    if(!definitionCache.has(cacheKey))get(type,category);
    const base=definitionCache.get(cacheKey),eq=entity.shipEquipment,slots=eq?.slots,instances=eq?.instances;
    // Compare unchanged hardware directly instead of allocating a signature on
    // every pose/query. Nested refit/response edits retain their JSON validation.
    const cached=effectiveCache.get(entity);
    if(cached?.revision===revision&&cached.type===type&&cached.category===category&&hardwareMatches(cached,entity,base))return cached.value;
    const definition={...base};
    const installed=eq?.instances[eq.slots.engineering[0]],engine=window.nativeShipEquipment?.model(installed?.modelId);
    definition.engineOnline=!eq||!!installed;
    definition.engineModelId=definition.engineOnline?(installed?.modelId||'standard-engine'):null;
    definition.speedOrOtherStationValue=definition.engineOnline?engineSpeeds.standard*number(engine?.speedMultiplier,1):engineSpeeds.unfitted;
    for(const upgrade of definition.statUpgrades){const installed=entity.shipEquipment?.instances[entity.shipEquipment.slots.engineering[0]],level=number(entity.shipEquipment?installed?.upgrades?.[upgrade.levelField]:entity[upgrade.levelField]);
      if(level>0&&definition.engineOnline)definition[upgrade.stat]=(upgrade.stat==='speedOrOtherStationValue'?definition[upgrade.stat]:upgrade.base)+upgrade.perLevel*Math.min(upgrade.maxLevel??Infinity,level);}
    let effective=window.nativeRegionalMinerals?window.nativeRegionalMinerals.stats(entity,definition):definition;
    if(window.nativeShipyardRefits)effective=window.nativeShipyardRefits.stats(entity,effective);
    if(entity.shipEquipment){
      const fitted=kind=>entity.shipEquipment.slots[kind]?.some(id=>entity.shipEquipment.instances[id]);
      if(!fitted('shield'))effective.shields=0;
      else{const shield=window.nativeShipEquipment?.model(instances?.[slots.shield[0]]?.modelId);effective.shields=Math.round(effective.shields*number(shield?.shieldMultiplier,1));}
    }
    // Built-in basic propulsion remains available without removable warp hardware.
    // Hull/engine tuning cannot turn an empty bay into an upgraded engine.
    if(!effective.engineOnline)effective.speedOrOtherStationValue=engineSpeeds.unfitted;
    effective.ratedShields=effective.shields;
    const shieldItem=instances?.[slots?.shield?.[0]];
    effective.shieldCondition=shieldItem?(window.nativeShipEquipment.condition(shieldItem)??100):100;
    effective.shields=Math.max(0,effective.shields*effective.shieldCondition/100);
    effective.engineCondition=installed?(window.nativeShipEquipment.condition(installed)??100):100;
    effective.speedOrOtherStationValue*=effective.engineCondition/100;
    effective.engineOnline=effective.engineOnline&&effective.engineCondition>0;
    effective.thrusters=thrusterProfile(entity,base.thrusters);
    effective.thrusterOnly=!effective.engineOnline;
    if(!overrides.get(type)?.movement||effective.thrusterOnly)effective.movement=window.nativeShipMotion?.profiles.manual(effective);
    effectiveCache.set(entity,{revision,type,category,equipment:!!eq,hardware:rememberHardware(entity,base),refit:entity.shipRefit==null?null:JSON.stringify(entity.shipRefit),shieldResponse:entity.shieldResponse==null?null:JSON.stringify(entity.shieldResponse),value:effective});window.nativeSimulationFrame?.count(state,'effectiveStatsBuilds');return effective;
  }
  function forEntity(state,entity=state,{category=entity===state?'player':'civilian'}={}){
    // Preserve the public read-model copy: callers may annotate it without
    // changing a future description or another ship of the same class.
    const value=effective(state,entity,category);return {...(window.nativePrometheus?.definitionFor?.(state,entity,value)||value)};
  }
  function dimensions(entity,category='player'){
    if(entity.dimensions)return {...entity.dimensions};
    const type=Number(window.nativePrometheus?.typeFor(entity)??entity.shipType??(category==='tug'?10:entity.type??entity.id)),definition=get(type,category);
    if(typeof definition.dimensions==='function')return definition.dimensions(entity,category);
    if(definition.dimensions?.width&&definition.dimensions?.height)return {...definition.dimensions};
    const shared=presentation(type);if(shared)return shared;
    const role=definition.profile,assets=window.vexedFlightAssets;
    const flight=id=>{const size=assets?.size(id);return size&&assets?.flightDimensions?assets.flightDimensions(size,1):{width:60,height:60};};
    if(role.dimensions==='regular-tug'){const base=flight(type);return {width:base.height*164/512,height:base.height};}
    if(role.dimensions==='civilian'){
      const profile=window.starterShips?.get(type),ratio=number(profile?.displayRatio)||number(profile?.width)/number(profile?.height,1)||1;
      const height=type===18?flight(7).height:role.displayHeights?.[type]||75;
      return {width:height*ratio,height};
    }
    return flight(type);
  }
  function surfaceRadii(d,shielded,definition){
    const shape=definition?.geometry?.[shielded?'shield':'hull'];
    if(shape){
      if(typeof shape==='function')return shape(d);
      if(Number.isFinite(shape.rx)&&Number.isFinite(shape.ry))return {...shape};
      if(shape.width||shape.height)return {rx:Math.max(Math.min(shape.minX||0,d.width*.45),d.width*(shape.width||.34)),
        ry:Math.max(Math.min(shape.minY||0,d.height*.48),d.height*(shape.height||.44))};
    }
    return shielded&&window.showcaseShieldRadii?window.showcaseShieldRadii(d.width,d.height):{rx:Math.max(8,d.width*.34),ry:Math.max(12,d.height*.44)};
  }
  const descriptorCache=new WeakMap();
  function movementProfile(state,entity,definition){const configured=definition.movement;return typeof configured==='function'?configured(state,entity,definition):configured||window.nativeShipMotion?.profiles.manual(definition);}
  const adapted=(state,entity,category)=>{const value=effective(state,entity,category);return window.nativePrometheus?.definitionFor?.(state,entity,value)||value;};
  const movementFor=(state,entity=state,{category=entity===state?'player':'civilian'}={})=>movementProfile(state,entity,adapted(state,entity,category));
  const isPhased=(state,entity=state)=>!!entity?.sporeDrive?.phase&&!!get(entity.shipType).capabilities.sporeDrive;
  function snapshot(state,entity=state,{category=entity===state?'player':'civilian'}={}){
    const shipType=Number(window.nativePrometheus?.typeFor(entity)??entity.shipType??(category==='tug'?10:entity.type??entity.id)),definition=adapted(state,entity,category);
    const pose=category==='player'&&state.system===1?window.vexedSolFlight.shipPosition(state):entity;
    const heading=number(category==='player'?entity.angle:entity.heading),speed=number(entity.speed);
    let geometry=geometryCache.get(entity),explicit=entity.dimensions;
    if(!geometry||geometry.definition!==definition||geometry.category!==category||geometry.width!==explicit?.width||geometry.height!==explicit?.height||typeof definition.dimensions==='function'){
      const d=dimensions(entity,category);geometry={definition,category,width:explicit?.width,height:explicit?.height,dimensions:d,hull:surfaceRadii(d,false,definition),shield:surfaceRadii(d,true,definition)};geometryCache.set(entity,geometry);
    }
    const d=geometry.dimensions;
    const movement=movementProfile(state,entity,definition);
    window.nativeSimulationFrame?.count(state,'shipDescriptors');
    const id=category==='player'?'player':category==='tug'?`tug:${entity.id}`:entity.id,system=category==='tug'?1:entity.system??state.system,
      x=number(pose.x),y=number(pose.y),vx=number(entity.vx,Math.cos(heading)*speed),vy=number(entity.vy,Math.sin(heading)*speed),
      previousX=number(entity.previousX,x),previousY=number(entity.previousY,y),angularVelocity=window.nativeShipMotion?.spinSample?.(entity.motionSpin,number(state.shipSimulation?.seconds))?.velocity||0,
      hull=number(entity.hull),shields=number(entity.shields),cloaked=!!window.nativeShipCloak?.active(entity),collisionPhased=!!window.nativeShipCloak?.collisionPhased(entity),phased=!!entity.sporeDrive?.phase&&!!definition.capabilities.sporeDrive,radii=entity.shields>0?geometry.shield:geometry.hull,cached=descriptorCache.get(entity),old=cached?.target;
    if(old&&cached.base===definition&&cached.movement===movement&&old.state===state&&old.id===id&&old.category===category&&old.system===system&&old.shipType===shipType&&old.dimensions===d&&old.radii===radii&&old.x===x&&old.y===y&&old.heading===heading&&old.speed===speed&&old.vx===vx&&old.vy===vy&&old.previousX===previousX&&old.previousY===previousY&&old.angularVelocity===angularVelocity&&old.hull===hull&&old.shields===shields&&old.phased===phased&&old.cloaked===cloaked&&old.collisionPhased===collisionPhased){window.nativeSimulationFrame?.count(state,'shipDescriptorCacheHits');return old;}
    const target={entity,state,id,
      category,shipType,system:category==='tug'?1:entity.system??state.system,definition:movement===definition.movement?definition:{...definition,movement},
      x,y,heading,speed,vx,vy,previousX,previousY,angularVelocity,phased,cloaked,collisionPhased,targetable:!phased,
      hull,shields,dimensions:d,radius:Math.max(8,Math.max(d.width,d.height)*.35),
      hullRadii:geometry.hull,radii:entity.shields>0?geometry.shield:geometry.hull};
    descriptorCache.set(entity,{base:definition,movement,target});window.nativeSimulationFrame?.count(state,'shipDescriptorSnapshots');return target;
  }
  // Public descriptions remain independent, annotatable read models. Shared
  // owners use snapshot() only when retaining an immutable descriptor.
  const describe=(state,entity=state,options={})=>({...snapshot(state,entity,options)});
  function stage(descriptor){
    const {entity,definition}=descriptor,fraction=number(entity.hull)/Math.max(1,definition.hull);
    return definition.damageStages.filter(threshold=>fraction<threshold).length;
  }
  const registered=()=>[...new Set([...window.VexedMirrorWorld.ships.map(ship=>Number(ship.id)),...overrides.keys()])].map(type=>get(type));
  window.nativeShipThrusters=Object.freeze({ensure:ensureThrusters,reset:resetThrusters,level:thrusterLevel,quote:thrusterQuote,maxLevel:thrusterLevels});
  window.nativeShipDefinitions=Object.freeze({register,get,forEntity,movementFor,isPhased,dimensions,describe,snapshot,surfaceRadii,stage,profiles,registered,artworkProfile,presentation,policies,validate,engineSpeeds,revision:()=>revision});
})();
