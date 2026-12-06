const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
for(const mode of ['follow','raid','protect','mine'])test(`ambient activity cannot postpone an owned ${mode} command while its scheduled action is backlogged`,async()=>{
 const f=await fixture({full:false,economic:false,regional:true,access:true,population:true,corridors:true,traffic:true}),{state:s,window:w,ship:h,lives}=f;
 vm.runInContext(fs.readFileSync(`${__dirname}/../html-games/broken-mirror-port/fleet-missions.js`,'utf8'),f.context);
 lives.interrupt(s,h,'Prepare an owned fleet ship');Object.assign(h,{playerOwned:true,role:'player-fleet',phase:'holding',system:1,x:250,y:-60,cargo:null,oreHold:0});
 for(const key of ['task','localLeg','journey','navigationRequest','dockingMove','dockIntent'])delete h[key];
 w.nativeWeaponLoadout.refit(s,[1,'mining-laser'],{holder:h});lives.invalidateMembership(s);lives.initialize(s);
 const a=w.nativeManualFlight.planetPosition(1),b=w.nativeManualFlight.planetPosition(2),length=Math.hypot(b.x-a.x,b.y-a.y);Object.assign(s,{system:1,x:a.x,y:a.y,landed:false,vx:(b.x-a.x)/length*160,vy:(b.y-a.y)/length*160,speed:160});lives.observeCourse(s,1,2);
 assert.equal(w.nativeFleetMissions.assign(s,[h.id],mode,1,()=>({ok:true})).ok,true);
 const life=lives.initialize(s),budget=life.config.eventBudget,deadline=h.nextActionAt,token=h.lifeScheduleToken;life.config.eventBudget=0;
 for(let i=0;i<80;i++){w.nativeSimulationFrame.begin(s);f.step(.1);w.nativeSimulationFrame.end(s);}
 assert.ok(lives.activity(s).passes>=3,'The real ambient planner must have run repeatedly');
 assert.equal(h.nextActionAt,deadline,'An ambient offer must not move an explicit fleet deadline');assert.equal(h.lifeScheduleToken,token);assert.equal(h.activityOfferUntil,undefined);
 life.config.eventBudget=budget;
 for(let i=0;i<120&&!h.task;i++){w.nativeSimulationFrame.begin(s);f.step(.1);w.nativeSimulationFrame.end(s);}
 assert.ok(h.task,'The queued command must actually start once scheduling resumes');assert.equal(h.fleetOrder.mode,mode);
});
test('an already due mining step survives a warp backlog without advancing its funded deadline early',async()=>{
 const f=await fixture({full:false,economic:true,regional:true,access:true,traffic:true}),{state:s,window:w,ship:h,lives}=f;
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/fleet-missions.js','utf8'),f.context);
 Object.assign(h,{playerOwned:true,role:'player-fleet',shipType:7,hull:50,shields:50,system:1,phase:'holding',cargo:null,oreHold:0});for(const k of ['task','localLeg','journey','shipEquipment','weaponLoadout'])delete h[k];
 w.nativeShipEquipment.ensure(s,h);w.nativeWeaponLoadout.refit(s,[1,'mining-laser'],{holder:h});const rock=w.nativeSolAsteroids.placements.find(r=>r.system===1&&!r.demo);h.x=rock.x-160;h.y=rock.y+40;
 lives.invalidateMembership(s);assert.ok(w.nativeFleetMissions.assign(s,[h.id],'mine',1,()=>({ok:true})).ok);
 for(let i=0;i<600&&h.task?.phase!=='mining';i++)f.step(.1);assert.equal(h.task.phase,'mining');
 const deadline=h.nextActionAt,taskId=h.task.id;
 const trader={id:3000,shipType:7,system:1,phase:'flight',hull:50,shields:50,x:h.x+150,y:h.y,ownerGovernmentId:2,role:'trader',credits:350,lifeVersion:1,scriptedDemo:'Queued raid target',nextActionAt:0,lifeScheduleToken:1};
 s.civilianTraffic.ships.push(trader);lives.invalidateMembership(s);assert.ok(w.nativeFleetMissions.assign(s,[h.id],'raid',1,()=>({ok:true})).ok);
 assert.equal(w.nativeFleetMissions.orders(s).has(String(h.id)),false,'A queued raid must not interrupt already funded mining');
 const ordinary=Array.from({length:40},(_,i)=>({id:2000+i,shipType:7,system:1,phase:'holding',hull:50,shields:50,x:3000+i*100,y:-3000,lifeVersion:1,scriptedDemo:'Warp calendar backlog',nextActionAt:0,lifeScheduleToken:1}));
 s.civilianTraffic.ships.push(...ordinary);lives.invalidateMembership(s);lives.initialize(s).config.eventBudget=2;
 const tick=()=>{w.nativeSimulationFrame.begin(s);try{f.step(.01);}finally{w.nativeSimulationFrame.end(s);}};
 tick();assert.equal(h.nextActionAt,deadline);assert.equal(h.task.phase,'mining','A future funded mining step must not execute early');
 w.nativeSimulation.advance(s,deadline-w.nativeSimulation.seconds(s)+.01);tick();
 assert.equal(h.task.id,taskId);assert.notEqual(h.task.phase,'mining','A due owned job must not be stranded behind old ordinary events');assert.ok(ordinary.some(v=>v.nextActionAt>w.nativeSimulation.seconds(s)),'Ordinary crews keep their share of the budget');
});

