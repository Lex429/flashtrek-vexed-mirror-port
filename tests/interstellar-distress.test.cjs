const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
const busy=e=>e.task?.status==='active'&&e.task.kind!=='idle'||e.cargo||e.journey;
async function setup(saved,options={}){
 const f=await fixture({saved,repairs:true,population:true,corridors:true,regional:true,access:true,factions:true,orion:true,...options});
 if(!saved)for(let i=0;i<45;i++)f.step(1);
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/interstellar-distress.js','utf8'),f.context);
 f.distress=f.window.nativeInterstellarDistress;return f;
}
function money(f){return f.state.civilianTraffic.ships.reduce((n,e)=>n+e.credits,0)+Object.values(f.state.civilianTraffic.life.markets).reduce((n,m)=>n+m.credits,0);}
function supplies(f){return f.state.civilianTraffic.ships.reduce((n,e)=>n+(e.repairDeuranium||0),0)+Object.values(f.state.civilianTraffic.life.markets).reduce((n,m)=>n+(m.stock[7]||0),0);}
function settle(f){for(let i=0;i<3;i++)f.distress.initialize(f.state);return f.state.shipRepairs.interstellarDistress;}

test('interstellar casualties have an uneven, stable spread with isolated ships, clusters and empty lanes',async()=>{
 const f=await setup(),points=f.distress.plan(f.state),w=f.window;
 assert.equal(points.length,f.distress.limit);assert.deepEqual(copy(f.distress.plan(f.state)),copy(points));
 const counts=new Map();for(const p of points){
  assert.equal(w.nativeManualFlight.regionAtPoint(f.state,p).system,null);
  assert.ok(!w.nativeBadlands?.containsGlobal(p.x,p.y,500));
  counts.set(p.lane,(counts.get(p.lane)||0)+1);
 }
 assert.ok(counts.size<w.nativeTravelCorridors.lanes().length);
 for(const count of [1,2,3])assert.ok([...counts.values()].includes(count));
 assert.ok(points.some(p=>p.lane===1002));
});

test('the Sol fleet policy excludes new Sol casualties and retains existing casualty records',async()=>{
 const f=await setup(undefined,{solTraffic:true}),{state:s,window:w}=f;
 const points=f.distress.plan(s);assert.equal(points.length,f.distress.limit);assert.ok(points.every(p=>p.system!==1));
 const before=s.civilianTraffic.ships.filter(h=>w.nativeSolTraffic.resident(h)).map(copy),saved=f.distress.initialize(s);
 assert.ok(saved.points.every(p=>p.system!==1));assert.ok(saved.ships.length>0);
 for(const h of before)assert.deepEqual(copy(f.lives.find(s,h.id)),h);
 const casualties=copy(saved.ships);saved.points.push({key:'legacy-unused-sol',system:1});saved.complete=false;
 f.distress.initialize(s);assert.deepEqual(copy(saved.ships.slice(0,casualties.length)),casualties);
 assert.equal(saved.points.find(p=>p.key==='legacy-unused-sol').blocked,true);
 assert.equal(saved.ships.some(h=>h.site==='legacy-unused-sol'),false);
});

