/* Saved Dev-only practice rocks. All queries, mining and physics keep their owners. */
(() => {
 'use strict';
 const types=Object.freeze(['iridium','void-crystal','aetherium','stellarium']);
 function equip(state){
  if(!state?.devMode)return {ok:false};
  const config=state.devMiningDemo||={version:1};
  if(config.loadoutVersion===1)return {ok:true,changed:false};
  const equipment=window.nativeShipEquipment,eq=equipment.ensure(state);
  if(!eq.slots.ability.length)return {ok:false,error:'This hull has no mining / ability bay.'};
  let id=eq.slots.ability.find(id=>eq.instances[id]?.modelId==='mining-laser-quantum');
  if(!id){
   id=eq.locker.find(id=>eq.instances[id]?.modelId==='mining-laser-quantum');
   if(!id){const granted=equipment.grant(state,'mining-laser-quantum');if(!granted.ok)return granted;id=granted.instance.id;}
   const fitted=equipment.move(state,{category:'ability',fromType:'locker',fromIndex:eq.locker.indexOf(id),toType:'slot',toIndex:0});if(!fitted.ok)return fitted;
  }
  config.loadoutVersion=1;return {ok:true,changed:true};
 }
 function activate(state){
  return window.nativeSolAsteroids.setDevSamples(state);
 }
 function start(state){
  if(!state?.devMode)return {ok:false};
  const loadout=equip(state);if(!loadout.ok)return loadout;
  const config=state.devMiningDemo;
  const rocks=window.nativeSolAsteroids;
  if(!rocks.placements.length)return {ok:false,pending:true};
  if(config.samples?.length===4){rocks.setDevSamples(state);return {ok:true,created:false,samples:config.samples};}
  const origin=state.system===1?window.vexedSolFlight.shipPosition(state):{x:state.x,y:state.y},motion=window.nativeShipMotion,samples=[];
  const view=window.nativeView?.measure(),limitX=Math.max(90,(view?.w||600)/2-45),limitY=Math.max(90,(view?.h||450)/2-70);
  for(const [index,oreType] of types.entries()){
   let point=null;
   for(const radius of [150,180,120,90,200,240,270,300,330]){
    for(let step=0;step<32;step++){
     const angle=-Math.PI*3/4+index*Math.PI/2+(step%2?-1:1)*Math.ceil(step/2)*Math.PI/16;
     const candidate={x:origin.x+Math.cos(angle)*radius,y:origin.y+Math.sin(angle)*radius};
     if(Math.abs(candidate.x-origin.x)>limitX||Math.abs(candidate.y-origin.y)>limitY)continue;
     if(samples.some(rock=>Math.hypot(rock.x-candidate.x,rock.y-candidate.y)<110))continue;
     const obstacles=motion.navigationObstacles(state,state.system,candidate,candidate,55);
     if(!motion.clearSegment(candidate,candidate,obstacles,55))continue;
     const ships=window.nativeShipSystems.query(state,{system:state.system,minX:candidate.x-55,minY:candidate.y-55,maxX:candidate.x+55,maxY:candidate.y+55,predictSeconds:3,categories:['player','civilian','tug']}).bystanders;
     if(ships.some(ship=>Math.hypot(ship.x-candidate.x,ship.y-candidate.y)<motion.shipRadius(ship)+55||!motion.clearSegment(ship,{x:ship.x+(ship.vx||0)*3,y:ship.y+(ship.vy||0)*3},[{...candidate,radius:55}],motion.shipRadius(ship))))continue;
     point=candidate;break;
    }
    if(point)break;
   }
   if(!point)return {ok:false,error:'No clear space for the Dev mining samples.'};
   samples.push({...point,slotId:state.system*100000+98000+index,oreType,system:state.system,region:'Dev mining samples',size:58,angle:index*.7});
  }
  Object.assign(config,{version:1,system:state.system,origin:{...origin},samples});
  rocks.setDevSamples(state);return {ok:true,created:true,samples,message:'Quantum mining laser equipped. Four rare ore samples nearby: select an asteroid and press Ctrl to mine.'};
 }
 window.nativeDevMiningDemo=Object.freeze({types,equip,activate,start});
})();
