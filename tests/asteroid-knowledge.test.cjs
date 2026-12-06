const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
 const f=await fixture({saved,regional:true,full:false,economic:false});
 f.ship.phase='disabled';f.ship.nextActionAt=null;
 return {...f,api:f.window.nativeAsteroidCombat,rocks:f.window.nativeSolAsteroids};
}
function tick(f,seconds,onFinish){for(let n=0;n<Math.ceil(seconds*60);n++){f.window.nativeSimulation.advance(f.state,1/60);f.api.advance(f.state,1/60,onFinish);}}
function atRock(f,type){
 const rock=f.rocks.forSystem(43).find(r=>r.oreType===type&&!f.state.minedAsteroids?.includes(r.slotId));
 Object.assign(f.state,{system:43,x:rock.x-100,y:rock.y,shipType:7,miningTool:true});
 const tier=f.window.nativeRegionalMinerals.requirement(type).tier;
 if(tier>1)assert.ok(f.window.nativeShipEquipment.grant(f.state,['mining-laser','mining-laser-focused','mining-laser-industrial','mining-laser-plasma','mining-laser-quantum'][tier-1],{location:'slot',slot:0}).ok);
 f.api.select(rock);return rock;
}
test('all ore types start unknown and identifying a highlighted asteroid never changes the save',async()=>{
 const f=await setup();f.api.initializeKnowledge(f.state);const before=JSON.stringify(f.state);
 for(const type of Object.keys(f.window.nativeRegionalMinerals.ores)){
  const rock=f.rocks.forSystem(43).find(r=>r.oreType===type)||f.rocks.forSystem(34).find(r=>r.oreType===type);
  assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');
 }
 assert.equal(JSON.stringify(f.state),before);assert.equal(f.rocks.metrics().images,0);
});
test('only a finished player cut discovers a type, before its durable completion callback runs',async()=>{
 const f=await setup(),rock=atRock(f,'dilithium');let receipt=null,callbacks=0;
 assert.ok(f.api.mine(f.state,{x:f.state.x,y:f.state.y},(r,ore,player,type)=>{callbacks++;receipt=copy(f.state);assert.equal(type,'dilithium');assert.ok(player&&ore);}).ok);
 tick(f,3);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');
 f.window.nativePause.active=true;tick(f,10);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');f.window.nativePause.active=false;
 tick(f,4.2);assert.equal(callbacks,1);assert.ok(receipt.minedAsteroids.includes(rock.slotId));assert.deepEqual(receipt.asteroidKnowledge.knownTypes,['dilithium']);
 const other=f.rocks.forSystem(34).find(r=>r.oreType==='dilithium');assert.equal(f.api.targetLabel(other,f.state),'Dilithium asteroid');
 assert.equal(f.api.targetLabel(f.rocks.forSystem(43).find(r=>r.oreType==='trellium'),f.state),'Unknown asteroid');
 tick(f,3);assert.equal(callbacks,1);assert.equal(f.api.completeMining(f.state,rock,null,{player:true}).ok,false);
 assert.deepEqual(copy(f.state.asteroidKnowledge.knownTypes),['dilithium']);
});
test('abandoned cuts, ordinary NPC completion and weapon destruction cannot discover an ore type',async()=>{
 const f=await setup(),rock=atRock(f,'trellium');assert.ok(f.api.mine(f.state,{x:f.state.x,y:f.state.y}).ok);tick(f,2);
 f.state.x=rock.x+1000;tick(f,8);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');assert.ok(!f.state.minedAsteroids.includes(rock.slotId));
 assert.ok(f.api.completeMining(f.state,rock).ok);f.api.initializeKnowledge(f.state);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');
 const destroyed=f.rocks.forSystem(43).find(r=>r.oreType==='tritanium');assert.ok(f.api.destroy(f.state,destroyed).ok);
 assert.equal(f.api.targetLabel(destroyed,f.state),'Unknown asteroid');assert.deepEqual(copy(f.state.asteroidKnowledge.knownTypes),[]);
});
test('legacy history migrates once, includes slot zero and keeps destroyed rocks and later NPC cuts unknown',async()=>{
 const f=await setup(),old=f.rocks.find(0),other=f.rocks.forSystem(43).find(r=>r.oreType!==old.oreType),destroyed=f.rocks.forSystem(34).find(r=>![old.oreType,other.oreType].includes(r.oreType));
 f.state.minedAsteroids=[0,other.slotId,0,-1,Number.MAX_SAFE_INTEGER+1];f.state.destroyedAsteroids=[destroyed.slotId];
 f.api.initializeKnowledge(f.state);assert.deepEqual(copy(f.state.asteroidKnowledge.knownTypes).sort(),[old.oreType,other.oreType].sort());
 assert.equal(f.api.targetLabel(destroyed,f.state),'Unknown asteroid');assert.ok(f.api.completeMining(f.state,f.rocks.forSystem(43).find(r=>r.oreType===destroyed.oreType)).ok);
 f.api.initializeKnowledge(f.state);assert.equal(f.api.targetLabel(destroyed,f.state),'Unknown asteroid');assert.equal(f.rocks.metrics().images,0);
});
test('catalogue loading retains only the old history snapshot until migration can resolve the real geology',async()=>{
 const f=await setup(),old=f.rocks.find(0),later=f.rocks.forSystem(43).find(r=>r.oreType!==old.oreType);let ready=false;
 f.window.nativeSolAsteroids={...f.rocks,get placements(){return ready?f.rocks.placements:[];}};
 f.state.minedAsteroids=[0];f.api.initializeKnowledge(f.state);assert.deepEqual(copy(f.state.asteroidKnowledge.legacyMinedIds),[0]);
 assert.ok(f.api.completeMining(f.state,later).ok);ready=true;f.api.initializeKnowledge(f.state);
 assert.deepEqual(copy(f.state.asteroidKnowledge.knownTypes),[old.oreType]);assert.equal(f.state.asteroidKnowledge.legacyMinedIds,undefined);
 assert.equal(f.api.targetLabel(later,f.state),'Unknown asteroid');
});
test('a mid-cut reload remains unknown and the resumed completion supplies discoveries to the host save callback',async()=>{
 let f=await setup(),rock=atRock(f,'deuranium');assert.ok(f.api.mine(f.state,{x:f.state.x,y:f.state.y}).ok);tick(f,3);
 const saved=copy(f.state);f=await setup(saved);f.api.initializeKnowledge(f.state);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');
 let receipt=null;tick(f,4.2,(r,hasOre,player,type)=>{receipt=copy(f.state);assert.equal(type,'deuranium');});
 assert.deepEqual(receipt.asteroidKnowledge.knownTypes,['deuranium']);assert.ok(receipt.minedAsteroids.includes(rock.slotId));
 const loaded=await setup(copy(f.state));loaded.api.initializeKnowledge(loaded.state);assert.equal(loaded.api.targetLabel(rock,loaded.state),'Deuranium asteroid');
});
test('the normal and Dev save owners preserve independent knowledge and a new game cannot inherit it',async()=>{
 const f=await setup(),rock=atRock(f,'gallicite');f.api.initializeKnowledge(f.state);assert.ok(f.api.completeMining(f.state,rock,null,{player:true}).ok);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/save-storage.js'),'utf8'),f.context);
 const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)},normal={...copy(f.state),devMode:false},dev={...copy(f.state),devMode:true,asteroidKnowledge:{version:1,knownTypes:[]}};
 assert.ok(f.window.nativeSaveStorage.write(normal,storage).ok);assert.ok(f.window.nativeSaveStorage.write(dev,storage).ok);
 assert.equal(f.api.targetLabel(rock,f.window.nativeSaveStorage.read('normal',storage)),'Gallicite asteroid');
 assert.equal(f.api.targetLabel(rock,f.window.nativeSaveStorage.read('dev',storage)),'Unknown asteroid');
 const next=await setup();next.api.initializeKnowledge(next.state);assert.equal(next.api.targetLabel(rock,next.state),'Unknown asteroid');
});
