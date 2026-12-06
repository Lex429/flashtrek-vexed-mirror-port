const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
 const f=await fixture({saved,regional:true,full:false,economic:false,physics:true});
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/dev-mining-demo.js','utf8'),f.context);
 f.ship.phase='disabled';f.ship.nextActionAt=null;
 return {...f,demo:f.window.nativeDevMiningDemo,rocks:f.window.nativeSolAsteroids,equipment:f.window.nativeShipEquipment};
}

test('normal play is unchanged; Dev fits an existing Quantum and retains the displaced tool',async()=>{
 const f=await setup(),s=f.state,before=JSON.stringify(s),field=JSON.stringify(f.rocks.forSystem(1));
 assert.equal(f.demo.start(s).ok,false);f.demo.activate(s);assert.equal(JSON.stringify(s),before);
 s.devMode=true;f.equipment.restockDev(s);
 f.equipment.grant(s,'mining-laser',{location:'slot',slot:0});
 const eq=s.shipEquipment,old=eq.slots.ability[0],quantum=eq.locker.find(id=>eq.instances[id].modelId==='mining-laser-quantum'),count=Object.keys(eq.instances).length;
 assert.ok(quantum);assert.ok(f.demo.equip(s).ok);assert.equal(eq.slots.ability[0],quantum);
 assert.ok(eq.locker.includes(old));assert.equal(Object.keys(eq.instances).length,count);assert.equal(f.equipment.miningProfile(s).tier,5);
 const result=f.demo.start(s);assert.ok(result.ok,result.error);assert.equal(result.samples.length,4);
 assert.deepEqual(copy(result.samples.map(r=>r.oreType)),copy(f.demo.types));
 for(const row of result.samples){const r=f.rocks.find(row.slotId);assert.ok(r.devSample);assert.ok(Math.hypot(r.x-s.x,r.y-s.y)<=360);assert.ok(f.rocks.nearby(1,r,1).includes(r));}
 const first=f.rocks.find(result.samples[0].slotId);assert.equal(f.demo.start(s).created,false);assert.equal(f.rocks.find(first.slotId),first);
 s.devMode=false;assert.equal(JSON.stringify(f.rocks.forSystem(1)),field);assert.equal(f.rocks.find(first.slotId),null);
 f.demo.activate(s);f.rocks.relocate(first,{x:999,y:999});assert.equal(f.rocks.find(first.slotId),null);
});

test('Dev samples use real mining, knowledge and ore claims; depleted samples stay depleted after reload',async()=>{
 const f=await setup(),s=f.state;s.devMode=true;assert.ok(f.demo.start(s).ok);
 const combat=f.window.nativeAsteroidCombat;combat.initializeKnowledge(s);
 for(const row of s.devMiningDemo.samples){
  const rock=f.rocks.find(row.slotId);assert.equal(combat.targetLabel(rock,s),'Unknown asteroid');
  combat.select(rock);assert.ok(combat.mine(s,s).ok);
  const cut=combat.timingFor(s.miningOperation.tool).cutSeconds;
  f.window.nativeSimulation.advance(s,cut+.01);combat.advance(s,cut+.01);assert.ok(s.minedAsteroids.includes(rock.slotId));
  assert.equal(s.asteroidOreDrops[rock.slotId],15);assert.ok(s.asteroidKnowledge.knownTypes.includes(rock.oreType));
  const tail=combat.timingFor(s.miningOperation.tool).animationSeconds-cut;
  f.window.nativeSimulation.advance(s,tail+.02);combat.advance(s,tail+.02);
 }
 const loaded=await setup(copy(s));loaded.demo.activate(loaded.state);loaded.window.nativeAsteroidMotion.ensure(loaded.state);
 const before=JSON.stringify(loaded.state);assert.equal(loaded.demo.start(loaded.state).created,false);assert.equal(JSON.stringify(loaded.state),before);
 for(const row of loaded.state.devMiningDemo.samples){assert.ok(loaded.state.minedAsteroids.includes(row.slotId));assert.equal(loaded.state.asteroidOreDrops[row.slotId],15);assert.equal(loaded.window.nativeAsteroidCombat.completeMining(loaded.state,loaded.rocks.find(row.slotId)).ok,false);}
});

test('saved Dev rock motion and spatial queries restore without leaking old poses into another save',async()=>{
 const f=await setup(),s=f.state;s.devMode=true;f.demo.start(s);const row=s.devMiningDemo.samples[0],rock=f.rocks.find(row.slotId);
 const pose={x:rock.x+28,y:rock.y+13,angle:.7,vx:0,vy:0,spin:0,at:f.window.nativeSimulation.seconds(s),system:1};
 s.asteroidMotion.rocks[rock.slotId]=pose;
 const saved=copy(s);f.demo.activate(saved);f.window.nativeAsteroidMotion.ensure(saved);
 const restored=f.rocks.find(row.slotId);assert.equal(restored.x,pose.x);assert.equal(restored.y,pose.y);assert.ok(f.rocks.nearby(1,restored,1).includes(restored));
 f.demo.start(saved);assert.equal(f.rocks.find(row.slotId),restored);
 const normal=copy(saved);normal.devMode=false;normal.asteroidMotion={version:1,rocks:{}};f.demo.activate(normal);f.window.nativeAsteroidMotion.ensure(normal);
 assert.equal(f.rocks.find(row.slotId),null);assert.equal(f.rocks.forSystem(1).filter(r=>r.devSample).length,0);
 const next=copy(saved);next.asteroidMotion={version:1,rocks:{}};next.devMiningDemo.samples=next.devMiningDemo.samples.map(r=>({...r,x:r.x+1000}));
 f.demo.activate(next);f.window.nativeAsteroidMotion.ensure(next);assert.equal(f.rocks.find(row.slotId).x,row.x+1000);
 assert.equal(f.rocks.forSystem(1).filter(r=>r.devSample).length,4);
});
