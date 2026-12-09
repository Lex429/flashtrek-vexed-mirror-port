const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value)),save=()=>({ok:true});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
async function setup(saved){
 const f=await fixture({full:false,economic:false,repairs:true,saved}),s=f.state,w=f.window;
 const casualty=saved?w.nativeNpcLives.find(s,s.assistanceTestId):f.ship;
 if(!saved){
  Object.assign(s,{system:47,x:9000,y:9000,hull:50,phase:'flight',deuranium:30,landed:false,assistanceTestId:casualty.id});
  w.nativeNpcLives.interrupt(s,casualty,'disabled');
  Object.assign(casualty,{system:47,x:9100,y:9000,hull:10,shields:0,repairDeuranium:0,cargo:{good:5,tons:3}});
  for(const field of ['localLeg','lifeLeg','journey'])delete casualty[field];
  w.nativeNpcLives.refreshLocation(s,casualty);w.nativeShipSystems.refreshShip(s,casualty,'civilian');
 }
 return {...f,s,w,casualty,api:w.nativeShipRepairs,ref:w.nativeShipRepairs.ref('civilian',casualty)};
}
function until(f,predicate){for(let i=0;i<2400&&!predicate();i++)f.step(.25);assert.ok(predicate(),'repair did not reach its expected state');}

test('help quotes actual supplies and DOTs, and rejects distance, stale contacts, healthy hulls and missing resources',async()=>{
 const f=await setup(),{s,casualty:e,api,ref,w}=f,quote=api.playerAssistanceQuote(s,ref);
 assert.equal(quote.ok,true);near(quote.cost,(w.nativeShipDefinitions.forEntity(s,e).hull-10)/5);assert.equal(quote.available,1);
 const state=copy(s);assert.equal(api.playerAssistanceQuote(s,{...ref,generation:ref.generation+1}).ok,false);assert.deepEqual(copy(s),state);
 for(const [holder,changes,error]of [[e,{x:s.x+351},/350/],[e,{phase:'holding'},/disabled/],[e,{hull:0},/intact/],[s,{deuranium:0},/deuranium/],[s,{journey:{}},/flight/],[s,{phase:'disabled'},/own hull/]]){
  const before=Object.fromEntries(Object.keys(changes).map(k=>[k,holder[k]]));Object.assign(holder,changes);
  const result=api.assistPlayer(s,ref,{save});assert.equal(result.ok,false);assert.match(result.error,error);Object.assign(holder,before);
 }
 const dot=s.repairBay.slots[0];dot.hull=0;assert.match(api.playerAssistanceQuote(s,ref).error,/operational repair DOT/);
});

test('help launches owned DOTs, pauses, reloads, repairs the other hull and spends the player material exactly once',async()=>{
 let f=await setup(),{s,api,ref,casualty:e}=f;const budget=api.playerAssistanceQuote(s,ref).cost,material=s.deuranium,credits=s.latinum;
 const ids=Object.keys(s.shipEquipment.instances);let saves=0;
 const result=api.assistPlayer(s,ref,{save:()=>{saves++;return save();}});assert.equal(result.ok,true);assert.equal(saves,1);
 assert.equal(e.captainJournal?.entries.some(event=>event.kind==='help')||false,false);
 assert.equal(e.captainTrust,undefined);assert.equal(e.hull,10);assert.equal(s.deuranium,material);assert.equal(api.assistPlayer(s,ref,{save}).ok,false);
 assert.equal(s.shipRepairs.missions.find(m=>m.id===result.missionId).playerAssistance,true);
 f.w.nativeShipCommsView={active:true};f.step(20);assert.equal(e.hull,10);f.w.nativeShipCommsView.active=false;
 until(f,()=>e.hull>11);f=await setup(copy(s));({s,api,ref,casualty:e}=f);
 until(f,()=>s.shipRepairs.missions.find(m=>m.id===result.missionId)?.status==='completed');
 const remembered=e.captainJournal.entries.filter(event=>event.kind==='help');assert.equal(remembered.length,1);assert.ok(remembered[0].player);
 assert.equal(e.captainTrust.score,7);near(e.hull,f.w.nativeShipDefinitions.forEntity(s,e).hull);near(s.deuranium,material-budget);near(s.shipRepairs.ledger.consumed,budget);
 assert.equal(s.hull,50);assert.equal(s.latinum,credits);assert.equal(e.cargo.tons,3);assert.notEqual(e.phase,'disabled');
 assert.deepEqual(Object.keys(s.shipEquipment.instances),ids);assert.equal(api.playerDronesDeployed(s),false);
});

test('a partial help offer stays within the quoted budget even after more supplies arrive',async()=>{
 const f=await setup(),{s,api,ref,casualty:e}=f;s.deuranium=.5;
 const quote=api.playerAssistanceQuote(s,ref);assert.equal(quote.partial,true);assert.equal(quote.cost,.5);
 const result=api.assistPlayer(s,ref,{save});assert.equal(result.ok,true);s.deuranium+=20;
 until(f,()=>s.shipRepairs.missions.find(m=>m.id===result.missionId).status!=='active');
 const mission=s.shipRepairs.missions.find(m=>m.id===result.missionId);near(mission.spent,.5);near(mission.restoredHull,2.5);near(s.deuranium,20);
 assert.equal(e.phase,'disabled');assert.equal(mission.status,'exhausted');
});

test('failed or thrown help saves restore every drone, mission and resource without replacing owned equipment',async()=>{
 const {s,api,ref}=await setup();api.playerAssistanceQuote(s,ref);const before=copy(s),dot=s.repairBay.slots[0];
 for(const failed of [()=>({ok:false,error:'Storage denied'}),()=>{throw Error('Storage denied');}]){
  assert.match(api.assistPlayer(s,ref,{save:failed}).error,/Storage denied/);assert.deepEqual(copy(s),before);
  assert.equal(s.repairBay.slots[0],dot);assert.equal(s.shipEquipment.instances[dot.id],dot);
 }
});

test('help also uses the existing moving-hull repair path and can assist a disabled company tug',async()=>{
 for(const category of ['civilian','tug']){
  const f=await setup(),{s,api,w}=f;
  const e=category==='tug'?s.solEconomy.freighters[0]:f.casualty;
  if(category==='tug'){s.system=1;Object.assign(e,{system:1,x:9100,y:9000,hull:10,phase:'disabled',shields:0,repairDeuranium:0,lifeLeg:null});}
  s.vx=1;const target=api.ref(category,e),result=api.assistPlayer(s,target,{save});assert.equal(result.ok,true,JSON.stringify({category,result}));
  assert.equal(s.shipRepairs.missions.find(m=>m.id===result.missionId).attachmentVersion,1);
  until(f,()=>e.hull>10);assert.equal(e.captainTrust.score,7);assert.ok(s.deuranium<30);assert.ok(w.nativeShipRepairs.drones(s,s.system).length);
 }
});
