const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./npc-economy-fixture.cjs');
const tiers=[['mining-laser',1,120],['mining-laser-focused',1.5,600],['mining-laser-industrial',2,2400],['mining-laser-plasma',3,9000],['mining-laser-quantum',4,24000]];
const copy=v=>JSON.parse(JSON.stringify(v));
async function setup(saved){const f=await fixture({saved,regional:true,full:false,economic:false});f.ship.phase='disabled';f.ship.nextActionAt=null;return f;}
function tick(f,dt){f.window.nativeSimulation.advance(f.state,dt);f.window.nativeAsteroidCombat.advance(f.state,dt);}
function aim(f,type='deuranium'){
 const rock=f.window.nativeSolAsteroids.forSystem(43).find(r=>r.oreType===type&&!f.state.minedAsteroids.includes(r.slotId));
 Object.assign(f.state,{system:43,x:rock.x-100,y:rock.y,shipType:7});f.window.nativeAsteroidCombat.select(rock);return rock;
}
function fit(f,id,holder=f.state,slot=0){const result=f.window.nativeShipEquipment.grant(f.state,id,{holder,location:'slot',slot});assert.ok(result.ok,result.error);return result.instance;}

test('each fitted tier cuts at its rated speed, discovers on completion and releases the same four ore pieces once',async()=>{
 for(const [id,speed,price] of tiers){
  const f=await setup(),w=f.window,s=f.state,rock=aim(f),api=w.nativeAsteroidCombat;fit(f,id);
  const model=w.nativeShipEquipment.model(id);assert.equal(model.price,price);assert.equal(w.nativeShipEquipment.miningProfile(s).speed,speed);
  assert.equal(s.miningTool,true);assert.equal(api.targetLabel(rock,s),'Unknown asteroid');assert.ok(api.mine(s,s).ok);
  tick(f,7.15/speed-.01);assert.ok(!s.minedAsteroids.includes(rock.slotId));assert.equal(api.targetLabel(rock,s),'Unknown asteroid');
  tick(f,.02);assert.ok(s.minedAsteroids.includes(rock.slotId));assert.equal(s.asteroidOreDrops[rock.slotId],15);assert.equal(api.targetLabel(rock,s),'Deuranium asteroid');
  assert.equal(api.completeMining(s,rock).ok,false);tick(f,1.36/speed);assert.equal(api.miningId,null);assert.equal(s.miningOperation,undefined);
  assert.equal(s.minedAsteroids.filter(value=>value===rock.slotId).length,1);
 }
});

test('the best fitted laser wins without stacking; locker tools do not permit mining or supply speed',async()=>{
 const f=await setup(),w=f.window,s=f.state;aim(f);const gear=w.nativeShipEquipment;gear.ensure(s);
 assert.ok(gear.grant(s,'mining-laser-quantum').ok);assert.equal(gear.miningProfile(s),null);assert.equal(w.nativeAsteroidCombat.mine(s,s).ok,false);
 const basic=fit(f,'mining-laser');assert.equal(gear.miningProfile(s).speed,1);
 fit(f,'mining-laser-focused',s,1);assert.equal(gear.miningProfile(s).speed,1.5);fit(f,'mining-laser-quantum',s,1);assert.equal(gear.miningProfile(s).speed,4);
 assert.ok(s.shipEquipment.locker.includes(basic.id)===false);assert.ok(gear.changeHull(s,58).ok);assert.equal(gear.miningProfile(s).speed,4);
});

test('old miningTool saves and version-one cuts retain the Basic laser and original completion time',async()=>{
 let f=await setup();Object.assign(f.state,{miningTool:true});const rock=aim(f),gear=f.window.nativeShipEquipment;
 assert.equal(gear.miningProfile(f.state).modelId,'mining-laser');const originalId=f.state.shipEquipment.slots.ability[0];
 assert.equal(gear.miningProfile(f.state).instanceId,originalId);assert.ok(f.window.nativeAsteroidCombat.mine(f.state,f.state).ok);tick(f,2);
 const saved=copy(f.state);saved.miningOperation.version=1;delete saved.miningOperation.tool;
 f=await setup(saved);tick(f,5.14);assert.ok(!f.state.minedAsteroids.includes(rock.slotId));tick(f,.02);assert.equal(f.state.asteroidOreDrops[rock.slotId],15);
 assert.equal(f.window.nativeShipEquipment.miningProfile(f.state).instanceId,originalId);
});

test('a saved fast cut resumes its original tool profile, respects pause and keeps equipped ownership separate',async()=>{
 let f=await setup(),rock=aim(f);fit(f,'mining-laser-quantum');assert.ok(f.window.nativeAsteroidCombat.mine(f.state,f.state).ok);tick(f,.7);
 const saved=copy(f.state);f=await setup(saved);fit(f,'mining-laser');const api=f.window.nativeAsteroidCombat;
 const blocked=f.window.nativeSimulation.blocked;f.window.nativeSimulation.blocked=()=>true;api.advance(f.state,10);assert.deepEqual(copy(f.state.miningOperation),copy(saved.miningOperation));f.window.nativeSimulation.blocked=blocked;
 tick(f,1.07);assert.ok(!f.state.minedAsteroids.includes(rock.slotId));tick(f,.03);assert.equal(f.state.asteroidOreDrops[rock.slotId],15);
 assert.equal(api.miningVisual(f.state).tool.speed,4);assert.equal(f.window.nativeShipEquipment.miningProfile(f.state).speed,1);
});

for(const type of ['trellium','deuranium'])test(`an existing NPC uses the same Quantum cutting time for ${type}, including a mid-cut reload`,async()=>{
 let f=await fixture({regional:true,full:false,economic:false}),s=f.state,e=f.ship,w=f.window;
 const field=w.nativeSolAsteroids.forSystem(1),rock=field.find(r=>r.oreType===type&&!r.demo);s.minedAsteroids=field.filter(r=>r!==rock).map(r=>r.slotId);s.system=47;
 Object.assign(e,{role:'mining',regionalResident:true,system:1,operatingBase:1,x:rock.x-100,y:rock.y});fit(f,'mining-laser-quantum',e);
 for(const m of Object.values(f.lives.initialize(s).markets)){m.stock[0]=0;m.stock[7]=0;}
 f.lives.resumeWork(s,e,'test upgraded cutter');for(let i=0;i<8000&&e.phase!=='mining';i++)f.step(.1);assert.equal(e.phase,'mining');
 const started=e.miningStartedAt;assert.equal(e.miningToolProfile.speed,4);f.step(.3);
 f=await fixture({saved:copy(s),regional:true,full:false,economic:false});s=f.state;e=f.ship;w=f.window;
 for(let i=0;i<100&&!s.minedAsteroids.includes(rock.slotId);i++)f.step(.05);
 assert.ok(s.minedAsteroids.includes(rock.slotId));assert.ok(Math.abs(e.task.cutAt-started-7.15/4)<1e-7);assert.equal(s.asteroidOreDrops[rock.slotId],15);
 assert.equal(e.phase,'collecting');assert.ok(Math.abs(e.nextActionAt-e.task.cutAt-4.5)<1e-7);
});