test('one-time placement retains the population, paid jobs, equipment identities and finite economic balances',async()=>{
 const f=await setup(),s=f.state,w=f.window,beforeMoney=money(f),beforeSupplies=supplies(f),beforeLost=s.shipRepairs.ledger.lost;
 const ids=s.civilianTraffic.ships.map(e=>e.id),medical=s.civilianTraffic.ships.filter(e=>e.role==='medical').map(copy);
 const committed=s.civilianTraffic.ships.filter(busy).map(e=>({id:e.id,data:copy(e)}));
 const gear=new Map(s.civilianTraffic.ships.map(e=>[e.id,Object.keys(e.shipEquipment.instances)]));
 const reservations=copy(s.civilianTraffic.life.reservations),out=settle(f);
 assert.ok(out.complete);assert.ok(out.ships.length>=Math.floor(f.distress.limit*.88)&&out.ships.length<=f.distress.limit);
 assert.deepEqual(s.civilianTraffic.ships.map(e=>e.id),ids);assert.equal(ids.length,840);
 assert.deepEqual(s.civilianTraffic.ships.filter(e=>e.role==='medical').map(copy),medical);
 for(const {id,data}of committed)assert.deepEqual(copy(f.lives.find(s,id)),data);
 assert.deepEqual(copy(s.civilianTraffic.life.reservations),reservations);
 assert.ok(Math.abs(money(f)-beforeMoney)<1e-7);
 assert.ok(Math.abs(supplies(f)+s.shipRepairs.ledger.lost-beforeSupplies-beforeLost)<1e-7);
 assert.ok(out.suppliesLost>=0&&out.dotsLost>0);
 const reasons=new Set(out.ships.map(e=>e.reason));assert.deepEqual([...reasons].sort(),['both','drones','supplies']);
 for(const row of out.ships){
  const e=f.lives.find(s,row.id),d=w.nativeShipDefinitions.forEntity(s,e),dots=e.repairBay.slots.filter(d=>d.hull>0);
  assert.equal(e.phase,'disabled');assert.ok(e.hull>0&&e.hull<=d.hull*.25);assert.equal(e.shields,0);
  assert.deepEqual(Object.keys(e.shipEquipment.instances),gear.get(e.id));
  assert.ok(Math.abs(f.lives.galaxyPosition(s,e).x-out.points.find(p=>p.key===row.site).x)<1e-7);
  if(row.reason!=='drones')assert.equal(e.repairDeuranium,0);else assert.ok(e.repairDeuranium>0);
  if(row.reason!=='supplies')assert.equal(dots.length,0);else assert.ok(dots.length>0);
 }
 const saved=JSON.stringify(s);f.distress.initialize(s);assert.equal(JSON.stringify(s),saved);
});

test('saved casualties are ordinary targetable ships and medical rescue consumes supplies before resuming work',async()=>{
 let f=await setup();let out=settle(f),s=f.state,w=f.window;
 const id=out.ships.find(e=>e.reason==='supplies').id,point=f.lives.galaxyPosition(s,f.lives.find(s,id));
 const initial=copy(out);f=await setup(copy(s));s=f.state;w=f.window;f.distress.initialize(s);
 assert.deepEqual(copy(s.shipRepairs.interstellarDistress),initial);
 const e=f.lives.find(s,id),origin=w.nativeManualFlight.anchor(e.system);
 Object.assign(s,{system:e.system,x:point.x-origin.x-230,y:point.y-origin.y,landed:false});
 const before=f.lives.galaxyPosition(s,e);
 for(let i=0;i<16&&!s.shipRepairs.calls.some(c=>c.target.id===id);i++)f.step(.25);
 assert.ok(w.nativeShipSystems.resolve(s,id,s.system));
 assert.deepEqual(copy(f.lives.galaxyPosition(s,e)),copy(before));
 const call=s.shipRepairs.calls.find(c=>c.target.id===id);assert.ok(call&&['claimed','servicing'].includes(call.status));
 const medic=s.civilianTraffic.ships.find(m=>w.nativeShipRepairs.key(w.nativeShipRepairs.ref('civilian',m))===call.claim);assert.ok(medic);
 // The normal medical owner performs a local physical approach and welding.
 for(const other of s.shipRepairs.calls)if(other!==call)other.status='completed';
 for(const other of s.civilianTraffic.ships)if(other!==medic&&other!==e)other.scriptedDemo=true;
 w.nativeNpcLives.interrupt(s,medic,'test reset');
 Object.assign(medic,{system:e.system,x:e.x+160,y:e.y,repairDeuranium:100});
 w.nativeNpcLives.refreshLocation(s,medic);call.claim=w.nativeShipRepairs.key(w.nativeShipRepairs.ref('civilian',medic));call.status='claimed';
 assert.ok(w.nativeNpcLives.startRescue(s,medic,call,w.nativeSimulation.seconds(s)));
 const consumed=s.shipRepairs.ledger.consumed;
 for(let i=0;i<2400&&e.phase==='disabled';i++)f.step(.25);
 assert.notEqual(e.phase,'disabled');assert.equal(e.hull,w.nativeShipDefinitions.forEntity(s,e).hull);
 assert.ok(s.shipRepairs.ledger.consumed>consumed);assert.equal(e.id,id);
 const lostId=initial.ships.find(row=>row.id!==id).id,lost=f.lives.find(s,lostId);
 w.nativeCivilianTraffic.hit(s,lostId,1e6,{source:'environment'});assert.equal(lost.phase,'destroyed');
 const cleared=copy(s);f=await setup(cleared);f.distress.initialize(f.state);
 assert.notEqual(f.lives.find(f.state,id).phase,'disabled');assert.equal(f.state.shipRepairs.interstellarDistress.ships.length,initial.ships.length);
 assert.equal(f.lives.find(f.state,lostId).phase,'destroyed');assert.equal(f.lives.find(f.state,lostId).hull,0);
});

