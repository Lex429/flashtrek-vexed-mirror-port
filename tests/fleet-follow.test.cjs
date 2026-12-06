const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {fixture}=require('./npc-economy-fixture.cjs');
async function setup(){
 const f=await fixture({full:false,economic:false,regional:true,access:true,traffic:true}),s=f.state,w=f.window,h=f.ship;
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/fleet-missions.js','utf8'),f.context);
 Object.assign(s,{x:4000,y:-3000,landed:false});Object.assign(h,{playerOwned:true,role:'player-fleet',system:1,shipType:7,hull:50,shields:50,x:3000,y:-3000,phase:'holding',cargo:null,oreHold:0});
 delete h.task;delete h.localLeg;delete h.shipEquipment;delete h.weaponLoadout;w.nativeShipEquipment.ensure(s,h);s.solEconomy.freighters=[];
 w.nativeNpcLives.invalidateMembership(s);w.nativeNpcLives.interactive(s,true);
 const step=dt=>{w.nativeSimulationFrame.begin(s);try{f.step(dt);}finally{w.nativeSimulationFrame.end(s);}};
 return {...f,h,step};
}
test('a failed cooperative Follow route keeps retrying and follows physically once the path clears',async()=>{
 const f=await setup(),{state:s,window:w,h,step}=f,m=w.nativeShipMotion,original={navigationObstacles:m.navigationObstacles,clearSegment:m.clearSegment,obstacleSearch:m.obstacleSearch};
 m.navigationObstacles=()=>Array.from({length:13},(_,i)=>({x:3500,y:-3000,r:40+i}));m.clearSegment=()=>false;m.obstacleSearch=function*(){yield;return null;};
 assert.ok(w.nativeFleetMissions.assign(s,[h.id],'follow',null,()=>({ok:true})).ok);
 for(let i=0;i<20;i++)step(.1);
 assert.equal(h.fleetOrder.mode,'follow');assert.ok(h.nextActionAt>=w.nativeSimulation.seconds(s),'A failed path must retain a future scheduled retry');
 Object.assign(m,original);const before={x:h.x,y:h.y};
 for(let i=0;i<240;i++)step(.1);
 assert.ok(Math.hypot(h.x-before.x,h.y-before.y)>20,'The real shared motion owner should move the escort after route recovery');
 const old={x:h.x,y:h.y};s.x+=650;
 for(let i=0;i<200;i++)step(.1);
 assert.ok(Math.hypot(h.x-old.x,h.y-old.y)>100,'Follow must retarget when the flagship moves');
});
test('Follow chooses a clear nearby offset when its ordinary formation position falls inside a planet',async()=>{
 const {state:s,window:w,h,step}=await setup(),body=w.nativeSystemHub.sol.find(b=>b.id===3),sun={x:body.x-220,y:body.y+75},offset=160+(h.id%5)*65,angle=(h.id%8)*Math.PI/4;
 Object.assign(s,{x:sun.x-Math.cos(angle)*offset,y:sun.y-Math.sin(angle)*offset});
 assert.ok(w.nativeFleetMissions.assign(s,[h.id],'follow',null,()=>({ok:true})).ok);
 for(let i=0;i<30&&!h.fleetOrder.followOffset;i++)step(.1);
 const chosen=h.fleetOrder.followOffset;assert.ok(chosen);
 const goal={x:s.x+chosen.x,y:s.y+chosen.y},motion=w.nativeShipMotion,padding=motion.shipRadius(w.nativeShipDefinitions.describe(s,h,{category:'civilian'}))+24,bodies=motion.navigationObstacles(s,1,h,goal,padding);
 assert.ok(motion.clearSegment(goal,goal,bodies,padding));assert.ok(Math.hypot(goal.x-sun.x,goal.y-sun.y)>10);
});
