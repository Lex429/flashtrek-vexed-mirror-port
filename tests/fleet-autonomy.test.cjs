const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const plain=v=>JSON.parse(JSON.stringify(v));
async function setup(saved){
 const f=await fixture({saved,full:false,economic:false,regional:true,access:true,traffic:true,population:true}),{state:s,window:w}=f;
 for(const name of ['fleet-missions','ship-looting'])vm.runInContext(fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8'),f.context);
 if(!saved){
  Object.assign(s,{system:1,x:3000,y:-3000,landed:false,latinum:1000});s.solEconomy.freighters=[];
  const h=f.ship;Object.assign(h,{playerOwned:true,role:'player-fleet',npcRole:'faction',ownerGovernmentId:16,system:2,shipType:7,hull:50,shields:50,x:3000,y:-3000,phase:'holding',cargo:null,oreHold:0});
  for(const k of ['task','localLeg','journey','shipEquipment','weaponLoadout'])delete h[k];
  w.nativeShipEquipment.ensure(s,h);w.nativeWeaponLoadout.refit(s,[1],{holder:h});w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);
 }
 const step=dt=>{w.nativeSimulationFrame.begin(s);try{f.step(dt);}finally{w.nativeSimulationFrame.end(s);}};
 return {...f,h:s.civilianTraffic.ships.find(h=>h.playerOwned),step};
}
function enemy(f,{system=2,x=3200,hostile=false,guard=false}={}){
 const {state:s,window:w}=f,h={id:9002+(guard?1:0),name:guard?'Patrol':'Carrier',shipType:7,system,x,y:-3000,heading:Math.PI,vx:0,vy:0,hull:14,shields:0,vitalsVersion:2,phase:'flight',credits:350,cargo:guard?null:{good:0,tons:3,owner:9002,toSystem:1,toPort:3},ownerGovernmentId:w.nativeFactionDefence.government(s,system),role:guard?'patrol':'trader',...(guard?{npcRole:'faction'}:{scriptedDemo:'fleet-autonomy'}),...(hostile?{retaliationTargetId:f.h.id}:{})};
 s.civilianTraffic.ships.push(h);w.nativeNpcLives.invalidateMembership(s);w.nativeNpcLives.initialize(s);w.nativeShipSystems.invalidateShips(s);return h;
}
for(const mode of ['raid','protect'])test(`${mode} causes real damage in another system, survives reload and works while the flagship is docked`,async()=>{
 let f=await setup(),{state:s,window:w,h}=f;const victim=enemy(f,{hostile:mode==='protect'});if(mode==='protect')victim.hull=50;const initial=victim.hull;
 assert.equal(w.nativeShipDetail.isDetailed(s,victim),false,'Ordinary remote ships stay asleep before assignment');
 assert.ok(w.nativeFleetMissions.assign(s,[h.id],mode,2,()=>({ok:true})).ok);
 for(let i=0;i<120&&victim.hull===initial;i++)f.step(1/60);
 assert.ok(victim.hull<initial,'Remote fleet must use shared weapons and damage');assert.equal(s.system,1);
 s.landed=true;f=await setup(plain(s));({state:s,window:w,h}=f);const restored=w.nativeNpcLives.find(s,victim.id),money=s.latinum,hullAfterReload=restored.hull;
 for(let i=0;i<5400&&(mode==='raid'?!h.fleetStats?.raided:restored.hull>=hullAfterReload);i++)f.step(1/60);
 if(mode==='raid'){
  assert.equal(restored.phase,'disabled');assert.equal(restored.credits,0);assert.ok(!restored.cargo||restored.cargo.tons===0);assert.equal(h.cargo.tons,3);assert.equal(s.latinum-money,350);
  const loaded=await setup(plain(s)),balance=loaded.state.latinum;for(let i=0;i<60;i++)loaded.step(1/60);assert.equal(loaded.state.latinum,balance,'Reload cannot duplicate loot');
 }else assert.ok(restored.hull<hullAfterReload,'Protection must fire again after reload while the flagship is docked');
 assert.equal(s.system,1);
});
test('remote piracy wakes real defenders while unrelated systems and distant civilians remain asleep',async()=>{
 const f=await setup(),{state:s,window:w,h}=f,victim=enemy(f),guard=enemy(f,{x:3300,guard:true});
 Object.assign(h,{x:400,y:200});Object.assign(victim,{x:600,y:200,hull:50});Object.assign(guard,{x:700,y:200,hull:50,shields:50});w.nativeWeaponLoadout.refit(s,[1],{holder:guard});w.nativeShipSystems.invalidateShips(s);
 w.nativeFleetMissions.assign(s,[h.id],'raid',2,()=>({ok:true}));
 assert.ok(w.nativeShipDetail.isDetailed(s,guard));assert.equal(w.nativeShipDetail.isDetailed(s,{...victim,system:3}),false);assert.equal(w.nativeShipDetail.isDetailed(s,{...victim,x:20000}),false);
 for(let i=0;i<600&&!guard.retaliationId;i++)f.step(1/60);
 assert.ok(s.factionDefence?.systems[2]?.aggressors.some(a=>a.id===h.id),JSON.stringify({h:{x:h.x,y:h.y,phase:h.phase,retaliation:h.retaliationTargetId,order:h.fleetOrder},victim:{x:victim.x,y:victim.y,hull:victim.hull,owner:victim.ownerGovernmentId,region:w.nativeFactionDefence.region(s,victim)},guard:{x:guard.x,y:guard.y,owner:guard.ownerGovernmentId,region:w.nativeFactionDefence.region(s,guard)},defence:s.factionDefence}));assert.equal(guard.retaliationTargetId,h.id);
 const before=h.shields;for(let i=0;i<600&&h.shields>=before;i++)f.step(1/60);assert.ok(h.shields<before,JSON.stringify({message:'Defenders must fire at the raider remotely',h:{hull:h.hull,shields:h.shields,phase:h.phase},guard:{hull:guard.hull,phase:guard.phase,target:guard.retaliationTargetId,weapons:w.nativeWeaponLoadout.equipped(s,guard).map(v=>v.weapon.id)}}));
 w.nativeFleetMissions.assign(s,[h.id],'hold',null,()=>({ok:true}));delete h.retaliationId;w.nativeSimulation.advance(s,.01);
 assert.equal(w.nativeShipDetail.isDetailed(s,victim),false,'Cancelled missions cannot leave permanent active regions');
});
test('legacy saved orders join the fleet index without needing the user to assign them again',async()=>{
 const f=await setup(),{state:s,window:w,h}=f,victim=enemy(f);h.fleetOrder={mode:'raid',system:2};delete s.fleetCommand;
 for(let i=0;i<600&&!h.fleetStats?.raided;i++)f.step(1/60);
 assert.ok(s.fleetCommand.ships.includes(h.id));assert.ok(victim.hull<14);assert.ok(h.fleetStats.raided>0);
});
test('escorts track a moving flagship without braking at stale waypoints and reload into the same formation',async()=>{
 let f=await setup(),{state:s,window:w,h}=f;Object.assign(s,{x:4000,y:-3000,vx:80,vy:0});Object.assign(h,{system:1,x:4000,y:-2710,vx:80,vy:0,speed:80});
 w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);assert.ok(w.nativeFleetMissions.assign(s,[h.id],'follow',null,()=>({ok:true})).ok);
 const samples=[];
 for(let i=0;i<1200;i++){
  s.x+=s.vx/60;s.y+=s.vy/60;f.step(1/60);
  if(i>600){const g=w.nativeFleetMissions.followGoal(s,h);samples.push({speed:Math.hypot(h.vx,h.vy),error:Math.hypot(h.x-g.x,h.y-g.y)});}
 }
 assert.ok(h.fleetFollow);assert.equal(h.localLeg,undefined);assert.ok(Math.min(...samples.map(p=>p.speed))>60,'Escort must not stop at waypoint deadlines');assert.ok(Math.max(...samples.map(p=>p.error))<20,'Feedforward keeps the moving formation');
 f=await setup(plain(s));({state:s,window:w,h}=f);for(let i=0;i<120;i++){s.x+=s.vx/60;f.step(1/60);}assert.ok(h.fleetFollow);const g=w.nativeFleetMissions.followGoal(s,h);assert.ok(Math.hypot(h.x-g.x,h.y-g.y)<20);
 s.vx=0;s.vy=80;for(let i=0;i<900;i++){s.y+=s.vy/60;f.step(1/60);}const turned=w.nativeFleetMissions.followGoal(s,h);assert.ok(Math.hypot(h.x-turned.x,h.y-turned.y)<20,'Escort tracks a change of course');
 s.vy=0;for(let i=0;i<600;i++)f.step(1/60);assert.ok(Math.hypot(h.vx,h.vy)<1,'Escort settles when the flagship stops');
 w.nativeFleetMissions.assign(s,[h.id],'hold',null,()=>({ok:true}));assert.equal(h.fleetFollow,undefined);
});