test('busy crews are deferred without moving their work and retry work remains bounded',async()=>{
 const f=await setup(),s=f.state;
 const idle=s.civilianTraffic.ships.filter(e=>!e.task||e.task.status!=='active'||e.task.kind==='idle');
 const tasks=new Map(idle.map(e=>[e,e.task]));for(const e of idle)e.task={status:'active',kind:'trade',phase:'loading'};
 const snapshots=copy(s.civilianTraffic.ships),out=f.distress.initialize(s);
 assert.equal(out.ships.length,0);assert.ok(!out.complete);assert.deepEqual(copy(s.civilianTraffic.ships),snapshots);
 for(const [e,task]of tasks){if(task)e.task=task;else delete e.task;}
 f.window.nativeSimulation.advance(s,16);f.distress.advance(s);assert.ok(out.ships.length>0&&out.ships.length<=2);
});

test('old completed layouts gain the scaled Badlands casualties while retaining existing encounters, jobs and economic balances',async()=>{
 let f=await setup(undefined,{badlands:true}),s=f.state,w=f.window;
 const region=w.nativeBadlands;w.nativeBadlands=undefined;const previous=copy(settle(f));w.nativeBadlands=region;
 const owned=s.civilianTraffic.ships.find(e=>e.populationVersion>=1&&e.role==='trading'&&!e.interstellarDistress&&!busy(e));owned.playerOwned=true;const ownedBefore=copy(owned);
 const oldShips=previous.ships.map(row=>copy(f.lives.find(s,row.id))),moneyBefore=money(f),suppliesBefore=supplies(f),lostBefore=s.shipRepairs.ledger.lost;
 const medical=s.civilianTraffic.ships.filter(e=>e.role==='medical').map(copy),jobs=s.civilianTraffic.ships.filter(busy).map(copy),reservations=copy(s.civilianTraffic.life.reservations);
 const out=f.distress.initialize(s),pack=out.badlands;
 assert.equal(pack.points.length,f.distress.badlandsLimit);assert.equal(pack.ships.length,f.distress.badlandsLimit);assert.ok(pack.complete);
 assert.deepEqual(copy(out.points),previous.points);assert.deepEqual(copy(out.ships),previous.ships);
 for(const before of oldShips)assert.deepEqual(copy(f.lives.find(s,before.id)),before);
 assert.deepEqual(copy(owned),ownedBefore,'A player-owned civilian hull cannot become an encounter casualty');
 assert.equal(s.civilianTraffic.ships.length,840);assert.deepEqual(s.civilianTraffic.ships.filter(e=>e.role==='medical').map(copy),medical);
 for(const before of jobs)assert.deepEqual(copy(f.lives.find(s,before.id)),before);
 assert.deepEqual(copy(s.civilianTraffic.life.reservations),reservations);
 assert.ok(Math.abs(money(f)-moneyBefore)<1e-7);assert.ok(Math.abs(supplies(f)+s.shipRepairs.ledger.lost-suppliesBefore-lostBefore)<1e-7);
 assert.ok(pack.points.some(p=>p.key.includes('entry-'))&&pack.points.some(p=>p.key.includes('core-')));
 const poses=new Map();
 for(const row of pack.ships){
  const e=f.lives.find(s,row.id),p=f.lives.galaxyPosition(s,e);poses.set(row.id,copy(p));
  assert.equal(e.phase,'disabled');assert.equal(e.system,73);assert.ok(w.nativeBadlands.containsGlobal(p.x,p.y));
  assert.equal(w.nativeManualFlight.regionAtPoint(s,p).system,73);assert.ok(w.nativeShipRepairs.status(s,e,'civilian').reason);
 }
 assert.equal(s.civilianTraffic.life.markets['73:0'],undefined);
 const deadId=pack.ships.at(-1).id;w.nativeCivilianTraffic.hit(s,deadId,1e6,{source:'environment'});
 f=await setup(copy(s),{badlands:true});f.distress.initialize(f.state);
 assert.equal(f.state.shipRepairs.interstellarDistress.badlands.ships.length,f.distress.badlandsLimit);
 for(const [id,p]of poses){const e=f.lives.find(f.state,id);assert.equal(e.system,73);assert.deepEqual(copy(f.lives.galaxyPosition(f.state,e)),p);}
 assert.equal(f.lives.find(f.state,deadId).phase,'destroyed');assert.equal(f.state.civilianTraffic.life.markets['73:0'],undefined);
});

