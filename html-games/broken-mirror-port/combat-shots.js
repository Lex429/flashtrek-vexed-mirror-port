/* One saved firing lifecycle for every controller and physical target. */
(() => {
  'use strict';
  const styles=new Map();
  function fork(options={}){
  const states=new Set(),runtime=new WeakMap(),awareness=new WeakMap(),shotIndexes=new WeakMap(),renderContacts=new WeakMap();
  const rules=window.nativeWeaponRules;
  let units=window.showcaseWeaponAppearance.units,sceneProvider=options.scene||null;
  const blocked=()=>options.blocked?options.blocked():window.nativeSimulation?.blocked?.()||document.hidden||window.nativePause?.active||window.nativeShipInventory?.active;
  const now=state=>options.seconds?options.seconds(state):window.nativeSimulation?.seconds(state)??combatState(state).clock;
  const duration=kind=>kind==='beam'?180:kind==='torpedo'?560:360;
  const hitDelay=shot=>shot.kind==='beam'?70:shot.duration;
  function setVisualCatalog(data,catalog){
    if(!Object.values(data.weapons||{}).some(entries=>entries.length))return false;
    styles.clear();units=Number(catalog.units)||window.showcaseWeaponAppearance.units;
    for(const [kind,entries] of Object.entries(data.weapons||{}))for(const style of entries)styles.set(Number(style.id),{...style,kind});
    return true;
  }
  const ready=Promise.all(['combat-data.json?v=weapon-independent-1','catalog.json?v=tug-ii-a-anim-3'].map(file=>fetch('../flashtrek-broken-mirror/showcase-assets/'+file).then(response=>{if(response.ok===false)throw Error('Showcase weapon data unavailable');return response.json();})))
    .then(([data,catalog])=>setVisualCatalog(data,catalog)).catch(error=>{console.warn('Showcase weapon styles unavailable',error);return false;});
  function weaponVisual(weapon){
    const style=styles.get(Number(weapon.visualId??weapon.id));
    const kind=style?.kind||(/torpedo|launcher/i.test(weapon.name)?'torpedo':/disruptor|cannon|turrent|turret|pulse/i.test(weapon.name)?'disruptor':'beam');
    return {kind,style:style||null,units};
  }
  function combatState(state){
    if(!state.weaponCombat||![1,2].includes(state.weaponCombat.version))state.weaponCombat={version:2,clock:0,nextSlot:0,weaponReadyAt:{},events:[],nextEventId:1};
    const combat=state.weaponCombat;
    combat.version=2;combat.events||=[];combat.nextEventId||=1;combat.clock=Number(combat.clock)||0;
    states.add(state);return combat;
  }
  function cache(state){if(!runtime.has(state))runtime.set(state,new Map());return runtime.get(state);}
  function snapshot(target){
    const result={};
    for(const key of ['id','category','shipType','system','x','y','heading','speed','vx','vy','previousX','previousY','hull','shields','targetable','rockId','slotId','size','radius'])if(target?.[key]!=null&&typeof target[key]!=='function')result[key]=target[key];
    for(const key of ['dimensions','radii'])if(target?.[key])result[key]={...target[key]};
    if(rules.playerOwned?.(target?.state,target))result.playerOwned=true;
    const carrier=target?.entity?.carrier||target?.carrier;if(carrier)result.carrier={...carrier};
    return result;
  }
  function player(state){
    if(window.nativeShipDefinitions)return window.nativeShipDefinitions.describe(state,state,{category:'player'});
    const position=state.system===1?window.vexedSolFlight.shipPosition(state):state;
    return {id:'player',category:'player',system:state.system,x:position.x,y:position.y,heading:state.angle,speed:state.speed||0,hull:state.hull,shields:state.shields};
  }
  function scene(state,system=state.system){
    return sceneProvider?.(state,{system})||window.nativeShipSystems?.scene(state,{system})||window.nativeCivilianTraffic?.combatScene(state,{system})||{bystanders:[],rocks:[]};
  }
  function collisionScene(state,system=state.system){
    return sceneProvider?.(state,{system})||window.nativeShipSystems?.collisionScene?.(state,{system})||scene(state,system);
  }
  function resolve(state,id,system){
    if(options.resolve)return options.resolve(state,id,system);
    if(window.nativeShipSystems)return window.nativeShipSystems.resolve(state,id,system);
    if(id==='player')return state.system===system&&state.hull!==0?player(state):null;
    const scenery=scene(state,system);
    return [...(scenery.bystanders||[]),...(scenery.destructibles||[]),...(scenery.rocks||[]).map(rock=>({...rock,id:rock.id??'rock:'+rock.slotId,rockId:rock.slotId,category:'asteroid'}))].find(target=>String(target.id)===String(id))||null;
  }
  function describe(state,ship){
    if(ship?.entity)return ship;
    if(ship===state||ship?.id==='player')return player(state);
    if(window.nativeShipDefinitions&&ship?.shipType)return window.nativeShipDefinitions.describe(state,ship,{category:ship.category||'civilian'});
    return {...ship,heading:ship?.heading??ship?.angle??0};
  }
  function dimensions(target,adapter){
    return target?.dimensions||adapter?.(target)||{width:Math.max(16,(target?.radius||15)*2),height:Math.max(24,(target?.radius||15)*2)};
  }
  function radii(target,d,shielded){
    return window.nativeShipDefinitions?.surfaceRadii(d,shielded,target.definition)||(shielded?window.showcaseShieldRadii(d.width,d.height):{rx:Math.max(8,d.width*.34),ry:Math.max(12,d.height*.44)});
  }
  function fitTarget(target,entry){
    const d=dimensions(target,entry?.dimensions),shielded=target.rockId!=null?false:target.shields!=null?Number(target.shields)>0:!!entry?.shielded?.(target);
    return {...target,dimensions:d,radii:target.rockId!=null?undefined:radii(target,d,shielded),surfaceShielded:shielded};
  }
  function choicesFor(fitted,selection){
    return selection?(Array.isArray(selection)?selection:[selection]).map(choice=>{
      const slot=choice.slot??fitted.find(item=>choice.instance?item.instance?.id===choice.instance.id:item.weapon.id===(choice.weapon?.id??choice.modelId??choice.id))?.slot;
      return fitted.find(item=>item.slot===slot);
    }).filter(Boolean):fitted;
  }
  function effectiveSpec(state,holder,weapon,kind){
    const damageMultiplier=window.nativeShipDefinitions?.forEntity(state,holder,{category:holder===state?'player':'civilian'}).weaponDamageMultiplier||1;
    return rules.weaponSpec(weapon,kind,{damageMultiplier});
  }
  function friendlyLine(state,source,target,spec,kind){
    if(!target||!window.nativeFactionDefence?.friendly)return null;
    const height=source.dimensions?.height||0,attachment=emitterLocal(source,kind,height,target,spec,(state.weaponCombat?.nextEventId||1)-1),from=rules.emitter(source,{kind,spec,emitter:attachment});
    const aim=kind==='beam'?target:rules.intercept({...source,x:from.x,y:from.y},target,spec.speed),to={x:aim.x,y:aim.y},travel=kind==='beam'?.07:Math.min(2,Math.hypot(to.x-from.x,to.y-from.y)/Math.max(1,spec.speed)),padding=kind==='beam'?0:spec.radius||0;
    const horizon=Math.ceil((travel+.1)*8)/8,box={system:source.system,minX:Math.min(from.x,to.x)-padding-8,minY:Math.min(from.y,to.y)-padding-8,maxX:Math.max(from.x,to.x)+padding+8,maxY:Math.max(from.y,to.y)+padding+8,predictSeconds:horizon};
    const native=!sceneProvider&&window.nativeShipSystems?.neighborhood,nearby=native?window.nativeShipSystems.neighborhood(state,box):collisionScene(state,source.system);
    const local=native?nearby:nearby.querySwept?.(from,to,padding,{instant:kind==='beam',horizon})||nearby,impact={sourceId:source.id,sourceGovernmentId:source.entity?.ownerGovernmentId,sourcePlayerOwned:rules.playerOwned?.(state,source)};
    const friends=(local.bystanders||[]).filter(h=>String(h.id)!==String(target.id)&&!rules.sameOwner(source,h)&&window.nativeFactionDefence.friendly(state,h.entity||h,impact)).map(h=>({...h,previousX:h.x,previousY:h.y,x:h.x+(h.vx||0)*travel,y:h.y+(h.vy||0)*travel}));
    return rules.firstContact(from,to,source,null,{bystanders:friends},undefined,undefined,padding)?.target||null;
  }
  function firingStatus(state,source,target,{holder,defaults,selection,forward=false}={}){
    source=describe(state,source||player(state));holder||=source.id==='player'?state:source.entity||source;
    const result={ok:false,reason:'unavailable',message:'Target unavailable.',weapons:[],maxRange:0,range:0,remaining:0,distance:target?Math.hypot(target.x-source.x,target.y-source.y):0};
    const finish=(reason,message)=>({...result,reason,message,error:message,ok:reason==='ready'});
    const unguided=forward&&!target,validTarget=unguided||target&&target.targetable!==false&&(target.system??source.system)===source.system;
    if(source.phased)return finish('phased','Release B to reappear before firing.');
    if(source.hull===0||source.entity?.hull<=0)return finish('destroyed','This ship is destroyed.');
    if(source.entity?.phase==='disabled')return finish('disabled','Weapons disabled during hull repair.');
    if(source.definition?.capabilities?.armed===false)return finish('unarmed','This ship cannot fire weapons.');
    if(target&&!rules.canHit(source,target))return finish('own-ship','Weapons cannot target your own ship sections.');
    if(target&&rules.sameFleet?.(state,source,target))return finish('friendly-target','This ship belongs to your fleet.');
    if(target&&!canTrack(state,source,target))return finish('tracking','Contact lost. Searching the last known position.');
    if(target&&window.nativeSporeDrive?.canTrack(state,source,target)===false)return finish('tracking','Reacquiring spore-jump contact.');
    if(target&&window.nativeShipCloak?.canTrack(state,source,target)===false)return finish('cloaked','Target is cloaked. Use a tachyon field to reveal it.');
    const loadouts=window.nativeWeaponLoadout;if(!loadouts)return finish('no-weapons','Shared weapon equipment is unavailable.');
    defaults||=source.definition?.equipment;
    const fitted=choicesFor(loadouts.equipped(state,holder,defaults),selection),clock=now(state);
    result.weapons=fitted.filter(item=>item.weapon.damage>0).map(item=>{
      const visual=weaponVisual(item.weapon),spec=effectiveSpec(state,holder,item.weapon,visual.kind),eligible=unguided?
        {ok:visual.kind!=='beam',reason:visual.kind==='beam'?'lock':'ready',inRange:true,inArc:true}:
        validTarget?rules.firingStatus(source,target,spec,visual.kind):{ok:false,reason:'unavailable',inRange:false,inArc:false};
      const friend=eligible.ok&&!unguided?friendlyLine(state,source,target,spec,visual.kind):null;
      if(friend){eligible.ok=false;eligible.reason='friendly-line';}
      const remaining=Math.max(0,(Number(item.instance.readyAt)||0)-clock),ready=loadouts.ready(item.instance,clock);
      return {...item,kind:visual.kind,spec,inRange:eligible.inRange,inArc:eligible.inArc,canReach:eligible.ok,ready,remaining,
        reason:!visual.style?'visuals':!eligible.ok?eligible.reason:!ready?'recharge':'ready'};
    });
    result.maxRange=result.range=Math.max(0,...result.weapons.map(item=>item.spec.range));
    if(!validTarget)return finish('unavailable','Target unavailable.');
    if(!result.weapons.length)return finish('no-weapons','This ship has no damaging weapon equipped.');
    if(result.weapons.some(item=>item.reason==='ready'))return finish('ready','Ready to fire.');
    const reachable=result.weapons.filter(item=>item.canReach&&item.reason!=='visuals');
    if(reachable.length){result.remaining=Math.min(...reachable.map(item=>item.remaining));return finish('recharge',`${unguided?'Projectile weapons':'Weapons in range'} are recharging (${result.remaining.toFixed(1)} s).`);}
    if(result.weapons.every(item=>item.reason==='visuals'))return finish('visuals','Weapon visuals are unavailable or still loading.');
    if(unguided)return finish('lock','Phasers require a target lock. Torpedoes and disruptors can fire straight ahead.');
    if(result.weapons.some(item=>item.reason==='friendly-line'))return finish('friendly-line','Holding fire: a friendly ship is crossing the firing line.');
    if(result.weapons.every(item=>!item.inRange))return finish('range',`Out of range. Fitted weapons reach up to ${result.maxRange} units.`);
    if(result.weapons.some(item=>item.reason==='blocked'))return finish('blocked','Projectile firing line is blocked.');
    return finish('arc','Target is outside the firing arc of weapons in range.');
  }
  function threats(state,ship,{horizon=.9,reaction=.15,limit=8}={}){
    const target=describe(state,ship),events=state.weaponCombat?.events||[],clock=now(state);
    horizon=Math.max(.05,Math.min(1.2,Number(horizon)||.9));limit=Math.max(1,Math.min(8,Number(limit)||8));
    const scanned=Math.min(256,events.length),start=events.length>256?(Math.floor(clock*10)*256)%events.length:0,candidates=[];
    const vx=Number(target.vx)||0,vy=Number(target.vy)||0,radius=Math.max(target.radii?.rx||0,target.radii?.ry||0,target.radius||15);
    for(let offset=0;offset<scanned;offset++){
      const event=events[(start+offset)%events.length];
      if(!event.projectile||!event.alive||event.resolved||event.cancelled||event.system!==target.system||String(event.sourceId)===String(target.id)||clock-event.launchedAt<reaction)continue;
      const dx=event.x-target.x,dy=event.y-target.y,rvx=event.vx-vx,rvy=event.vy-vy,speed2=rvx*rvx+rvy*rvy;
      if(!(speed2>0))continue;
      const approach=-(dx*rvx+dy*rvy)/speed2,closest=Math.min(horizon,approach);
      if(approach<0||(dx+rvx*closest)**2+(dy+rvy*closest)**2>(radius+(event.radius||0))**2)continue;
      candidates.push({event,closest,distance:Math.hypot(dx,dy)});
    }
    candidates.sort((a,b)=>a.closest-b.closest);
    const scenery=candidates.length?collisionScene(state,target.system):null,results=[];
    let narrow=0;
    for(const candidate of candidates.slice(0,16)){
      narrow++;const hit=rules.projectileThreat(candidate.event,target,scenery,horizon);if(!hit)continue;
      const event=candidate.event;
      results.push({id:event.id,sourceId:event.sourceId,targetId:event.targetId,kind:event.kind,x:event.x,y:event.y,vx:event.vx,vy:event.vy,distance:candidate.distance,...hit});
    }
    awareness.set(state,{scanned,narrow,candidates:candidates.length});
    return results.sort((a,b)=>a.timeToImpact-b.timeToImpact).slice(0,limit);
  }
  function hasActiveProjectiles(state,system=state.system){
    const events=state.weaponCombat?.events||[],count=Math.min(256,events.length),start=events.length>256?(Math.floor(now(state)*10)*256)%events.length:0;
    for(let offset=0;offset<count;offset++){
      const event=events[(start+offset)%events.length];
      if(event.projectile&&event.alive&&!event.cancelled&&!event.resolved&&event.system===system)return true;
    }
    return false;
  }
  function activeProjectile(state,id){
    const events=state.weaponCombat?.events||[];
    let index=shotIndexes.get(state);
    if(!index||index.events!==events||index.count!==events.length){index={events,count:events.length,byId:new Map(events.map(event=>[String(event.id),event]))};shotIndexes.set(state,index);}
    const event=index.byId.get(String(id));
    return event?.projectile&&event.alive&&!event.cancelled&&!event.resolved?{id:event.id,system:event.system,sourceId:event.sourceId,targetId:event.targetId,
      x:event.x,y:event.y,vx:event.vx,vy:event.vy,launchedAt:event.launchedAt,age:event.age,ttl:event.ttl,kind:event.kind}:null;
  }
  function arm(state,time,eligible=()=>true,{holder=state,defaults,selection}={}){
    combatState(state);const clock=time==null?now(state):time/1000,loadouts=window.nativeWeaponLoadout;
    if(!loadouts)return {ok:false,error:'Shared weapon equipment is unavailable.'};
    const loadout=loadouts.ensure(state,holder,defaults),fitted=loadouts.equipped(state,holder,defaults);
    const choices=choicesFor(fitted,selection);
    if(!choices.some(item=>item.weapon.damage>0))return {ok:false,error:'This ship has no damaging weapon equipped.'};
    let available=false,visible=false;
    for(let offset=0;offset<choices.length;offset++){
      const index=selection?offset:(loadout.nextSlot+offset)%choices.length;
      const {weapon,slot,instance}=choices[index];if(!(weapon.damage>0))continue;
      const visual=weaponVisual(weapon);if(!visual.style)continue;visible=true;
      if(!loadouts.ready(instance,clock))continue;available=true;
      const spec=effectiveSpec(state,holder,weapon,visual.kind);
      if(!eligible(spec,visual.kind,weapon,slot))continue;
      loadouts.consume(instance,spec,clock);loadout.nextSlot=(index+1)%choices.length;if(holder.shipEquipment)holder.shipEquipment.nextSlot=loadout.nextSlot;
      return {ok:true,weapon,slot,instance,spec,...visual};
    }
    return {ok:false,error:!visible?'Weapon visuals are unavailable or still loading.':available?'Target is out of range, outside the firing arc, or blocked.':'All fitted weapons are recharging.'};
  }
  function applyHit(state,result,event,source){
    if(result.target&&!rules.canHit(source||{id:event.sourceId},result.target))return {ok:false,reason:'own-ship'};
    if(options.applyHit)return options.applyHit(state,result,event,source);
    if(window.nativeShipSystems)return window.nativeShipSystems.applyHit(state,result,event,source);
    const target=result.target;if(!target)return {ok:false};
    const impact={from:result.from||result.point,point:result.point,contact:result.contact,collision:result,kind:event.kind,weaponEventId:event.id,source:source.id==='player'?'player':'ai',sourceId:source.id,sourceGovernmentId:event.sourceGovernmentId??source.entity?.ownerGovernmentId,sourcePlayerOwned:event.sourcePlayerOwned??rules.playerOwned?.(state,source)};
    if(target.rockId!=null)return window.nativeAsteroidCombat?.weaponHit(state,target.rockId,event.damage,impact)||{ok:false};
    if(target.id==='player')return window.nativeCombatShots.onPlayerHit?.(state,event.damage,impact)||{ok:false};
    if(String(target.id).startsWith('tug:'))return window.nativeSolEconomy?.hit(state,Number(String(target.id).slice(4)),event.damage,impact)||{ok:false};
    if(target.category==='civilian'||typeof target.id==='number')return window.nativeCivilianTraffic.hit(state,target.id,event.damage,impact);
    return target.onHit?.(event.damage,impact)||{ok:false};
  }
  function emitterLocal(ship,kind,shipHeight,target,spec,sequence=0){
    const d=ship.dimensions||{width:shipHeight,height:shipHeight},emitters=ship.definition?.emitters;
    const turret=spec?.mount==='turret';
    const points=kind==='beam'?(emitters?.beamBanks||[emitters?.beam,emitters?.beamAft].filter(Boolean)):
      turret?(emitters?.turretBanks||[emitters?.turret||{x:0,y:0}]):
      kind==='torpedo'?(emitters?.torpedoBanks||[emitters?.torpedo||emitters?.projectile].filter(Boolean)):
      (emitters?.cannonBanks||[emitters?.cannon||emitters?.projectile].filter(Boolean));
    // Select the configured bank closest to the lock. Rear fire starts at aft
    // hardware, while custom hulls can retain their own single emitter.
    const choices=points.map(point=>({x:point.x*d.width,y:point.y*d.height}));
    if(kind==='beam'&&target)choices.sort((a,b)=>{
      const distance=emitter=>{const world=rules.emitter(ship,{emitter});return Math.hypot(target.x-world.x,target.y-world.y);};
      return distance(a)-distance(b);
    });
    return choices[kind==='beam'?0:sequence%choices.length]||{x:0,y:-shipHeight*.36};
  }
  function fireFor(options){
    const {state,getTarget,owner,onHit,onResolved}=options;
    if(blocked()||window.vexedWarp?.active&&(!options.shooter||options.shooter.id==='player'))return {ok:false,error:'Resume flight before firing.'};
    const shooter=describe(state,options.getSource?.()||options.shooter||player(state)),target=getTarget?.()||options.target;
    if(shooter.phased)return {ok:false,reason:'phased',error:'Release B to reappear before firing.'};
    if(window.nativeDevTraffic?.allowsSource(state,shooter.id)===false)return {ok:false,reason:'quiet-dev',error:'NPC weapons are suspended in the local Dev test.'};
    const unguided=options.forward===true&&!target;
    if(!unguided&&(!target||(target.system??shooter.system)!==shooter.system||target.targetable===false))return {ok:false,reason:'unavailable',error:'Target unavailable.'};
    if(target&&!rules.canHit(shooter,target))return {ok:false,reason:'own-ship',error:'Weapons cannot target your own ship sections.'};
    if(target&&rules.sameFleet?.(state,shooter,target))return {ok:false,reason:'friendly-target',error:'This ship belongs to your fleet.'};
    if(window.nativeShipComms?.firingAllowed(state,shooter,target)===false)return {ok:false,reason:'ceasefire',error:'This engagement ended with an accepted apology.'};
    if(target&&!canTrack(state,shooter,target))return {ok:false,reason:'tracking',error:'Contact lost. Searching the last known position.'};
    if(target&&window.nativeSporeDrive?.canTrack(state,shooter,target)===false)return {ok:false,reason:'tracking',error:'Reacquiring spore-jump contact.'};
    if(target&&window.nativeShipCloak?.canTrack(state,shooter,target)===false)return {ok:false,reason:'cloaked',error:'Target is cloaked.'};
    if(shooter.definition?.capabilities?.armed===false)return {ok:false,error:'This ship cannot fire weapons.'};
    if(shooter.entity?.hull<=0||shooter.hull===0)return {ok:false,error:'This ship is destroyed.'};
    if(shooter.entity?.phase==='disabled')return {ok:false,error:'Engines and weapons are disabled during hull repair.'};
    const system=shooter.system??state.system,holder=options.holder||(shooter.id==='player'?state:shooter.entity||options.shooter||shooter);
    const defaults=options.defaults||shooter.definition?.equipment||window.VexedMirrorWorld?.ships?.find(item=>item.id===Number(shooter.shipType))?.defaultWeapons;
    const armed=arm(state,undefined,(spec,kind)=>unguided?kind!=='beam':rules.firingSolution(shooter,target,spec,kind)&&!friendlyLine(state,shooter,target,spec,kind),{holder,defaults,selection:options.weaponInstance?{instance:options.weaponInstance}:options.selection});
    if(!armed.ok){const status=firingStatus(state,shooter,target,{holder,defaults,forward:unguided,selection:options.weaponInstance?{instance:options.weaponInstance}:options.selection});return {...armed,reason:status.reason,error:status.message};}
    if(window.nativeShipCloak?.active(holder)){
      const revealed=window.nativeShipCloak.deactivate(state,holder,'Weapons fire revealed the ship');
      if(!revealed.ok)return {ok:false,error:revealed.error};
      Object.assign(shooter,window.nativeShipDefinitions.describe(state,holder,{category:shooter.category}));
    }
    const combat=combatState(state),clock=now(state),height=options.shipHeight??shooter.dimensions?.height??0;
    const attachment=emitterLocal(shooter,armed.kind,height,target,armed.spec,combat.nextEventId-1);
    const event=rules.startShot(armed.weapon,armed.kind,shooter,target,clock,height*.36,armed.spec,attachment);
    Object.assign(event,{id:combat.nextEventId++,system,owner:owner||shooter.category||'ship',weaponId:armed.weapon.id,weaponInstanceId:armed.instance?.id,
      weapon:{...armed.weapon},slot:armed.slot,sourceGovernmentId:shooter.entity?.ownerGovernmentId,sourcePlayerOwned:rules.playerOwned?.(state,shooter)||false,sourceSnapshot:snapshot(shooter),targetSnapshot:target?snapshot(target):null,resolved:false});
    const muzzle=rules.emitter(shooter,event);
    if(event.projectile){event.x=muzzle.x;event.y=muzzle.y;}else{event.from=muzzle;const angle=Math.atan2(target.y-muzzle.y,target.x-muzzle.x);event.beamEnd={x:muzzle.x+Math.cos(angle)*event.spec.range,y:muzzle.y+Math.sin(angle)*event.spec.range};}
    const entry={getSource:options.getSource,getTarget,dimensions:options.dimensions,shielded:options.shielded,onHit,onResolved};
    cache(state).set(event.id,entry);combat.events.push(event);
    window.nativeShipComms?.weaponFired(state,shooter,target);
    window.nativePrometheus?.weaponFired(state,shooter,target);
    window.nativeGameSounds?.weapon(state,event,shooter);
    const shot=visualFor(state,event,entry);return {ok:true,weapon:armed.weapon.name,kind:armed.kind,shot,event};
  }
  function fire(options){return fireFor({...options,shooter:player(options.state)});}
  function trackingLoss(state,source,target){
    const loss=state?.weaponCombat?.lostContacts?.[String(target?.id)],observer=source?.id??source?.entity?.id;
    const carrier=source?.entity?.carrier?.id;
    return loss&&loss.system===(target.system??state.system)&&now(state)<loss.until&&(observer!=null&&loss.observers.includes(String(observer))||carrier!=null&&loss.observers.includes(String(carrier)))?loss:null;
  }
  const canTrack=(state,source,target)=>!trackingLoss(state,source,target);
  function perceivedTarget(state,source,target){
    const loss=trackingLoss(state,source,target);if(!loss)return target;
    return {...target,x:loss.from.x,y:loss.from.y,previousX:loss.from.x,previousY:loss.from.y,heading:loss.from.heading,vx:0,vy:0,speed:0,trackingLost:true,contactLostAt:loss.at};
  }
  function breakLocks(state,ship,{reacquire=0,related=[],observers:previousObservers=[],lastKnown=ship}={}){
    let contactLoss;
    if(reacquire>0){
      const combat=combatState(state),clock=now(state),ids=new Set([ship.id,...related].map(String)),observers=new Set(previousObservers.map(String));
      for(const event of combat.events)if(!event.cancelled&&event.system===ship.system&&ids.has(String(event.targetId))&&(!event.resolved||clock-event.launchedAt<4))observers.add(String(event.sourceId));
      for(const encounter of [...(state.civilianTraffic?.retaliations||[]),...(state.civilianTraffic?.disputes||[])]){
        if(encounter.system!==ship.system)continue;
        if(ids.has(String(encounter.b)))observers.add(String(encounter.a));
        if(ids.has(String(encounter.a)))observers.add(String(encounter.b));
      }
      for(const order of state.factionDefence?.orders||[])if(order.system===ship.system&&ids.has(String(order.targetId)))observers.add(String(order.shipId));
      const losses=combat.lostContacts||={};for(const id of Object.keys(losses))if(losses[id].until<=clock)delete losses[id];
      if(observers.size){
        const loss=contactLoss={version:1,at:clock,until:clock+reacquire,system:ship.system,from:{x:lastKnown.x,y:lastKnown.y,heading:lastKnown.heading},observers:[...observers]};
        for(const id of ids)losses[id]=loss;
      }
    }
    for(const event of state.weaponCombat?.events||[]){
      if(event.cancelled||event.system!==ship.system)continue;
      if(String(event.targetId)===String(ship.id)){
        // Lose guidance, not physical collision. Unguided shots still hit any
        // hull actually in their path, including this ship at its new position.
        event.unguided=true;event.lockBroken=true;event.targetSnapshot=snapshot(ship);
      }
      if(!event.projectile&&String(event.sourceId)===String(ship.id)){event.sourceDetached=true;event.sourceSnapshot=snapshot(ship);}
      renderContacts.delete(event);
    }
    return contactLoss;
  }
  function liveSource(state,event,entry){
    if(event.sourceDetached)return event.sourceSnapshot;
    return describe(state,entry?.getSource?.()||resolve(state,event.sourceId,event.system)||event.sourceSnapshot);
  }
  function liveTarget(state,event,entry){
    if(event.unguided)return null;
    const supplied=entry?.getTarget?.();
    if(supplied)return supplied;
    // An explicit getter returning null is authoritative (target destroyed or left).
    return entry?.getTarget?null:resolve(state,event.targetId,event.system);
  }
  function visualFor(state,event,entry=cache(state).get(event.id)){
    entry||={};if(!cache(state).has(event.id))cache(state).set(event.id,entry);
    if(entry.shot)return entry.shot;
    const ship=liveSource(state,event,entry),visual=weaponVisual(event.weapon||window.VexedMirrorWeapons?.find(item=>item.id===event.weaponId)||{name:event.kind});
    const shot=create({state,ship,shipHeight:Math.abs(event.emitter?.y??event.muzzle??0)/.36,target:event.targetSnapshot,...visual});
    shot.kind=event.kind;shot.system=event.system;shot.event=event;shot.emitter=event.emitter;
    shot.clock=()=>now(state);shot.startedAt=event.launchedAt;shot.getSource=()=>liveSource(state,event,entry);
    if(event.projectile)shot.projectile=event;
    else shot.targetPoint=()=>beamContact(state,event,entry).point;
    entry.shot=shot;return shot;
  }
  function renderPose(state,target){return window.nativeSimulationFrame?.renderPose?.(state,target)||target;}
  function renderScene(state,system){
    const scenery=collisionScene(state,system),map=result=>({...result,
      bystanders:(result.bystanders||[]).map(target=>renderPose(state,target)),
      destructibles:(result.destructibles||[]).map(target=>renderPose(state,target))});
    // Interpolated hulls may lie behind their current poses. The broadphase
    // includes both physical endpoints; exact visual contact uses render poses.
    return scenery.querySwept?{state,querySwept:(from,to,padding,options)=>map(scenery.querySwept(from,to,padding,{...options,instant:false}))}:map(scenery);
  }
  function traceBeamContact(state,event,entry,render=false){
    const source=render?renderPose(state,liveSource(state,event,entry)):liveSource(state,event,entry),scenery=render?renderScene(state,event.system):collisionScene(state,event.system);
    // Keep the lock's current firing line even after an off-axis interception.
    // Re-intersect every surface instead of steering to the blocker's center
    // or rotating a saved local contact behind its shield.
    const current=render?renderPose(state,liveTarget(state,event,entry)):liveTarget(state,event,entry);
    if(event.resolved&&(!current||!resolve(state,event.hitTargetId,event.system))){
      const from=rules.emitter(source,event),end=event.point||event.beamEnd,dx=end.x-from.x,dy=end.y-from.y;
      const scale=Math.min(1,event.spec.range/(Math.hypot(dx,dy)||1)),to={x:from.x+dx*scale,y:from.y+dy*scale};
      return rules.firstContact(from,to,source,null,scenery,undefined,undefined,0,{instant:true})||{kind:'miss',point:to,from};
    }
    const target=event.unguided?null:fitTarget(current||{...event.targetSnapshot,targetable:false},entry);
    return rules.beamTrace(event,source,target,scenery,target?.radii,target?.dimensions);
  }
  function beamContact(state,event,entry,render=false){
    const frame=render&&window.nativeSimulationFrame?.current?.(state),cached=render&&renderContacts.get(event);
    if(frame&&cached?.frame===frame.id)return cached.contact;
    const contact=traceBeamContact(state,event,entry,render);
    if(frame)renderContacts.set(event,{frame:frame.id,contact});return contact;
  }
  function beamContactFor(state,eventId,targetId,{render=false}={}){
    const event=state.weaponCombat?.events?.find(event=>event.id===eventId);
    if(!event||event.kind!=='beam'||!event.resolved||event.cancelled||now(state)>=event.launchedAt+duration('beam')/1000)return null;
    const result=beamContact(state,event,cache(state).get(event.id),render);
    return result.kind==='hit'&&String(result.target.id)===String(targetId)?result.contact:null;
  }
  function importEvent(state,legacy,{system=state.system,owner='civilian'}={}){
    if(!legacy||legacy.alive===false)return null;
    const combat=combatState(state),event=JSON.parse(JSON.stringify({...legacy,sourceSnapshot:snapshot(legacy.sourceSnapshot),targetSnapshot:legacy.unguided?null:snapshot(legacy.targetSnapshot)}));
    const oldClock=(state.shipSimulation?.legacyClocks?.civilian??Number(state.civilianTraffic?.clock))||0,offset=now(state)-oldClock;
    for(const key of ['launchedAt','dueAt'])if(Number.isFinite(event[key]))event[key]+=offset;
    Object.assign(event,{id:combat.nextEventId++,system,owner,resolved:false,weapon:event.weapon||{...window.VexedMirrorWeapons?.find(item=>item.id===event.weaponId),damage:event.damage}});
    event.sourceSnapshot.id??=event.sourceId;if(!event.unguided)event.targetSnapshot.id??=event.targetId;
    event.spec||=rules.weaponSpec(event.weapon,event.kind);
    combat.events.push(event);return event;
  }
  function migrate(state){
    const combat=combatState(state);
    if(combat.legacyEventsMigrated)return combat;
    window.nativeSimulation?.ensure(state);
    for(const conflict of [...(state.civilianTraffic?.disputes||[]),...(state.civilianTraffic?.retaliations||[])]){
      for(const event of conflict.pending||[])importEvent(state,event,{system:conflict.system,owner:conflict.id});conflict.pending=[];
    }
    for(const stray of state.civilianTraffic?.strayShots||[])importEvent(state,stray.event,{system:stray.system});
    if(state.civilianTraffic)state.civilianTraffic.strayShots=[];
    combat.legacyEventsMigrated=true;return combat;
  }
  function advance(state,dt){
    const combat=migrate(state);
    if(!Number.isFinite(dt)||dt<=0||blocked())return;
    if(!window.nativeSimulation)combat.clock+=dt;else combat.clock=now(state);
    for(const event of [...combat.events]){
      if(window.nativeDevTraffic?.allowsSource(state,event.sourceId)===false){event.cancelled=true;event.alive=false;continue;}
      if(event.cancelled||event.resolved)continue;
      if(event.sourceId==='player'&&(event.system!==state.system||window.vexedWarp?.active)){event.cancelled=true;event.alive=false;continue;}
      // A pending instantaneous beam has no flight to integrate. Its preview
      // reads current poses when painted; resolve those poses only when due.
      if(!event.projectile&&now(state)<event.dueAt)continue;
      const entry=cache(state).get(event.id),sourceShip=event.projectile?(event.sourceSnapshot?.id!=null?event.sourceSnapshot:{id:event.sourceId}):liveSource(state,event,entry),current=liveTarget(state,event,entry);
      if(current&&rules.sameFleet?.(state,sourceShip,current)){event.cancelled=true;event.alive=false;continue;}
      const target=event.unguided?null:fitTarget(current||{...event.targetSnapshot,targetable:false},entry);
      if(current)event.targetSnapshot=snapshot(current);
      const result=rules.stepShot(event,sourceShip,target,collisionScene(state,event.system),now(state),dt,target?.radii,target?.dimensions);
      if(!result)continue;
      // A teammate can enter after the launch decision. The shared contact is
      // still an obstruction: abort here, consuming the shot, rather than
      // damaging the fleet mate or passing through to the hostile behind it.
      if(result.kind==='hit'&&rules.sameFleet?.(state,sourceShip,result.target)){result.kind='abort';result.reason='friendly-crossing';event.safeAbort=true;event.obstructedBy=result.target.id;}
      event.resolved=true;event.alive=false;event.resolvedAt=now(state);event.point=result.point;
      if(result.kind==='hit'){
        event.hitTargetId=result.target.id;event.hitTargetSnapshot=snapshot(result.target);event.contact=result.contact;
        const shot=visualFor(state,event,entry);
        shot.lockedImpactLocal=result.contact?.local;
        if(entry?.onHit&&current&&String(result.target.id)===String(current.id)){
          result.damage=entry.onHit(event.weapon,result.point,shot,result);
          if(current.category==='asteroid'&&current.entity)window.nativeShipSystems?.refreshAsteroid?.(state,current.entity);
          else if(current.entity&&['player','civilian','tug'].includes(current.category))window.nativeShipSystems?.refreshShip?.(state,current.entity,current.category);
          else window.nativeShipSystems?.invalidate?.(state,event.system);
        }else result.damage=applyHit(state,result,event,sourceShip);
      }
      entry?.onResolved?.(result,event,visualFor(state,event,entry));
      if(!options.isolated){
        window.nativeShipSystems?.resolved?.(state,result,event);
        window.nativeCombatShots.onResolved?.(state,result,event);
      }
    }
    combat.events=combat.events.filter(event=>{
      const visible=!event.cancelled&&(event.projectile?event.alive:now(state)<event.launchedAt+duration(event.kind)/1000);
      if(!visible)cache(state).delete(event.id);return visible;
    });
  }
  function cancel(owner){
    for(const state of states){const combat=combatState(state);for(const event of combat.events)if(!owner||event.owner===owner){event.cancelled=true;event.alive=false;const shot=cache(state).get(event.id)?.shot;if(shot)shot.cancelled=true;}combat.events=combat.events.filter(event=>!event.cancelled);}
  }
  function cancelBetween(state,left,right,{system=state.system}={}){
    const a=new Set(left.map(String)),b=new Set(right.map(String)),combat=combatState(state);
    const canonical=id=>String(window.nativeNpcPrometheus?.sourceOwner(id)??(window.nativePrometheus?.isSource(id)?'player':id));
    let count=0;
    for(const event of combat.events){
      if(system!=null&&event.system!==system)continue;
      const source=event.sourcePlayerOwned?'player':canonical(event.sourceId),target=canonical(event.targetId);
      if(!(a.has(source)&&(b.has(target)||event.unguided)||b.has(source)&&a.has(target)))continue;
      event.cancelled=true;event.alive=false;const shot=cache(state).get(event.id)?.shot;if(shot)shot.cancelled=true;cache(state).delete(event.id);count++;
    }
    combat.events=combat.events.filter(event=>!event.cancelled);return count;
  }
  function reset(){cancel();for(const state of states)runtime.delete(state);states.clear();}
  function age(shot,time=performance.now()){return shot.clock?(shot.clock()-shot.startedAt)*1000:time-shot.born;}
  function isVisible(shot,time=performance.now()){return !shot.cancelled&&!shot.event?.cancelled&&(shot.projectile?shot.projectile.alive:age(shot,time)<shot.duration);}
  function create({state,ship,shipHeight,target,kind,style,units:visualUnits=units,spin,spinSpeed,shooter=null,now:time=performance.now()}){
    const muzzleOffset=shipHeight*.36,heading=shooter?.heading??ship.heading??state.angle??0;
    return {...window.createShowcaseWeaponVisual({kind,style,units:visualUnits,spin,spinSpeed}),born:time,target,shooter,muzzleOffset,duration:duration(kind),from:{x:ship.x+Math.cos(heading)*muzzleOffset,y:ship.y+Math.sin(heading)*muzzleOffset}};
  }
  function source(shot,state,ship){
    const firingShip=shot.getSource?.()||shot.shooter||ship,heading=firingShip.heading??state.angle??0;
    return shot.kind==='beam'?rules.emitter({...firingShip,heading},{muzzle:shot.muzzleOffset,emitter:shot.emitter}):shot.from;
  }
  function worldPoint(target,local){
    const angle=target.rockId!=null?0:(target.heading||0)+Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
    return {x:target.x+local.x*c-local.y*s,y:target.y+local.x*s+local.y*c};
  }
  function contact(target,from,d,shielded){
    const shape=radii(target,d,shielded),angle=(target.heading||0)+Math.PI/2,c=Math.cos(angle),s=Math.sin(angle),dx=from.x-target.x,dy=from.y-target.y;
    let lx=dx*c+dy*s,ly=-dx*s+dy*c;if(Math.hypot(lx,ly)<.001){lx=0;ly=-1;}
    const scale=.96/Math.hypot(lx/shape.rx,ly/shape.ry),length=Math.hypot(lx,ly),local={x:lx*scale,y:ly*scale};
    return {local,world:worldPoint(target,local),dx:-lx/length,dy:-ly/length,from:{...from},shielded,radii:shape,dimensions:{...d}};
  }
  function projectileTrail(projectile,x,y,zoom){
    const speed=Math.hypot(projectile.vx,projectile.vy);if(!(speed>0))return 0;
    // Match the interpolated nose, not the newest physical step. A translating
    // launcher cannot manufacture a wake before its own muzzle has cleared.
    const lag=Math.max(0,((projectile.x-x)*projectile.vx+(projectile.y-y)*projectile.vy)/(speed*speed));
    const age=Math.max(0,(Number(projectile.age)||0)-lag);
    const motorAlong=speed-((Number(projectile.inheritedVx)||0)*projectile.vx+(Number(projectile.inheritedVy)||0)*projectile.vy)/speed;
    return Math.max(0,motorAlong)*age*zoom;
  }
  function paint(ctx,shot,{state,ship,cx,cy,zoom=1,now:time=performance.now(),w=Infinity,h=Infinity}){
    if(!isVisible(shot,time))return false;
    if(shot.projectile){const projectile=shot.projectile,a=window.nativeSimulationFrame?.alpha?.(state)??1,
      px=(projectile.previousX??projectile.x)*(1-a)+projectile.x*a,py=(projectile.previousY??projectile.y)*(1-a)+projectile.y*a,
      x=cx+(px-ship.x)*zoom,y=cy+(py-ship.y)*zoom;
      if(window.nativeEffectVisibility&&!window.nativeEffectVisibility.circle(x,y,Math.max(96,(projectile.radius||0)*zoom+64),{w,h}))return false;
      window.paintShowcaseWeaponShot(ctx,shot,{screenPixels:true,x,y,angle:Math.atan2(projectile.vy,projectile.vx),
        ...(shot.event?{trailLength:projectileTrail(projectile,px,py,zoom)}:{})},projectile.age*1000);return true;}
    let from=source(shot,state,ship),to;
    if(shot.event&&shot.kind==='beam'){
      const firing=renderPose(state,shot.getSource?.()||shot.shooter||ship),origin=rules.emitter(firing,shot.event),radius=(shot.event.spec.range+64)*zoom;
      // This conservative range disk rejects wholly invisible beams before
      // target resolution or an exact surface trace. Crossing segments survive.
      if(window.nativeEffectVisibility&&!window.nativeEffectVisibility.circle(cx+(origin.x-ship.x)*zoom,cy+(origin.y-ship.y)*zoom,radius,{w,h}))return false;
      const contact=beamContact(state,shot.event,cache(state).get(shot.event.id),true);from=contact.from||origin;to=contact.point;
    }else to=shot.targetPoint?.(from)||shot.target;
    const elapsed=age(shot,time);
    if(!to)return false;
    const x1=cx+(from.x-ship.x)*zoom,y1=cy+(from.y-ship.y)*zoom,x2=cx+(to.x-ship.x)*zoom,y2=cy+(to.y-ship.y)*zoom;
    if(window.nativeEffectVisibility&&!window.nativeEffectVisibility.segment(x1,y1,x2,y2,64,{w,h}))return false;
    if(shot.kind==='beam')window.paintShowcaseWeaponShot(ctx,shot,{screenPixels:true,x1,y1,x2,y2},elapsed);
    else{const progress=Math.min(1,elapsed/shot.duration);window.paintShowcaseWeaponShot(ctx,shot,{screenPixels:true,x:x1+(x2-x1)*progress,y:y1+(y2-y1)*progress,angle:Math.atan2(y2-y1,x2-x1)},elapsed);}
    return true;
  }
  function paintAll(ctx,view){
    for(const event of combatState(view.state).events)if(event.system===view.state.system&&window.nativeDevTraffic?.allowsSource(view.state,event.sourceId)!==false)paint(ctx,visualFor(view.state,event),view);
  }
  return {fork,arm,fire,fireFor,advance,cancel,cancelBetween,isVisible,create,source,paint,paintAll,hitDelay,weaponVisual,reset,contact,worldPoint,ready,setVisualCatalog,applyHit,breakLocks,
    scene,configureScene:provider=>{sceneProvider=provider;},importEvent,migrate,restore:migrate,snapshot,beamContactFor,firingStatus,trackingLoss,canTrack,perceivedTarget,threats,activeProjectile,hasActiveProjectiles,awarenessMetrics:state=>({...awareness.get(state)}),isReady:()=>styles.size>0};
  }
  window.nativeCombatShots=fork();
})();
