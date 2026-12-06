const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
const ores=[['trellium',1,1.7875],['benamite',1.5,2.68125],['iridium',2,3.575],['void-crystal',3,5.3625],['aetherium',5,8.9375],['stellarium',8,14.3]];
async function setup(saved){const f=await fixture({saved,regional:true,full:false,economic:false});f.ship.phase='disabled';f.ship.nextActionAt=null;return {...f,api:f.window.nativeAsteroidCombat};}
function aim(f,type){const r=f.window.nativeSolAsteroids.forSystem(34).find(r=>r.oreType===type);Object.assign(f.state,{system:34,x:r.x-100,y:r.y});f.api.select(r);return r;}
function tick(f,seconds){f.window.nativeSimulation.advance(f.state,seconds);f.api.advance(f.state,seconds);}

test('ore hardness increases real cutting time; all laser speeds and ore entitlements remain distinct',async()=>{
 for(const [type,hardness,quantumSeconds] of ores){
  const f=await setup(),s=f.state,r=aim(f,type);f.window.nativeShipEquipment.grant(s,'mining-laser-quantum',{location:'slot',slot:0});
  assert.equal(f.window.nativeRegionalMinerals.hardness(type),hardness);assert.ok(f.api.mine(s,s).ok);
  assert.equal(s.miningOperation.version,4);assert.equal(s.miningOperation.tool.hardness,hardness);
  assert.ok(Math.abs(f.api.timingFor(s.miningOperation.tool).cutSeconds-quantumSeconds)<1e-9);
  assert.ok(Math.abs(f.api.miningRate(s.miningOperation.tool)-4/hardness)<1e-9);
  tick(f,quantumSeconds-.01);assert.ok(!s.minedAsteroids.includes(r.slotId));assert.equal(s.asteroidOreDrops?.[r.slotId],undefined);
  tick(f,.02);assert.ok(s.minedAsteroids.includes(r.slotId));assert.equal(s.asteroidOreDrops[r.slotId],15);assert.equal(s.asteroidKnowledge.knownTypes.includes(type),true);
  const industrial=f.api.timingFor({speed:2},r);assert.ok(Math.abs(industrial.cutSeconds-quantumSeconds*2)<1e-9);
  assert.equal(f.api.timingFor(s.miningOperation.tool).transportSeconds,4.5);
 }
});

test('rare weapon hits accumulate through save/reload; tougher minerals need more total damage and yield no ore',async()=>{
 for(const [type,hardness] of ores.filter(([_,h])=>h>1)){
  let f=await setup(),r=aim(f,type),id=r.slotId,base=r.maxHull;
  const first=f.api.weaponHit(f.state,id,base/2);assert.equal(first.destroyed,false);
  assert.ok(Math.abs(f.state.asteroidDamage[id]-base/(2*hardness))<1e-9);
  assert.equal(f.api.targetLabel(r,f.state),'Unknown asteroid');
  f=await setup(copy(f.state));r=f.window.nativeSolAsteroids.find(id);
  const result=f.api.weaponHit(f.state,id,base*(hardness-.5)-.001);assert.equal(result.destroyed,false);
  assert.ok(!f.state.destroyedAsteroids.includes(id));assert.equal(f.state.asteroidOreDrops?.[id],undefined);
  assert.equal(f.api.weaponHit(f.state,id,.002).destroyed,true);
  assert.equal(f.api.weaponHit(f.state,id,99999).ok,false);
  assert.equal(f.state.destroyedAsteroids.filter(n=>n===id).length,1);assert.equal(f.state.asteroidOreDrops?.[id],undefined);
  assert.ok(!f.state.asteroidKnowledge?.knownTypes?.includes(type));
 }
 const f=await setup(),r=aim(f,'trellium');assert.equal(f.api.weaponHit(f.state,r.slotId,.001).destroyed,true);
});

test('rare minerals retain saved damage fractions and the environmental floor, while weapons can finish the remaining hull',async()=>{
 const f=await setup(),r=aim(f,'stellarium'),s=f.state;
 f.api.hit(s,r.slotId,99999,{kind:'ship'});assert.equal(s.asteroidDamage[r.slotId],r.maxHull*.75);
 f.api.weaponHit(s,r.slotId,r.maxHull*.8);const damaged=s.asteroidDamage[r.slotId];assert.ok(damaged>r.maxHull*.75);
 f.api.hit(s,r.slotId,99999,{kind:'debris'});assert.equal(s.asteroidDamage[r.slotId],damaged);
 assert.equal(f.api.weaponHit(s,r.slotId,r.maxHull*2).destroyed,true);assert.equal(s.asteroidOreDrops?.[r.slotId],undefined);
});

test('a hard cut resumes its saved progress and profile; a version-three cut keeps its original short timing',async()=>{
 let f=await setup(),r=aim(f,'stellarium');f.window.nativeShipEquipment.grant(f.state,'mining-laser-quantum',{location:'slot',slot:0});
 f.api.mine(f.state,f.state);tick(f,5);const id=r.slotId,saved=copy(f.state);
 f=await setup(copy(saved));f.window.nativeShipEquipment.grant(f.state,'mining-laser',{location:'slot',slot:0});
 const block=f.window.nativeSimulation.blocked;f.window.nativeSimulation.blocked=()=>true;f.api.advance(f.state,99);assert.equal(f.state.miningOperation.born,saved.miningOperation.born);f.window.nativeSimulation.blocked=block;
 tick(f,9.29);assert.ok(!f.state.minedAsteroids.includes(id));tick(f,.02);assert.equal(f.state.asteroidOreDrops[id],15);assert.equal(f.api.miningVisual(f.state).tool.speed,4);
 const old=copy(saved);old.miningOperation.version=3;delete old.miningOperation.tool.hardness;old.miningOperation.born=old.shipSimulation.seconds*1000;
 f=await setup(old);tick(f,1.77);assert.ok(!f.state.minedAsteroids.includes(id));tick(f,.03);assert.equal(f.state.asteroidOreDrops[id],15);
});