test('a Badlands rescue uses normal DOT supplies and physically returns survivors to an inhabited system',async()=>{
 const f=await setup(undefined,{badlands:true}),s=f.state,w=f.window,pack=f.distress.initialize(s).badlands;
 const target=f.lives.find(s,pack.ships.find(row=>row.reason==='supplies').id),medic=s.civilianTraffic.ships.find(e=>e.role==='medical');
 s.civilianTraffic.ships=[target,medic];s.shipRepairs.calls=[];s.shipRepairs.missions=[];s.shipRepairs.nextPollAt=0;
 f.lives.invalidateMembership(s);w.nativeShipRepairs.invalidateMembership(s);
 f.lives.interrupt(s,medic,'controlled rescue');Object.assign(medic,{system:73,x:target.x+180,y:target.y,repairDeuranium:100});f.lives.refreshLocation(s,medic);
 Object.assign(s,{system:73,x:target.x-250,y:target.y,landed:false});const start=copy(f.lives.galaxyPosition(s,target)),spent=s.shipRepairs.ledger.consumed;
 for(let i=0;i<2400&&target.phase==='disabled';i++)f.step(.25);
 assert.notEqual(target.phase,'disabled');assert.equal(target.hull,w.nativeShipDefinitions.forEntity(s,target).hull);assert.ok(s.shipRepairs.ledger.consumed>spent);
 for(let i=0;i<800&&!target.journey;i++)f.step(.25);
 assert.ok(target.journey);assert.ok(w.nativeCivilianAccess.inhabited(s,target.journey.destination));assert.equal(target.journey.origin,73);
 assert.deepEqual(copy(target.journey.galaxyFrom),start);assert.equal(s.civilianTraffic.life.markets['73:0'],undefined);
 const saved=copy(s),g=await setup(saved,{badlands:true}),after=g.lives.find(g.state,target.id);
 assert.equal(after.journey.departedAt,target.journey.departedAt);assert.deepEqual(copy(after.journey.galaxyFrom),start);assert.equal(g.state.civilianTraffic.life.markets['73:0'],undefined);
});
