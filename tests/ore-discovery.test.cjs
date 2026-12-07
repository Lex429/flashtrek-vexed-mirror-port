const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
async function setup(saved){const f=await fixture({saved,regional:true,full:false,economic:false});if(!saved)f.window.nativeShipEquipment.grant(f.state,'mining-laser-quantum',{location:'slot',slot:0});return {...f,api:f.window.nativeAsteroidCombat};}
const rock=(f,type)=>f.window.nativeSolAsteroids.forSystem(34).find(r=>r.oreType===type&&!f.state.minedAsteroids?.includes(r.slotId));

test('only a new successful player discovery creates one durable reveal, with its real ore artwork',async()=>{
 const f=await setup(),s=f.state,r=rock(f,'iridium');let receipt;
 assert.equal(f.api.nextDiscovery(s),null);assert.equal(f.api.targetLabel(r,s),'Unknown asteroid');
 assert.ok(f.api.completeMining(s,r,()=>{receipt=copy(s);},{player:true}).ok);
 assert.equal(receipt.asteroidKnowledge.pendingDiscoveries.length,1);
 assert.deepEqual(copy(f.api.nextDiscovery(s)),{type:'iridium',oreImage:r.oreImage});
 assert.equal(s.asteroidOreDrops[r.slotId],15);assert.equal(f.api.completeMining(s,r,null,{player:true}).ok,false);
 assert.ok(f.api.completeMining(s,rock(f,'iridium'),null,{player:true}).ok);assert.equal(s.asteroidKnowledge.pendingDiscoveries.length,1);
 const pending=f.api.nextDiscovery(s);pending.type='not-real';assert.equal(f.api.nextDiscovery(s).type,'iridium','inspection must return an independent receipt');
});

test('acknowledgement saves atomically and cannot discard an unread discovery on denied or throwing writes',async()=>{
 const f=await setup(),s=f.state;f.api.completeMining(s,rock(f,'trellium'),null,{player:true});const before=JSON.stringify(s);
 assert.equal(f.api.acknowledgeDiscovery(s,'dilithium').ok,false);assert.equal(JSON.stringify(s),before);
 for(const save of [()=>({ok:false}),()=>{throw Error('quota');},()=>undefined]){assert.equal(f.api.acknowledgeDiscovery(s,'trellium',save).ok,false);assert.equal(JSON.stringify(s),before);}
 let saved;assert.ok(f.api.acknowledgeDiscovery(s,'trellium',()=>{saved=copy(s);return {ok:true};}).ok);
 assert.equal(saved.asteroidKnowledge.pendingDiscoveries,undefined);assert.equal(f.api.nextDiscovery(s),null);assert.ok(s.asteroidKnowledge.knownTypes.includes('trellium'));
 f.api.completeMining(s,rock(f,'trellium'),null,{player:true});assert.equal(f.api.nextDiscovery(s),null);
});

test('unread discoveries survive reload in order; old known ores and NPC or weapon results do not create reveals',async()=>{
 const f=await setup(),s=f.state;s.asteroidKnowledge={version:1,knownTypes:['dilithium']};
 f.api.completeMining(s,rock(f,'dilithium'),null,{player:true});assert.equal(f.api.nextDiscovery(s),null);
 f.api.completeMining(s,rock(f,'gallicite'));f.api.destroy(s,rock(f,'benamite'));assert.equal(f.api.nextDiscovery(s),null);
 f.api.completeMining(s,rock(f,'tritanium'),null,{player:true});f.api.completeMining(s,rock(f,'trellium'),null,{player:true});
 const loaded=await setup(copy(s));assert.equal(loaded.api.nextDiscovery(loaded.state).type,'tritanium');
 assert.ok(loaded.api.acknowledgeDiscovery(loaded.state,'tritanium').ok);assert.equal(loaded.api.nextDiscovery(loaded.state).type,'trellium');
 assert.ok(loaded.api.acknowledgeDiscovery(loaded.state,'trellium').ok);assert.equal(loaded.api.nextDiscovery(loaded.state),null);
});

test('legacy asteroid history migrates identification quietly and a discovery dialog blocks the shared clock',async()=>{
 const f=await setup(),r=f.window.nativeSolAsteroids.find(0);f.state.minedAsteroids=[0];f.api.initializeKnowledge(f.state);
 assert.ok(f.state.asteroidKnowledge.knownTypes.includes(r.oreType));assert.equal(f.api.nextDiscovery(f.state),null);
 const before=f.window.nativeSimulation.seconds(f.state);f.window.nativeOreDiscovery={active:true};assert.equal(f.window.nativeSimulation.advance(f.state,99),0);assert.equal(f.window.nativeSimulation.seconds(f.state),before);
 f.window.nativeOreDiscovery.active=false;assert.equal(f.window.nativeSimulation.advance(f.state,.25),.25);
});