test('Fleet status distinguishes a queued order and an interception from actual following or firing',async()=>{
 const f=await fixture({full:false,economic:false}),{state:s,window:w,ship:h}=f;
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/fleet-missions.js','utf8'),f.context);
 Object.assign(h,{playerOwned:true,phase:'holding',hull:50,system:1});delete h.task;h.fleetOrder={mode:'follow',system:1};
 assert.match(w.nativeFleetMissions.description(s,h),/queued/i);
 h.task={kind:'player-fleet',status:'active',phase:'fleet-hold'};Object.assign(s,{x:10000,y:10000});assert.match(w.nativeFleetMissions.description(s,h),/queued/i,'An old Hold task cannot masquerade as a working Follow order');
 s.system=2;assert.match(w.nativeFleetMissions.description(s,h),/Waiting.*Orion/);
 h.fleetOrder={mode:'raid',system:1};h.task={kind:'player-fleet',status:'active',phase:'fleet-hold'};h.factionResponse={targetId:9001,system:1};
 assert.match(w.nativeFleetMissions.description(s,h),/Intercepting/);assert.doesNotMatch(w.nativeFleetMissions.description(s,h),/^Engaging/);
});
test('an explicit Follow command departs and arrives despite a warp calendar backlog, without backdating the new journey or starving ordinary work',async()=>{
 const f=await fixture({full:false,economic:false,regional:true,access:true,traffic:true}),{state:s,window:w,ship:h}=f;
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/fleet-missions.js','utf8'),f.context);
 Object.assign(h,{playerOwned:true,role:'player-fleet',system:1,phase:'holding',cargo:null,oreHold:0});for(const key of ['task','localLeg','journey'])delete h[key];
 const ordinary=Array.from({length:30},(_,i)=>({...JSON.parse(JSON.stringify(h)),id:2000+i,playerOwned:false,scriptedDemo:'Calendar backlog',nextActionAt:0,lifeScheduleToken:1}));s.civilianTraffic.ships.push(...ordinary);w.nativeNpcLives.invalidateMembership(s);
 assert.equal(w.nativeFleetMissions.assign(s,[h.id],'follow',null,()=>({ok:true})).ok,true);w.nativeNpcLives.initialize(s).config.eventBudget=2;
 Object.assign(s,{system:2,x:0,y:0,landed:false});w.nativeSimulation.advance(s,1000);
 const tick=()=>{w.nativeSimulationFrame.begin(s);f.step(.1);w.nativeSimulationFrame.end(s);};tick();
 assert.equal(h.journey?.destination,2,'A player command must not wait behind the entire old calendar');
 assert.equal(h.journey.departedAt,w.nativeSimulation.seconds(s));assert.ok(h.journey.arrivalAt>w.nativeSimulation.seconds(s));
 assert.ok(ordinary.some(e=>e.nextActionAt>w.nativeSimulation.seconds(s)),'Ordinary jobs must retain part of the shared budget');
 w.nativeSimulation.advance(s,h.journey.arrivalAt-w.nativeSimulation.seconds(s)+.01);tick();assert.equal(h.system,2,'The same bounded priority must admit the real arrival');
});
