const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
async function setup(saved){
 const f=await fixture({full:true,economic:false,repairs:true,regional:true,access:true,traffic:true,population:true,corridors:true,federation:true,factions:true,orion:true,saved});
 for(const name of ['fleet-missions','dev-repair-demo','dev-loot-demo','dev-fleet','dev-scenario-cleanup'])vm.runInContext(fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8'),f.context);
 if(!saved)Object.assign(f.state,{devMode:true,deuranium:1000,system:1,x:9000,y:-10000,landed:false});
 return f;
}
const belongings=s=>JSON.stringify(s.civilianTraffic.ships.map(h=>({id:h.id,cargo:h.cargo,ore:h.oreHold,credits:h.credits,supplies:h.repairDeuranium,equipment:h.shipEquipment})));

test('ordinary games are untouched and clean Dev starts retain the ordinary population and jobs',async()=>{
 const {window:w,state:s}=await setup();s.devMode=false;
 let before=JSON.stringify(s);assert.equal(w.nativeDevScenarioCleanup.apply(s).changed,false);assert.equal(JSON.stringify(s),before);
 s.devMode=true;before=JSON.stringify(s);assert.equal(w.nativeDevScenarioCleanup.apply(s).changed,false);
 const {devScenarioCleanupVersion,...retained}=s;assert.equal(devScenarioCleanupVersion,1);assert.equal(JSON.stringify(retained),before);
 assert.equal(s.civilianTraffic.ships.length,840);assert.equal(s.civilianTraffic.ships.filter(h=>h.playerOwned).length,0);
 before=JSON.stringify(s);w.nativeDevScenarioCleanup.apply(s);assert.equal(JSON.stringify(s),before);
});

test('old staged casualties and free escorts return to normal activity without losing crews or belongings',async()=>{
 const f=await setup(),{window:w,state:s}=f;
 const rescue=w.nativeDevRepairDemo.start(s);assert.equal(rescue.ok,true);
 const loot=w.nativeDevLootDemo.start(s);assert.equal(loot.ok,true);
 const escorts=w.nativeDevFleet.start(s);assert.equal(escorts.ok,true);assert.equal(escorts.ships.length,2);
 const owned=s.civilianTraffic.ships.find(h=>!h.playerOwned&&!h.scriptedDemo&&![rescue.targetId,rescue.medicalId].includes(h.id));
 Object.assign(owned,{playerOwned:true,constructionOrder:42,fleetOrder:{mode:'hold'}});
 s.devFleet.ships.push(owned.id);s.fleetCommand.ships.push(owned.id);
 const ids=JSON.stringify(s.civilianTraffic.ships.map(h=>h.id)),before=belongings(s),tugs=JSON.stringify(s.solEconomy.freighters),ownedBefore=JSON.stringify(owned);
 const released=escorts.ships.map(h=>h.id),result=w.nativeDevScenarioCleanup.apply(s);
 assert.equal(result.changed,true);assert.equal(result.released,2);assert.equal(result.casualties,loot.ships.length+1);
 assert.equal(JSON.stringify(s.civilianTraffic.ships.map(h=>h.id)),ids);assert.equal(belongings(s),before);assert.equal(JSON.stringify(s.solEconomy.freighters),tugs);
 assert.equal(JSON.stringify(owned),ownedBefore);assert.deepEqual(Array.from(s.fleetCommand.ships),[owned.id]);
 for(const id of released){const h=w.nativeNpcLives.find(s,id);assert.ok(!h.playerOwned&&!h.fleetOrder);assert.ok(Number.isFinite(h.nextActionAt));}
 for(const id of [rescue.targetId,...loot.ships.map(h=>h.id)]){
  const h=w.nativeNpcLives.find(s,id);assert.equal(h.hull,w.nativeShipDefinitions.forEntity(s,h).hull);
  assert.ok(!h.scriptedDemo&&!h.devLootPractice&&!h.name.includes('[Loot test'));assert.notEqual(h.phase,'disabled');
 }
 assert.ok(!s.devRepairDemo&&!s.devLootDemo&&!s.devFleet);
 const progress=s.shipRepairs.missions.map(m=>m.restoredHull);
 for(let i=0;i<8;i++){w.nativeSimulation.advance(s,.25);w.nativeShipRepairs.advance(s,.25);}
 assert.deepEqual(Array.from(s.shipRepairs.missions,m=>m.restoredHull),Array.from(progress));
 const restored=await setup(JSON.parse(JSON.stringify(s))),snapshot=JSON.stringify(restored.state);
 assert.equal(restored.window.nativeDevScenarioCleanup.apply(restored.state).changed,false);assert.equal(JSON.stringify(restored.state),snapshot);
});

test('cleanup preserves registered owned fleets, later crew generations and destroyed casualties',async()=>{
 const {window:w,state:s}=await setup(),[owned,later,dead,exchanged]=s.civilianTraffic.ships;
 Object.assign(owned,{playerOwned:true,fleetOrder:{mode:'follow'},constructionOrder:7});
 Object.assign(exchanged,{playerOwned:true,vesselId:'flagship:original',fleetOrder:{mode:'hold'}});
 Object.assign(later,{lifeGeneration:2,hull:3,shields:0});Object.assign(dead,{hull:0,phase:'destroyed',scriptedDemo:true,devLootPractice:true,name:'Wreck [Loot test 1]'});
 s.devLootDemo={ships:[{id:later.id,generation:1},{id:dead.id,generation:0}]};
 s.devRepairDemo={targetId:later.id,medicalId:owned.id};s.devFleet={ships:[owned.id,exchanged.id],startedAt:0};
 const snapshots=[owned,later,exchanged].map(h=>JSON.stringify(h));w.nativeDevScenarioCleanup.apply(s);
 assert.deepEqual([owned,later,exchanged].map(h=>JSON.stringify(h)),snapshots);assert.equal(dead.hull,0);assert.equal(dead.phase,'destroyed');assert.ok(!dead.scriptedDemo&&!dead.devLootPractice);
 delete s.devScenarioCleanupVersion;s.devFleet={ships:[owned.id]};delete owned.constructionOrder;
 const before=JSON.stringify(owned);w.nativeDevScenarioCleanup.apply(s);assert.equal(JSON.stringify(owned),before);
});
