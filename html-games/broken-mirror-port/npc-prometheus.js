/* NPC MVAM intent. Section flight, equipment, damage and effects stay shared. */
(()=>{
 'use strict';
 const groups=new WeakMap(),ready=new WeakSet(),loading=new WeakSet(),PARENT=37;
 const time=s=>window.nativeSimulation.seconds(s),living=e=>e&&e.hull>0&&e.phase!=='destroyed';
 const active=e=>Number(e?.shipType)===PARENT&&e.prometheus?.version===1&&e.prometheus.mode!=='joined';
 const describe=(s,e)=>window.nativeShipDefinitions.describe(s,e,{category:e.prometheusSection?'prometheus':'civilian'});
 function tracked(s){
  const ships=s.civilianTraffic?.ships||[],old=groups.get(s);
  if(old?.source===ships&&old.count===ships.length)return old.set;
  const value={source:ships,count:ships.length,set:new Set(ships.filter(active))};groups.set(s,value);return value.set;
 }
 function owner(s,section){return section?.carrier?.category==='civilian'?window.nativeNpcLives?.find(s,section.carrier.id):null;}
 function sourceOwner(id){
  const match=/^prometheus:npc:([^:]+):(top|middle|bottom)$/.exec(String(id));if(!match)return null;
  const value=decodeURIComponent(match[1]);return /^\d+$/.test(value)?Number(value):value;
 }
 function descriptors(s,system){
  const out=[];for(const carrier of tracked(s))if(active(carrier)&&!window.nativeDevTraffic?.excludes(s,carrier,'civilian'))for(const e of carrier.prometheus.sections)if(living(e)&&(system==null||e.system===system))out.push(describe(s,e));return out;
 }
 function target(s,carrier){
  let id=carrier.retaliationTargetId??carrier.factionResponse?.targetId;
  if(id==null&&carrier.disputeId){const d=s.civilianTraffic.disputes.find(v=>v.id===carrier.disputeId);if(d)id=d.a===carrier.id?d.b:d.a;}
  if(id==null)return null;
  const d=window.nativeShipSystems.resolve(s,id,carrier.system);
  const lethal=d?.id==='player'&&window.nativeFactionDefence?.isFaction(carrier);
  if(!d||!living(d.entity)||d.entity.phase==='disabled'&&!lethal||d.rockId!=null||d.category==='repair-drone'||window.nativeWeaponRules.sameOwner(describe(s,carrier),d))return null;
  if(window.nativeShipDetail&&!window.nativeShipDetail.isDetailed(s,d))return null;
  return d;
 }
 function warm(s){
  if(ready.has(s))return true;if(loading.has(s))return false;
  loading.add(s);window.nativePrometheus.preload(s).then(()=>ready.add(s)).catch(()=>{}).finally(()=>loading.delete(s));return false;
 }
 function nearPlayer(s,h){
  if(s.landed||h.system!==s.system)return false;
  const a=window.nativeShipDetail.bounds(s),p=window.nativeNpcLives?.pose(s,h)||h;
  return p.x>=a.minX&&p.x<=a.maxX&&p.y>=a.minY&&p.y<=a.maxY;
 }
 function requestRecall(s,carrier,reason='Combat ended'){
  if(!active(carrier))return false;
  const g=carrier.prometheus;g.resumeWork=reason;g.attackTargetId=null;
  if(g.mode!=='recalling'){
   g.mode='recalling';g.startedAt=time(s);g.dockingVersion=2;delete g.dockingAt;
   for(const e of g.sections){delete e.prometheusReturn;delete e.prometheusCaptureAt;}
  }
  return true;
 }
 function pose(s,carrier,previous){
  const d=describe(s,carrier),clock=time(s),dt=clock-(previous?.at??clock),omega=carrier.motionAngularVelocity||0;
  return {x:d.x,y:d.y,heading:d.heading,vx:d.vx,vy:d.vy,omega,at:clock,
   ax:dt>1e-8?(d.vx-previous.vx)/dt:0,ay:dt>1e-8?(d.vy-previous.vy)/dt:0,alpha:dt>1e-8?(omega-(previous.omega||0))/dt:0};
 }
 function join(s,carrier){
  const reason=carrier.prometheus.resumeWork;window.nativePrometheus.finishJoin(s,carrier);tracked(s).delete(carrier);
  if(!carrier.retaliationId&&!carrier.disputeId)window.nativeNpcLives?.resumeWork(s,carrier,reason||'Multi-vector sections secured');
 }
 function takeCommand(s,carrier){
  if(!active(carrier)||living(carrier))return false;
  const g=carrier.prometheus,next=g.sections.find(living);if(!next)return false;
  const old=window.nativePrometheusDefinitions.part(g.leadType),fallen={id:window.nativePrometheus.sectionId(carrier,old),shipType:old.type,prometheusSection:old.key,
   carrier:{category:'civilian',id:carrier.id},system:carrier.system,x:carrier.x,y:carrier.y,heading:carrier.heading,hull:0,shields:0,phase:'destroyed'};
  g.sections=g.sections.filter(e=>e!==next);g.sections.push(fallen);g.leadType=next.shipType;g.lost=g.sections.filter(e=>!living(e)).length;
  for(const key of ['x','y','previousX','previousY','vx','vy','speed','heading','hull','shields','motionAngularVelocity','motionReverse','motionDrift','motionKick','motionSpin','motionFlow','motionActuation'])carrier[key]=next[key];
  for(const kind of ['engineering','shield']){
   const bank=carrier.shipEquipment,item=bank?.instances[bank.slots[kind][0]],source=next.shipEquipment?.instances[next.shipEquipment.slots[kind][0]];if(item&&source)item.condition=source.condition??100;
  }
  carrier.phase=carrier.retaliationId||carrier.disputeId?'fighting':'holding';
  g.lastLead=pose(s,carrier);g.mode='deployed';g.startedAt=time(s);delete g.dockingAt;
  for(const e of g.sections){delete e.prometheusPilot;delete e.prometheusCombat;delete e.prometheusReturn;delete e.prometheusCaptureAt;}
  window.nativeShipSystems.invalidateShips(s);window.nativeNpcLives?.observeMotion(s,carrier);return true;
 }
 function hit(s,d,amount,impact){
  const carrier=owner(s,d.entity);if(!carrier)return {ok:false,error:'Section carrier unavailable.'};
  const result=window.nativeShipDamage.apply(d,amount,impact);window.nativeShipEffects.hit(s,d,result,impact);
  if(result.amount>0){
   result.reputation=window.nativeFactionDefence?.hit(s,carrier,impact);
   window.nativeCivilianTraffic?.retaliate(s,carrier,window.nativeFactionDefence?.sourceId(impact));
  }
  if(result.destroyed){d.entity.phase='destroyed';window.nativeShipMotion.stop(d.entity);carrier.prometheus.lost=carrier.prometheus.sections.filter(e=>!living(e)).length;window.nativeShipSystems.invalidateShips(s);}
  return result;
 }
 function advance(s,dt){
  if(!(dt>0)||window.nativeSimulation.blocked())return;
  const set=tracked(s),members=window.nativeFleetMissions?.members(s)||window.nativeNpcLives?.members(s)||s.civilianTraffic?.ships||[];
  if([...set].some(h=>!window.nativeDevTraffic?.excludes(s,h,'civilian')&&nearPlayer(s,h)))warm(s);
  for(const carrier of members){
   if(window.nativeDevTraffic?.excludes(s,carrier,'civilian'))continue;
   if(carrier.prometheus?.assembly&&carrier.hull!==carrier.prometheus.assembly.lastHull)window.nativePrometheus.repairProgress(carrier,carrier.prometheus.assembly.lastHull,false);
   if(Number(carrier.shipType)!==PARENT||active(carrier)||!living(carrier)||carrier.journey||['disabled','warp','arriving','docked'].includes(carrier.phase))continue;
   const g=carrier.prometheus;if(g?.assembly||time(s)<(g?.cooldownUntil||0))continue;
   const victim=target(s,carrier);if(!victim||carrier.hull<=window.nativeShipDefinitions.forEntity(s,carrier).hull*.25||nearPlayer(s,carrier)&&!warm(s))continue;
   window.nativeNpcLives?.suspendCombat(s,carrier,'Multi-vector assault');
   const d=describe(s,carrier);carrier.vx=d.vx;carrier.vy=d.vy;
   set.add(carrier);window.nativePrometheus.createGroup(s,carrier,victim);
  }
  for(const carrier of [...set]){
   if(window.nativeDevTraffic?.excludes(s,carrier,'civilian'))continue;
   if(!active(carrier)){set.delete(carrier);continue;}
   const g=carrier.prometheus;if(!living(carrier)&&!takeCommand(s,carrier)){set.delete(carrier);continue;}
   if(!g.sections.some(living)){join(s,carrier);continue;}
   const victim=target(s,carrier);if(!victim)requestRecall(s,carrier);
   if(g.mode==='recalling'&&!carrier.retaliationId&&!carrier.disputeId)window.nativeShipSystems.move(s,carrier,'civilian',{speed:0,brake:true},undefined,dt);
   const current=pose(s,carrier,g.lastLead),from=g.lastLead||current;
   g.attackTargetId=g.mode==='deployed'?victim?.id??null:null;
   const result=window.nativePrometheus.stepSections(s,carrier,dt,current,from,g.mode==='deployed'?victim:null);g.lastLead=current;
   window.nativePrometheusEffects?.advance(s,[describe(s,carrier),...g.sections.filter(living).map(e=>describe(s,e))],carrier);
   if(g.mode==='separating'&&time(s)-g.startedAt>=3.65&&result.released){g.mode='deployed';g.startedAt=time(s);}
   if(g.mode==='recalling'&&result.docked)join(s,carrier);
  }
 }
 function ignoreContact(s,a,b){
  const carrier=owner(s,a?.entity)||owner(s,b?.entity);if(!active(carrier))return false;
  const g=carrier.prometheus,own=d=>d.entity===carrier||owner(s,d.entity)===carrier,captured=d=>d.entity===carrier||d.entity.prometheusReturn==='capture';
  return own(a)&&own(b)&&(g.mode==='separating'||g.mode==='recalling'&&g.dockingAt!=null&&captured(a)&&captured(b));
 }
 function paint(ctx,s,carrier,lead,view,selected){
  const g=carrier.prometheus;if(!g)return false;
  if(g.mode==='joined'){
   if(g.assembly){window.nativePrometheus.paintAssembly(ctx,s,view,lead,carrier);return true;}return false;
  }
  const escorts=g.sections.filter(living).map(e=>describe(s,e));
  window.nativePrometheusEffects?.paint(ctx,s,lead,escorts,view,'under',carrier);
  for(const key of ['bottom','middle','top']){
   const part=window.nativePrometheusDefinitions.parts.find(p=>p.key===key),d=part.type===g.leadType?lead:escorts.find(v=>v.shipType===part.type);
   if(d)window.nativeShipEffects.paintShip(ctx,d,view);
  }
  window.nativePrometheusEffects?.paint(ctx,s,lead,escorts,view,'over',carrier);
  const locked=escorts.find(d=>String(d.id)===String(selected));
  if(locked){
   window.nativeShipSpriteCache?.flush?.(ctx);const d=locked.definition,z=view.zoom||1;
   window.nativeAsteroidCombat?.drawTargetFrame(ctx,{name:locked.entity.name,kind:'PROMETHEUS SECTION',size:Math.hypot(locked.dimensions.width,locked.dimensions.height)/Math.SQRT2,color:'#ffd66e',hull:locked.hull/Math.max(1,d.hull),shield:locked.shields/Math.max(1,d.shields)},view.cx+(locked.x-view.ship.x)*z,view.cy+(locked.y-view.ship.y)*z,z,view.cx);
  }
  return true;
 }
 function paintDetached(ctx,s,view,painted,selected){
  for(const carrier of tracked(s))if(active(carrier)&&!window.nativeDevTraffic?.excludes(s,carrier,'civilian')&&carrier.system===s.system&&!painted.has(carrier))paint(ctx,s,carrier,describe(s,carrier),view,selected);
 }
 window.nativeNpcPrometheus=Object.freeze({active,advance,descriptors,sourceOwner,requestRecall,takeCommand,hit,ignoreContact,paint,paintDetached,
  recovering:(s,e)=>['separating','recalling'].includes(owner(s,e)?.prometheus?.mode)});
})();
