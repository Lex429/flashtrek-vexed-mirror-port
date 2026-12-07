/* Player orders and squadron intent; existing life, combat and cargo owners do work. */
(()=>{
 'use strict';
 const definitions=Object.freeze([
  {id:'protect',name:'Protect a system',short:'Protect',icon:'shield',destination:true,armed:true,description:'Patrol the system and defend against hostile ships.'},
  {id:'mine',name:'Mine resources',short:'Mine',icon:'ore',mining:true,description:'Choose asteroid fields, mine and sell at funded refineries automatically. Reinvest mining earnings in better lasers and engines.'},
  {id:'cargo',name:'Run cargo',short:'Cargo',icon:'cargo',cargo:true,workingCapital:500,description:'Choose profitable cargo jobs, buy with this ship\u2019s funds and deliver automatically. Sale proceeds restore its buying money; profit is paid to you.'},
  {id:'raid',name:'Raid shipping',short:'Raid',icon:'target',destination:true,armed:true,description:'Attack cargo ships and take their cargo and latinum. Local forces can retaliate.'},
  {id:'follow',name:'Follow me',short:'Follow',icon:'follow',description:'Escort your flagship, including travel between systems.'},
  {id:'hold',name:'Hold position',short:'Hold',icon:'anchor',description:'Stop at each ship’s current position and await orders.'},
  {id:'travel',name:'Travel to a system',short:'Travel',icon:'compass',destination:true,description:'Travel to the selected system, then hold position.'}
 ].map(Object.freeze));
 const cache=new WeakMap(),merged=new WeakMap(),areasCache=new WeakMap(),memberships=new WeakMap(),empty=new Map(),qty=v=>Math.max(0,Number(v)||0);
 const fleet=s=>(s.civilianTraffic?.ships||[]).filter(h=>h.playerOwned);
 const systemName=id=>Number(id)===1?'Sol':window.VexedMirrorWorld.systems.find(v=>v.id===Number(id))?.name||'Unknown system';
 const spec=mode=>definitions.find(v=>v.id===mode);
 const working=ship=>ship.task?.status==='active'&&['mining','fleet-haul','fleet-cargo','freight','trade'].includes(ship.task.kind);
 function cargoCost(ship,cargo=ship.cargo){
  if(!cargo)return 0;
  const bought=cargo.purchasedBy!=null?String(cargo.purchasedBy)===String(ship.id):Number.isFinite(ship.task?.loadedAt)&&['freight','trade','fleet-cargo'].includes(ship.task.kind);
  return bought?qty(cargo.purchasedFor):0;
 }
 const operational=ship=>ship.hull>0&&!['disabled','destroyed'].includes(ship.phase);
 function initialize(s){
  const source=s.civilianTraffic?.ships;if(!source)return;
  const old=memberships.get(s);if(old?.source===source&&old.count===source.length&&old.root===s.fleetCommand)return;
  const ids=[...(s.fleetCommand?.ships||[])],known=new Set(ids.map(String));let changed=false;
  for(const h of source)if(h.playerOwned&&h.fleetOrder&&!known.has(String(h.id))){ids.push(h.id);known.add(String(h.id));changed=true;}
  if(changed){s.fleetCommand={...s.fleetCommand,version:1,revision:(s.fleetCommand?.revision||0)+1,ships:ids};areasCache.delete(s);cache.delete(s);merged.delete(s);}
  prepareFormation(s);
  memberships.set(s,{source,count:source.length,root:s.fleetCommand});
 }
 function prepareFormation(s){
  const ships=(s.fleetCommand?.ships||[]).map(id=>window.nativeNpcLives.find(s,id)).filter(h=>h?.playerOwned&&h.fleetOrder?.mode==='follow'&&operational(h));
  if(ships.length<2||ships.every(h=>h.fleetOrder.formationVersion===2&&h.fleetOrder.formationCount===ships.length))return;
  const m=window.nativeShipMotion,p=window.vexedSolFlight?.shipPosition(s)||s,player=window.nativeShipDefinitions.describe(s,s,{category:'player'});
  const radius=Math.max(...ships.map(h=>m.shipRadius(window.nativeShipDefinitions.describe(s,h,{category:'civilian'})))),spacing=Math.max(120,radius*2+64),depth=m.shipRadius(player)+radius+120;
  const heading=Math.hypot(s.vx||0,s.vy||0)>1?Math.atan2(s.vy,s.vx):s.angle||0,c=Math.cos(heading),sin=Math.sin(heading),columns=Math.min(3,ships.length),slots=[];
  for(let i=0;i<ships.length;i++){const x=-depth-Math.floor(i/columns)*spacing,y=(i%columns-(columns-1)/2)*spacing;slots.push({x:x*c-y*sin,y:x*sin+y*c});}
  // Allocate nearby, distinct stations. Eleven hulls must not squeeze into the
  // old overlapping eight-direction rings and continually obstruct one another.
  ships.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y)||Number(a.id)-Number(b.id));
  for(const h of ships){
   let best=0;for(let i=1;i<slots.length;i++)if(Math.hypot(h.x-p.x-slots[i].x,h.y-p.y-slots[i].y)<Math.hypot(h.x-p.x-slots[best].x,h.y-p.y-slots[best].y))best=i;
   h.fleetOrder.followOffset=slots.splice(best,1)[0];h.fleetOrder.formationVersion=2;h.fleetOrder.formationCount=ships.length;
  }
 }
 function review(s,ids,mode,system){
  const definition=spec(mode),ships=fleet(s),unique=[...new Set((ids||[]).map(String))],rows=[];
  if(!definition)return {ok:false,error:'Choose an assignment.',rows};
  if(!unique.length)return {ok:false,error:'Select at least one ship.',rows};
  if(definition.destination&&!window.VexedMirrorWorld.systems.some(v=>v.id===Number(system)))return {ok:false,error:'Choose the system for this assignment.',rows};
  for(const id of unique){
   const ship=ships.find(v=>String(v.id)===id);let error='';
   if(!ship||!operational(ship))error='This ship needs repairs before it can take orders.';
   else if(definition.armed&&!window.nativeWeaponLoadout.equipped(s,ship).some(v=>v.weapon.damage>0))error='Fit a weapon before assigning this ship.';
   else if(definition.mining&&(!window.nativeShipEquipment.miningProfile(s,ship)||window.nativeShipDefinitions.forEntity(s,ship).capabilities.canMine===false))error='Fit a mining laser before assigning this ship.';
   else if(definition.mining&&window.nativeShipDefinitions.forEntity(s,ship).cargo<=0)error='Mining needs cargo space.';
   else if(definition.cargo&&window.nativeShipDefinitions.forEntity(s,ship).cargo<=0)error='Cargo runs need cargo space.';
   rows.push({id,ship,error,funding:definition.cargo&&ship?Math.max(0,definition.workingCapital-qty(ship.credits)-cargoCost(ship)):0});
  }
  const invalid=rows.filter(v=>v.error),funding=rows.reduce((n,row)=>n+row.funding,0),error=invalid.length?`${invalid[0].ship?.name||'Selected ship'}: ${invalid[0].error}`:funding>qty(s.latinum)?`These ships need ${funding.toLocaleString()} latinum from your account for their cargo funds.`:null;
  return {ok:!error,error,rows,definition,funding};
 }
 function assign(s,ids,mode,system,save){
  const checked=review(s,ids,mode,system);if(!checked.ok)return checked;
  const before=checked.rows.map(v=>({ship:v.ship,value:JSON.stringify(v.ship)})),prior=s.fleetCommand?{...s.fleetCommand}:null,money=s.latinum,p=window.vexedSolFlight?.shipPosition(s)||s;
  s.fleetCommand={version:1,revision:(s.fleetCommand?.revision||0)+1,ships:[...new Set([...(s.fleetCommand?.ships||[]),...checked.rows.map(v=>v.ship.id)])]};
  for(const {ship,funding}of checked.rows){
   if(funding>0){s.latinum-=funding;ship.credits=qty(ship.credits)+funding;ship.fleetStats||={};ship.fleetStats.funding=qty(ship.fleetStats.funding)+funding;}
   const destination=checked.definition.destination?Number(system):mode==='follow'?s.system:ship.system;
   ship.fleetOrder={version:2,mode,system:destination,x:mode==='hold'?ship.x:p.x,y:mode==='hold'?ship.y:p.y,assignedAt:window.nativeSimulation.seconds(s),patrolIndex:0};
   delete ship.fleetActivity;delete ship.fleetFollow;
   // A funded delivery or an already cut asteroid completes before a new job.
   if(!ship.journey&&!working(ship)&&!ship.combatInterruption){
    delete ship.localLeg;delete ship.navigationRequest;ship.phase='holding';
    ship.nextActionAt=window.nativeSimulation.seconds(s)+.01;ship.lifeScheduleToken=(ship.lifeScheduleToken||0)+1;
   }
  }
  let result;try{result=(save?save():window.nativeSaveStorage?.write(s))||{ok:true};}catch(error){result={ok:false,error:error.message};}
  if(!result.ok){for(const row of before){for(const key of Object.keys(row.ship))delete row.ship[key];Object.assign(row.ship,JSON.parse(row.value));}if(checked.funding>0)s.latinum=money;if(prior)s.fleetCommand=prior;else delete s.fleetCommand;return {ok:false,error:result.error||'Unable to save these orders.'};}
  cache.delete(s);merged.delete(s);areasCache.delete(s);window.nativeNpcLives.invalidateMembership(s);window.nativeShipSystems.invalidateShips(s);
  return {ok:true,count:checked.rows.length,message:`${checked.rows.length} ship${checked.rows.length===1?'':'s'} assigned: ${checked.definition.name}${checked.definition.destination?' · '+systemName(system):''}.`};
 }
 function description(s,ship){
  const order=ship.fleetOrder||{mode:'hold',system:ship.system},definition=spec(order.mode),name=definition?.name||'Leaving shipyard';
  if(ship.hull<=0||ship.phase==='destroyed')return 'Destroyed';if(ship.phase==='disabled')return 'Needs repair';
  if(ship.journey)return `En route to ${systemName(ship.journey.destination)} · ${name}`;
  if(working(ship)){
   if(['fleet-cargo','freight','trade'].includes(ship.task.kind))return `${ship.cargo?'Delivering cargo to':'Collecting cargo in'} ${systemName(ship.task.destination?.system===ship.system&&ship.cargo?ship.task.destination.system:ship.cargo?ship.cargo.toSystem:ship.task.origin?.system??ship.system)}`;
   return ship.task.kind==='fleet-haul'||ship.cargo?'Delivering cargo to a refinery':`Mining in ${systemName(ship.system)}`;
  }
  if(order.mode==='follow'&&ship.system!==s.system)return `Waiting to follow you to ${systemName(s.system)}`;
  if(definition?.destination&&ship.system!==order.system)return `Assigned: ${name} · ${systemName(order.system)}`;
  if(ship.retaliationId||ship.factionResponse){
   if(window.nativeShipDetail&&!window.nativeShipDetail.isDetailed(s,ship))return `Intercepting a target in ${systemName(ship.system)}`;
   return order.mode==='raid'?'Engaging a cargo ship':'Engaging a hostile ship';
  }
  if(!ship.task||ship.task.status!=='active')return `Order queued: ${name}`;
  if(order.mode==='protect')return 'Protecting '+systemName(order.system);
  if(order.mode==='mine')return ship.fleetActivity||'Finding an asteroid and a funded refinery';
  if(order.mode==='cargo')return ship.fleetActivity||'Finding a profitable cargo job';
  if(order.mode==='raid')return ship.fleetActivity||'Patrolling for cargo ships in '+systemName(order.system);
  if(order.mode==='follow'){
   if(ship.navigationRequest||ship.task?.phase==='fleet-blocked')return 'Finding a clear route to your flagship';
   if(ship.localLeg||ship.fleetFollow)return 'Following your flagship';
   const p=window.vexedSolFlight?.shipPosition(s)||s,offset=160+(ship.id%5)*65,angle=(ship.id%8)*Math.PI/4;
   const x=p.x+(order.followOffset?.x??Math.cos(angle)*offset),y=p.y+(order.followOffset?.y??Math.sin(angle)*offset);
   return Math.hypot(ship.x-x,ship.y-y)<90?'Holding escort position':'Order queued: Follow me';
  }
  if(order.mode==='travel')return 'Travelling to '+systemName(order.system);
  return 'Holding position';
 }
 function resolve(s,id,system){return id==null?null:window.nativeShipSystems.resolve(s,id,system);}
 const value=ship=>qty(ship.credits)+qty(ship.cargo?.tons)*20+qty(ship.oreHold)*20;
 function suitable(s,ship,other,mode){
  if(!other||other.playerOwned||other.id===ship.id||other.hull<=0||other.journey||['warp','arriving','destroyed'].includes(other.phase))return false;
  if(mode==='raid')return !(other.phase==='disabled'&&other.shields>0)&&other.role!=='medical'&&other.medicalRegion===undefined&&!window.nativeShipDefinitions.forEntity(s,other).capabilities.medical&&!window.nativeFactionDefence.isFaction(other)&&value(other)>0;
  if(other.phase==='disabled')return false;
  const alerts=s.factionDefence?.systems?.[ship.system]?.aggressors||[],target=other.retaliationTargetId??other.factionResponse?.targetId;
  return window.nativeFactionDefence.hostileToPlayer(s,other)||alerts.some(a=>String(a.id)===String(other.id)&&a.until>window.nativeSimulation.seconds(s))||target==='player'||target!=null&&window.nativeNpcLives.find(s,target)?.playerOwned;
 }
 function orders(s,ships){
  if(!s.fleetCommand)return empty;
  const at=window.nativeSimulation.seconds(s),old=cache.get(s),revision=`${s.fleetCommand.revision}:${s.factionDefence?.revision||0}`;
  if(old&&old.revision===revision&&at<old.until&&at>=old.at)return old.orders;
  const all=(s.fleetCommand.ships||fleet(s).map(v=>v.id)).map(id=>window.nativeNpcLives.find(s,id)).filter(Boolean),out=new Map();
  for(const ship of all){
   const order=ship.playerOwned&&ship.fleetOrder;if(!order||!['protect','raid'].includes(order.mode)||!operational(ship)||working(ship)||ship.journey||ship.system!==order.system)continue;
   let target=resolve(s,order.targetId,ship.system);
   if(!suitable(s,ship,target?.entity,order.mode)){
    const nearby=window.nativeNpcLives.members(s,ship.system).filter(v=>suitable(s,ship,v,order.mode)&&Math.hypot(v.x-ship.x,v.y-ship.y)<3000);
    nearby.sort((a,b)=>(order.mode==='raid'?Number(b.phase==='disabled')-Number(a.phase==='disabled'):0)||Math.hypot(a.x-ship.x,a.y-ship.y)-Math.hypot(b.x-ship.x,b.y-ship.y));
    target=nearby[0]?window.nativeShipDefinitions.describe(s,nearby[0],{category:'civilian'}):null;
   }
   if(target){order.targetId=target.id;if(target.entity.phase!=='disabled')out.set(String(ship.id),{ship,target,jurisdiction:ship.system,engaged:true,fleetMission:true});}
   else delete order.targetId;
  }
  cache.set(s,{at,until:at+.4,revision,orders:out});return out;
 }
 function merge(s,base,ships){
  const extra=orders(s,ships);if(!extra.size)return base;
  const old=merged.get(s);if(old?.base===base&&old.extra===extra)return old.orders;
  const combined=new Map(base);for(const entry of extra)combined.set(...entry);merged.set(s,{base,extra,orders:combined});return combined;
 }
 function target(s,ship){const item=orders(s).get(String(ship.id));return item?resolve(s,item.target.id,ship.system):null;}
 function victim(s,ship){if(ship.fleetOrder?.mode!=='raid')return null;const t=resolve(s,ship.fleetOrder.targetId,ship.system);return t?.entity.phase==='disabled'&&suitable(s,ship,t.entity,'raid')?t:null;}
 function patrol(s,ship,center){
  const order=ship.fleetOrder,index=order.patrolIndex||0,angle=(index%6)*Math.PI/3+(ship.id%5)*.17,radius=700+(ship.id%4)*110;
  return {x:center.x+Math.cos(angle)*radius,y:center.y+Math.sin(angle)*radius};
 }
 function paid(s,ship,amount,{cost=0}={}){
  amount=Math.min(qty(amount),qty(ship.credits));if(!amount)return;
  const profit=Math.max(0,amount-qty(cost));
  ship.credits-=profit;s.latinum=qty(s.latinum)+profit;ship.fleetStats||={};ship.fleetStats.earnings=qty(ship.fleetStats.earnings)+profit;
  ship.fleetStats.grossSales=qty(ship.fleetStats.grossSales)+amount;ship.fleetStats.cargoCosts=qty(ship.fleetStats.cargoCosts)+qty(cost);
  return profit;
 }
 // Explicit autonomous orders wake a bounded physical neighborhood around the
 // saved crew. Ordinary remote traffic and map inspection retain their policy.
 function combatAreas(s){
  const at=window.nativeSimulation.seconds(s),revision=s.fleetCommand?.revision||0,old=areasCache.get(s);
  if(old?.at===at&&old.revision===revision)return old.areas;
  const record={at,revision,areas:[],cells:new Map()};areasCache.set(s,record);
  for(const id of s.fleetCommand?.ships||[]){
   const h=window.nativeNpcLives.find(s,id),o=h?.fleetOrder;
   if(!h?.playerOwned||!operational(h)||h.journey||['warp','arriving'].includes(h.phase))continue;
   const following=o?.mode==='follow'&&h.system===s.system&&!working(h);
   if(!following&&!(['protect','raid'].includes(o?.mode)&&h.system===o.system)&&!h.retaliationId)continue;
   const p=window.nativeNpcLives.pose(s,h),r=following?512:1900,area={system:h.system,minX:p.x-r,minY:p.y-r,maxX:p.x+r,maxY:p.y+r};record.areas.push(area);
   for(let x=Math.floor(area.minX/4096);x<=Math.floor(area.maxX/4096);x++)for(let y=Math.floor(area.minY/4096);y<=Math.floor(area.maxY/4096);y++){
    const key=h.system+':'+x+':'+y;let cell=record.cells.get(key);if(!cell)record.cells.set(key,cell=[]);cell.push(area);
   }
  }
  return record.areas;
 }
 function containsCombat(s,p,system,padding=0){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  combatAreas(s);const cells=areasCache.get(s).cells;
  for(let x=Math.floor((p.x-padding)/4096);x<=Math.floor((p.x+padding)/4096);x++)for(let y=Math.floor((p.y-padding)/4096);y<=Math.floor((p.y+padding)/4096);y++)
   for(const a of cells.get(system+':'+x+':'+y)||[])if(p.x+padding>=a.minX&&p.x-padding<=a.maxX&&p.y+padding>=a.minY&&p.y-padding<=a.maxY)return true;
  return false;
 }
 function members(s){
  const systems=new Set([s.system,...combatAreas(s).map(a=>a.system)]);
  return [...systems].flatMap(id=>window.nativeNpcLives.members(s,id));
 }
 function followGoal(s,h){
  const p=window.vexedSolFlight?.shipPosition(s)||s,o=h.fleetOrder,r=160+(h.id%5)*65,a=(h.id%8)*Math.PI/4;
  return {x:p.x+(o.followOffset?.x??Math.cos(a)*r),y:p.y+(o.followOffset?.y??Math.sin(a)*r)};
 }
 function canFollow(s,h,goal=followGoal(s,h)){
  if(h.system!==s.system||s.landed||h.journey||!operational(h))return false;
  const m=window.nativeShipMotion,d=window.nativeShipDefinitions.describe(s,h,{category:'civilian'}),padding=m.shipRadius(d)+24;
  return m.clearSegment(h,goal,m.navigationObstacles(s,h.system,h,goal,padding),padding);
 }
 function advanceFollowers(s,dt){
  if(!(dt>0)||window.nativeSimulation.blocked())return;
  const pending=[];
  for(const id of s.fleetCommand?.ships||[]){
   const h=window.nativeNpcLives.find(s,id);
   if(!h?.fleetFollow||h.fleetOrder?.mode!=='follow'||!operational(h)||h.system!==s.system||h.journey||s.landed||h.localLeg||h.navigationRequest||h.retaliationId||h.disputeId||h.factionResponse||h.projectileEvade||working(h)||window.nativeNpcPrometheus?.active(h))continue;
   if(!window.nativeShipDetail.isDetailed(s,h))continue;
   const goal=followGoal(s,h),m=window.nativeShipMotion,profile=window.nativeShipDefinitions.movementFor(s,h,{category:'civilian'}),vx=Number(s.vx)||0,vy=Number(s.vy)||0;
   // Civilian movement precedes the flagship's step in the game loop.
   const command=m.rendezvousCommand(h,{x:goal.x+vx*dt,y:goal.y+vy*dt,vx,vy,heading:Math.hypot(vx,vy)>1?Math.atan2(vy,vx):s.angle},profile,{dt,maxClosing:profile.maxSpeed,gain:1.6});
   const actor=window.nativeShipDefinitions.describe(s,h,{category:'civilian'}),intent={...command,forwardFlight:true};
   const steered=window.nativeShipTraffic?.steer(s,actor,intent,profile)||intent;
   pending.push({h,actor,profile,command:{...steered,trafficHandled:true}});
  }
  // Every escort chooses from the same pre-movement scene, just like the
  // shared route pilots. Enumeration order must not create stop/start waves.
  for(const {h,actor,profile,command}of pending){window.nativeShipSystems.move(s,h,'civilian',command,profile,dt,{actor});window.nativeNpcLives.observeMotion(s,h);}
 }
 window.nativeFleetMissions=Object.freeze({definitions,spec,systemName,fleet,working,cargoCost,review,assign,description,orders,merge,target,victim,patrol,paid,initialize,combatAreas,containsCombat,members,followGoal,canFollow,advanceFollowers});
})();
