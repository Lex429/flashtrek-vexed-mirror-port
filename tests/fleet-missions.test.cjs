const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs'),plain=v=>JSON.parse(JSON.stringify(v));
async function setup(saved){
 const f=await fixture({saved,full:false,economic:true,regional:true,access:true,traffic:true}),w=f.window,s=f.state;
 for(const name of ['shipyard-refits','fleet-missions','ship-looting'])vm.runInContext(fs.readFileSync(`${__dirname}/../html-games/broken-mirror-port/${name}.js`,'utf8'),f.context,{filename:name+'.js'});
 if(!saved){
  Object.assign(s,{latinum:1000,system:1,x:3000,y:-3000,localPrestige:{}});
  const ship=f.ship;Object.assign(ship,{shipType:7,name:'ISS Meridian',playerOwned:true,role:'player-fleet',npcRole:'faction',ownerGovernmentId:16,operatingBase:1,phase:'holding',system:1,x:3000,y:-3000,hull:50,shields:50,cargo:null,credits:400,oreHold:0,fleetOrder:{mode:'hold',system:1,x:3000,y:-3000}});
  delete ship.task;delete ship.localLeg;delete ship.shipEquipment;delete ship.weaponLoadout;w.nativeShipEquipment.ensure(s,ship);w.nativeWeaponLoadout.refit(s,[1,'mining-laser'],{holder:ship});
  const other={...plain(ship),id:9001,name:'ISS Horizon',x:3200,y:-3000};delete other.shipEquipment;delete other.weaponLoadout;w.nativeShipEquipment.ensure(s,other);w.nativeWeaponLoadout.refit(s,[1,'mining-laser'],{holder:other});
  s.civilianTraffic.ships.push(other);w.nativeNpcLives.invalidateMembership(s);
 }
 f.ship=s.civilianTraffic.ships.find(h=>h.playerOwned);f.api=w.nativeFleetMissions;return f;
}
test('bulk assignments are explicit, persist for the selected ships only, and roll back a failed verified save',async()=>{
 const {state:s,window:w,ship,api}=await setup(),ids=s.civilianTraffic.ships.map(h=>h.id),before=plain(s);
 assert.equal(api.assign(s,ids,'protect',2,()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(plain(s),before);
 assert.equal(api.assign(s,[ids[0]],'protect',2,()=>({ok:true})).ok,true);assert.equal(ship.fleetOrder.mode,'protect');assert.equal(ship.fleetOrder.system,2);assert.equal(s.civilianTraffic.ships[1].fleetOrder.mode,'hold');
 const saved=plain(s),f=await setup(saved);assert.equal(f.ship.fleetOrder.mode,'protect');assert.equal(f.ship.fleetOrder.system,2);
 const snapshot=JSON.stringify(s);assert.equal(api.assign(s,ids,'protect','',()=>({ok:true})).ok,false);assert.equal(JSON.stringify(s),snapshot);
 const eq=w.nativeShipEquipment.ensure(s,ship);eq.slots.ability.fill(null);assert.equal(api.review(s,[ship.id],'mine',1).ok,false);
});
test('protection travels to the assigned system, keeps that assignment on arrival, and shares the real defence target owner',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;api.assign(s,[ship.id],'protect',2,()=>({ok:true}));
 for(let i=0;i<10&&!ship.journey;i++)f.step(.2);assert.equal(ship.journey.destination,2);const arrival=ship.journey.arrivalAt;
 w.nativeSimulation.advance(s,arrival-w.nativeSimulation.seconds(s)+.01);for(let i=0;i<5;i++)f.step(.1);assert.equal(ship.system,2);assert.equal(ship.fleetOrder.mode,'protect');
 const enemy={id:9002,name:'Hostile raider',shipType:7,system:2,x:ship.x+200,y:ship.y,heading:0,vx:0,vy:0,hull:50,shields:50,phase:'flight',role:'patrol',npcRole:'faction',ownerGovernmentId:2,retaliationTargetId:'player'};
 s.civilianTraffic.ships.push(enemy);w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);s.fleetCommand.revision++;
 assert.equal(api.target(s,ship).id,enemy.id);assert.equal(w.nativeFactionDefence.engagement(s,ship).id,enemy.id);
});
test('mining uses a claimed asteroid and a paid refinery delivery, credits the command account once, and retains a new order until that job settles',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;
 const rock=w.nativeSolAsteroids.placements.find(r=>r.system===1&&!r.demo);Object.assign(ship,{x:rock.x-160,y:rock.y+40,phase:'holding'});w.nativeNpcLives.invalidateMembership(s);
 const assigned=api.assign(s,[ship.id],'mine',1,()=>({ok:true}));assert.equal(assigned.ok,true,assigned.error);
 for(let i=0;i<20&&ship.task?.kind!=='mining';i++)f.step(.5);assert.equal(ship.task.kind,'mining');const rockId=ship.task.requirements.rockId,taskId=ship.task.id,deadline=ship.nextActionAt;
 assert.equal(api.assign(s,[ship.id],'follow',1,()=>({ok:true})).ok,true);assert.equal(ship.task.id,taskId);assert.equal(ship.nextActionAt,deadline,'Orders must not make a mining deadline run early');
 const initial=s.latinum;
 for(let i=0;i<5000&&!ship.fleetStats?.earnings;i++)f.step(1);
 assert.ok(ship.mined>0);assert.ok(s.minedAsteroids.includes(rockId));assert.ok(ship.fleetStats.earnings>0);assert.equal(s.latinum-initial,ship.fleetStats.earnings);
 const restored=await setup(plain(s)),money=restored.state.latinum;for(let i=0;i<20;i++)restored.step(.1);assert.equal(restored.state.latinum,money,'A completed delivery cannot pay again after reload');
 assert.equal(restored.ship.fleetOrder.mode,'follow');
});
test('mining reserves capacity for mixed materials already stored aboard an owned vessel',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;
 ship.fleetStores={version:1,stacks:{'mineral:tritanium':49}};ship.repairDeuranium=0;
 const rock=w.nativeSolAsteroids.placements.find(r=>r.system===1&&!r.demo);Object.assign(ship,{x:rock.x-160,y:rock.y+40,phase:'holding'});w.nativeNpcLives.invalidateMembership(s);
 assert.ok(api.assign(s,[ship.id],'mine',1,()=>({ok:true})).ok);
 for(let i=0;i<1000&&!ship.mined;i++){f.step(1);assert.ok(w.nativeShipEquipment.cargoUsed(s,ship)<=50);}
 assert.equal(ship.mined,1);assert.equal(ship.fleetStores.stacks['mineral:tritanium'],49);
});

