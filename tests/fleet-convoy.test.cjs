const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
async function setup({gap=500,point={x:9000,y:-10000},saved,types=[]}={}){
 const f=await fixture({saved,full:false,economic:false,regional:true,access:true,traffic:true,population:true,corridors:true,shipyards:true,orion:true}),{window:w,state:s}=f;
 for(const name of ['sol-flight','fleet-missions'])vm.runInContext(fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8'),f.context);
 if(!saved){
  const earth=w.nativeSystemHub.sol.find(b=>b.id===3);Object.assign(s,{system:1,localBody:3,x:point.x-earth.x,y:point.y-earth.y,vx:0,vy:0,angle:0,landed:false});s.solEconomy.freighters=[];
  s.civilianTraffic.ships=Array.from({length:11},(_,i)=>{
   const h={id:1200+i,name:'Escort '+i,playerOwned:true,role:'player-fleet',ownerGovernmentId:16,shipType:types[i]||7,system:1,x:point.x-gap-(i%4)*180,y:point.y+(Math.floor(i/4)-1)*180,heading:0,hull:50,shields:50,phase:'holding',lifeVersion:1,nextActionAt:0,credits:0,cargo:null,oreHold:0};w.nativeShipEquipment.ensure(s,h);const d=w.nativeShipDefinitions.forEntity(s,h);h.hull=d.hull;h.shields=d.shields;return h;
  });
  w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidate(s);w.nativeNpcLives.initialize(s);w.nativeFleetMissions.assign(s,s.civilianTraffic.ships.map(h=>h.id),'follow',null,()=>({ok:true}));
 }
 w.nativeNpcLives.interactive(s,true);
 const step=velocity=>{w.nativeSimulationFrame.begin(s);try{f.step(1/60);if(velocity)w.nativeShipSystems.move(s,s,'player',{velocity},undefined,1/60);}finally{w.nativeSimulationFrame.end(s);}};
 const ships=s.civilianTraffic.ships.filter(h=>h.playerOwned),error=h=>{const g=w.nativeFleetMissions.followGoal(s,h);return Math.hypot(h.x-g.x,h.y-g.y);};
 return {...f,step,ships,error};
}
test('all eleven escorts depart promptly, keep moving through a turn and settle without collision damage',async()=>{
 const {window:w,state:s,step,ships,error}=await setup(),before=ships.map(h=>({x:h.x,y:h.y,hull:h.hull}));
 for(let i=0;i<2400;i++){
  const t=i/60;step(t<20?{x:320,y:0}:t<30?{x:0,y:-320}:{x:0,y:0});
  if(i>120)assert.ok(ships.every(h=>Math.hypot(h.vx,h.vy)<=40||h.vx*Math.cos(h.heading)+h.vy*Math.sin(h.heading)>=-10),'Moving escorts face their own course');
  if(i===59)assert.ok(ships.every((h,j)=>Math.hypot(h.x-before[j].x,h.y-before[j].y)>20),'Every ship responds in the first simulated second');
  if(i===1199||i===1799)assert.ok(Math.max(...ships.map(error))<80,'The complete group must follow the moving flagship');
 }
 assert.ok(ships.every(h=>h.fleetFollow));assert.ok(Math.max(...ships.map(error))<10);assert.ok(ships.every((h,i)=>h.hull===before[i].hull&&w.nativeShipDefinitions.forEntity(s,h).engineCondition===100),'Escorts must not ram one another into engine failure');
 const restored=await setup({saved:JSON.parse(JSON.stringify(s))});for(let i=0;i<60;i++)restored.step();assert.ok(Math.max(...restored.ships.map(restored.error))<10);
});
test('eleven distant escorts pursue immediately outside the player buffer without waking unrelated space',async()=>{
 const f=await setup({gap:4000,point:{x:40000,y:-40000}}),{state:s,window:w,ships,step}=f,before=ships.map(h=>h.x);
 for(let i=0;i<120;i++)step({x:180,y:0});
 assert.ok(ships.every((h,i)=>h.x-before[i]>100&&(h.fleetFollow||h.localLeg)),JSON.stringify(ships.map((h,i)=>({id:h.id,moved:h.x-before[i],phase:h.task?.phase,follow:h.fleetFollow,detailed:w.nativeShipDetail.isDetailed(s,h),next:h.nextActionAt}))));
 assert.ok(ships.every(h=>w.nativeShipDetail.isDetailed(s,h)));assert.equal(w.nativeShipDetail.isDetailed(s,{system:1,x:0,y:0,hull:50,phase:'flight'}),false);
});
test('a mixed eleven-ship formation spaces actual hulls and follows at their fitted engine limits',async()=>{
 const {state:s,window:w,ships,step,error}=await setup({types:[7,4,6,58,35,37,8,10,18,23,52]});step();
 // Begin in formed positions to isolate sustained formation flight from berth departure.
 for(const h of ships){const p=w.nativeFleetMissions.followGoal(s,h);h.x=p.x;h.y=p.y;h.vx=0;h.vy=0;delete h.localLeg;}w.nativeShipSystems.invalidateShips(s);
 for(let i=0;i<1200;i++)step(i<600?{x:240,y:0}:{x:0,y:-240});
 // A hull already at its engine limit needs spare closing speed after turning.
 for(let i=0;i<360;i++)step({x:0,y:-180});
 for(let i=0;i<600&&Math.max(...ships.map(error))>=100;i++)step({x:0,y:0});
 assert.ok(Math.max(...ships.map(error))<100,JSON.stringify(ships.map(h=>({type:h.shipType,error:error(h),heading:h.heading,speed:h.speed,phase:h.task?.phase}))));assert.ok(ships.every(h=>w.nativeShipDefinitions.forEntity(s,h).engineCondition===100));
 assert.ok(ships.every(h=>Math.hypot(h.vx,h.vy)<=w.nativeShipDefinitions.movementFor(s,h,{category:'civilian'}).maxSpeed+.001));
});
test('traffic rerouting preserves the next follower update instead of postponing it until route arrival',async()=>{
 const {state:s,window:w,ships,step}=await setup();step();const h=ships[0],at=w.nativeSimulation.seconds(s),profile=w.nativeShipDefinitions.movementFor(s,h,{category:'civilian'});
 h.localLeg=w.nativeShipMotion.planLeg(h,{x:h.x+6000,y:h.y},profile,at);h.nextActionAt=at+.2;
 assert.ok(w.nativeNpcLives.reroute(s,h,w.nativeShipMotion.pilotLeg(h,h.localLeg,profile,at)));assert.ok(h.nextActionAt<=at+.2,'A promoted or adjusted traffic route cannot defer a moving flagship update');
});
test('continuous flight across a system boundary rebases all escorts without a warp or a position jump',async()=>{
 const f=await setup(),{state:s,window:w,ships,step}=f;for(let i=0;i<20;i++)step();
 const origin=w.nativeManualFlight.anchor(2),earth=w.nativeSystemHub.sol.find(b=>b.id===3);s.x=origin.x+1000-earth.x;s.y=origin.y-1000-earth.y;
 for(const [i,h]of ships.entries()){h.x=origin.x+500-i*120;h.y=origin.y-1000;h.vx=150;h.vy=20;h.speed=Math.hypot(h.vx,h.vy);delete h.localLeg;}
 w.nativeShipSystems.invalidateShips(s);const absolute=ships.map(h=>w.nativeNpcLives.galaxyPosition(s,h));
 w.nativeManualFlight.advanceRegion(s);assert.equal(s.system,2);assert.ok(ships.every(h=>h.system===2&&!h.journey));
 for(const [i,h]of ships.entries()){const p=w.nativeNpcLives.galaxyPosition(s,h);assert.ok(Math.hypot(p.x-absolute[i].x,p.y-absolute[i].y)<1e-6);assert.equal(h.vx,150);assert.equal(h.vy,20);}
});