test('Mine needs no destination and relocates from a depleted system to a real reserved asteroid',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;
 await w.nativeSolAsteroids.ready;
 s.minedAsteroids=w.nativeSolAsteroids.forSystem(ship.system).map(r=>r.slotId);
 assert.ok(api.review(s,[ship.id],'mine','').ok);assert.ok(!api.spec('mine').destination);
 assert.ok(api.assign(s,[ship.id],'mine','',()=>({ok:true})).ok);
 for(let i=0;i<20&&ship.task?.kind!=='mining';i++)f.step(.5);
 assert.equal(ship.task.kind,'mining');assert.notEqual(ship.task.requirements.miningSystem,1);
 assert.equal(ship.journey.destination,ship.task.requirements.miningSystem);
 assert.equal(w.nativeNpcLives.initialize(s).reservations['rock:'+ship.task.requirements.rockId].owner,ship.id);
 const restored=await setup(plain(s));assert.equal(restored.ship.task.id,ship.task.id);assert.equal(restored.ship.journey.destination,ship.journey.destination);
});

test('autonomous mining finds a funded remote refinery when local refineries cannot buy',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;
 for(const port of w.nativeSolEconomy.ports)w.nativeNpcLives.market(s,1,port).credits=0;
 assert.ok(api.assign(s,[ship.id],'mine',null,()=>({ok:true})).ok);
 for(let i=0;i<20&&ship.task?.kind!=='mining';i++)f.step(.5);
 assert.equal(ship.task.kind,'mining');assert.equal(ship.task.requirements.miningSystem,1);assert.notEqual(ship.task.destination.system,1);
 const buyer=w.nativeNpcLives.market(s,ship.task.destination.system,ship.task.destination.port);assert.ok(w.nativeNpcLives.availableFunds(buyer)>0);
});

test('a miner sells real ore, buys a better laser from its earnings and continues after reload without paying twice',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;
 const rock=w.nativeSolAsteroids.placements.find(r=>r.system===1&&!r.demo);Object.assign(ship,{x:rock.x-160,y:rock.y+40,phase:'holding'});
 ship.fleetStats={miningEarnings:0,earnings:0};const initial=s.latinum,eq=w.nativeShipEquipment.ensure(s,ship),laser=eq.slots.ability.find(id=>eq.instances[id]?.modelId==='mining-laser');
 let checkpoint;w.nativeSaveStorage={write(value){checkpoint=plain(value);return {ok:true};}};
 assert.ok(api.assign(s,[ship.id],'mine',null,()=>({ok:true})).ok);
 for(let i=0;i<12000&&!ship.fleetStats.upgrades;i++)f.step(1);
 assert.equal(ship.fleetStats.upgrades,1);assert.equal(ship.fleetStats.upgradeSpending,600);
 assert.equal(w.nativeShipEquipment.miningProfile(s,ship).tier,2);assert.ok(ship.shipEquipment.locker.includes(laser));
 assert.ok(ship.mined>0);assert.ok(ship.fleetStats.miningEarnings>=600);assert.equal(s.latinum-initial,ship.fleetStats.earnings-600);
 assert.ok(checkpoint);const settled=checkpoint.civilianTraffic.ships.find(h=>h.id===ship.id);assert.ok(Number.isFinite(settled.task.deliveredAt));
 const restored=await setup(checkpoint),money=restored.state.latinum,oldTask=restored.ship.task.id;
 for(let i=0;i<10;i++)restored.step(.1);
 assert.equal(restored.state.latinum,money);assert.equal(restored.ship.fleetStats.upgrades,1);
 for(let i=0;i<30&&(restored.ship.task?.id===oldTask||restored.ship.task?.kind!=='mining'||restored.ship.task.status!=='active');i++)restored.step(.5);
 assert.equal(restored.ship.task.kind,'mining');assert.equal(restored.ship.task.status,'active');
});

test('automatic refits require a real settled mining berth, use only earned funds, and roll back failed saves',async()=>{
 const {state:s,window:w,ship}=await setup(),api=w.nativeShipyardRefits;
 ship.fleetOrder={mode:'mine',system:1};ship.fleetStats={miningEarnings:599};s.latinum=100000;
 const berth=w.nativePortDocking.request(s,ship,1,3);assert.equal(berth.kind,'berth');Object.assign(ship,{x:berth.x,y:berth.y,port:3});
 ship.task={kind:'mining',status:'active',deliveredAt:w.nativeSimulation.seconds(s)};
 let before=plain(s);assert.equal(api.upgradeMiner(s,ship,()=>({ok:true})).ok,false);assert.deepEqual(plain(s),before);
 ship.fleetStats.miningEarnings=600;ship.x+=10;before=plain(s);assert.equal(api.upgradeMiner(s,ship,()=>({ok:true})).ok,false);assert.deepEqual(plain(s),before);ship.x-=10;
 before=plain(s);assert.equal(api.upgradeMiner(s,ship,()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(plain(s),before);
 const other=plain(s.civilianTraffic.ships[1]),money=s.latinum;
 assert.ok(api.upgradeMiner(s,ship,()=>({ok:true})).ok);assert.equal(s.latinum,money-600);assert.deepEqual(plain(s.civilianTraffic.ships[1]),other);
 before=plain(s);assert.equal(api.upgradeMiner(s,ship,()=>({ok:true})).ok,false);assert.deepEqual(plain(s),before);
});

test('a miner can buy faster engines from its own proceeds without changing the flagship',async()=>{
 const {state:s,window:w,ship}=await setup(),api=w.nativeShipyardRefits,eq=w.nativeShipEquipment.ensure(s,ship);
 ship.fleetOrder={mode:'mine',system:1};ship.fleetStats={miningEarnings:2500};s.latinum=3000;
 const berth=w.nativePortDocking.request(s,ship,1,3);Object.assign(ship,{x:berth.x,y:berth.y,port:3});ship.task={kind:'mining',status:'active',deliveredAt:0};
 assert.ok(w.nativeShipEquipment.grant(s,'mining-laser-quantum',{holder:ship,location:'slot',slot:eq.slots.ability.findIndex(id=>eq.instances[id]?.modelId==='mining-laser')}).ok);
 const speed=w.nativeShipDefinitions.movementFor(s,ship).maxSpeed,player=JSON.stringify(s.shipEquipment);
 assert.ok(api.upgradeMiner(s,ship,()=>({ok:true})).ok);assert.equal(ship.fleetStats.upgradeSpending,2500);assert.ok(w.nativeShipDefinitions.movementFor(s,ship).maxSpeed>speed);assert.equal(JSON.stringify(s.shipEquipment),player);
});

test('a raid transfers finite cargo and money only within transporter range, respects hold capacity and rolls back failure',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;
 const victim={id:9002,name:'Cargo carrier',shipType:7,system:1,x:ship.x+100,y:ship.y,heading:0,hull:8,shields:0,phase:'disabled',credits:350,cargo:{good:0,tons:80,owner:9002,toSystem:1,toPort:3},ownerGovernmentId:2,role:'trader'};
 s.civilianTraffic.ships.push(victim);w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);
 w.nativeNpcLives.initialize(s);const target=w.nativeShipSystems.resolve(s,victim.id,1),old=plain(s);
 assert.equal(w.nativeShipLoot.raid(s,ship,target,{commit:()=>({ok:false,error:'Disk full'})}).ok,false);assert.deepEqual(plain(s),old);
 victim.x+=1000;assert.equal(w.nativeShipLoot.raid(s,ship,w.nativeShipDefinitions.describe(s,victim,{category:'civilian'})).ok,false);victim.x-=1000;
 api.assign(s,[ship.id],'raid',1,()=>({ok:true}));const before=s.latinum;api.orders(s);
 assert.equal(api.victim(s,ship).id,victim.id);const result=w.nativeShipLoot.raid(s,ship,target);assert.equal(result.ok,true);assert.equal(result.credits,350);assert.equal(s.latinum-before,350);
 assert.equal(result.tons,50);assert.equal(ship.cargo.tons,50);assert.equal(victim.cargo.tons,30);assert.equal(victim.credits,0);
 const again=w.nativeShipLoot.raid(s,ship,target);assert.equal(again.tons,0);assert.equal(again.credits,0);assert.equal(s.latinum-before,350);
});
for(const mode of ['protect','raid'])test(`${mode} orders initiate real combat through the existing owner${mode==='raid'?' and transport the disabled victim’s goods':''}`,async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f;Object.assign(s,{x:2700,y:-3200});Object.assign(ship,{x:3000,y:-3000,heading:0});Object.assign(api.fleet(s)[1],{x:2600,y:-3400});
 const enemy={id:9002,name:'Cargo carrier',shipType:7,system:1,x:3200,y:-3000,heading:Math.PI,vx:0,vy:0,hull:14,shields:0,phase:'flight',credits:350,cargo:{good:0,tons:3,owner:9002,toSystem:1,toPort:3},ownerGovernmentId:2,role:'trader',...(mode==='protect'?{retaliationTargetId:ship.id}: {})};
 s.civilianTraffic.ships.push(enemy);w.nativeNpcLives.invalidateMembership(s);w.nativeNpcLives.initialize(s);w.nativeShipSystems.invalidateShips(s);
 assert.equal(api.assign(s,[ship.id],mode,1,()=>({ok:true})).ok,true);
 const initial=s.latinum;for(let i=0;i<60*60&&(mode==='raid'?!ship.fleetStats?.raided:enemy.hull>=14);i++)f.step(1/60);
 assert.ok(enemy.hull<14,'A command must cause actual shared weapon damage');
 if(mode==='raid'){assert.equal(enemy.phase,'disabled');assert.ok(ship.fleetStats.raided>0);assert.ok(s.latinum>initial);assert.equal(enemy.credits,0);}
});
test('pirating local civilian shipping creates a real alert against the raider and charges the command account’s reputation',async()=>{
 const f=await setup(),{state:s,window:w,ship,api}=f,government=w.nativeFactionDefence.government(s,1);
 Object.assign(s,{x:0,y:0});s.localPrestige[1]=100;w.nativeManualFlight.initializeRegion(s);
 Object.assign(ship,{x:400,y:200,ownerGovernmentId:government});
 const trader={id:9002,name:'Local merchant',shipType:7,system:1,x:ship.x+200,y:ship.y,heading:0,hull:50,shields:50,phase:'flight',credits:350,ownerGovernmentId:government,role:'trader'};
 const guard={id:9003,name:'Local patrol',shipType:7,system:1,x:ship.x+250,y:ship.y,heading:0,hull:50,shields:50,phase:'flight',ownerGovernmentId:government,npcRole:'faction',role:'patrol'};
 s.civilianTraffic.ships.push(trader,guard);w.nativeNpcLives.invalidateMembership(s);w.nativeNpcLives.initialize(s);w.nativeShipSystems.invalidateShips(s);
 api.assign(s,[ship.id],'raid',1,()=>({ok:true}));api.orders(s);assert.equal(ship.fleetOrder.targetId,trader.id);
 assert.equal(w.nativeFactionDefence.friendly(s,trader,{sourceId:ship.id,sourceGovernmentId:government}),false);
 const prestige=s.localPrestige[1]||0,result=w.nativeFactionDefence.hit(s,trader,{sourceId:ship.id,sourceGovernmentId:government,weaponEventId:98765});
 assert.ok(result,JSON.stringify({government,region:w.nativeFactionDefence.region(s,trader),pose:w.nativeNpcLives.pose(s,trader),owner:trader.ownerGovernmentId,attacker:ship.id,alerts:s.factionDefence}));
 assert.equal(s.localPrestige[1],prestige-5);assert.ok(s.factionDefence.systems[1].aggressors.some(v=>v.id===ship.id));
 assert.equal(w.nativeFactionDefence.friendly(s,guard,{sourceId:ship.id,sourceGovernmentId:government}),false);
 assert.equal(w.nativeFactionDefence.target(s,guard).id,ship.id);
 api.assign(s,[ship.id],'follow',null,()=>({ok:true}));
 assert.equal(w.nativeFactionDefence.friendly(s,guard,{sourceId:ship.id,sourceGovernmentId:government}),false,'Changing the job cannot erase a real crime');
 assert.equal(w.nativeFactionDefence.target(s,guard).id,ship.id);
});
