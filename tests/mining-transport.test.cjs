const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
 const f=await fixture({saved,regional:true,full:false,economic:false});f.ship.phase='disabled';f.ship.nextActionAt=null;
 for(const file of ['mining-transport.js','shipyard-refits.js'])vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/'+file,'utf8'),f.context,{filename:file});
 return {...f,api:f.window.nativeMiningTransport,rocks:f.window.nativeSolAsteroids,combat:f.window.nativeAsteroidCombat};
}
function tick(f,seconds){f.window.nativeSimulation.advance(f.state,seconds);f.combat.advance(f.state,seconds);return f.api.advance(f.state,seconds);}
function rockFor(f,type='deuranium'){
 const rock=f.rocks.forSystem(43).find(r=>r.oreType===type&&!f.state.minedAsteroids.includes(r.slotId));
 Object.assign(f.state,{system:43,x:rock.x-100,y:rock.y,landed:false,phase:'flight'});return rock;
}
function start(f,type){const rock=rockFor(f,type);assert.ok(f.window.nativeShipEquipment.grant(f.state,'mining-laser-quantum',{location:'slot',slot:0}).ok);f.combat.select(rock);assert.ok(f.combat.mine(f.state,f.state).ok);return rock;}

test('purchase is orbital, saved once, uses no bay or equipment instance, and rolls back a failed save',async()=>{
 const f=await setup(),s=f.state,w=f.window,r=w.nativeShipyardRefits;s.latinum=1000;
 w.nativeShipEquipment.ensure(s);const original=copy(s);
 assert.equal(r.buy(s,'mining-transport',()=>({ok:true})).ok,false);assert.deepEqual(copy(s),original);
 s.shipyardDock={station:'mars-earth-shipyard-01',phase:'docked'};const before=copy(s);
 assert.equal(r.buy(s,'mining-transport',()=>({ok:false,error:'Storage denied'})).ok,false);assert.deepEqual(copy(s),before);assert.equal(s.miningTransport,undefined);
 const slots=copy(s.shipEquipment.slots),instances=copy(s.shipEquipment.instances),money=s.latinum;
 let receipt;assert.ok(r.buy(s,'mining-transport',()=>{receipt=copy(s);return {ok:true};}).ok);
 assert.equal(money-s.latinum,f.api.model.price);assert.equal(receipt.miningTransport.owned,true);assert.equal(f.api.enabled(s),false);
 assert.deepEqual(copy(s.shipEquipment.slots),slots);assert.deepEqual(copy(s.shipEquipment.instances),instances);
 const purchased=copy(s);assert.equal(r.buy(s,'mining-transport',()=>({ok:true})).ok,false);assert.deepEqual(copy(s),purchased);
 assert.equal(w.nativeShipEquipment.grant(s,'mining-transport',{location:'slot',slot:1}).ok,false);
 assert.ok(w.nativeShipEquipment.changeHull(s,58).ok);assert.equal(f.api.owned(s),true);
 const loaded=await setup(copy(s));assert.equal(loaded.api.owned(loaded.state),true);assert.equal(loaded.api.enabled(loaded.state),false);
});

test('the switch requires purchase and saves ON/OFF atomically without modifying equipment',async()=>{
 const f=await setup(),s=f.state;assert.equal(f.api.setEnabled(s,true).ok,false);assert.ok(f.api.install(s).ok);
 f.window.nativeShipEquipment.ensure(s);const equipment=copy(s.shipEquipment);assert.equal(f.api.setEnabled(s,true,{save:()=>({ok:false,error:'Disk full'})}).ok,false);assert.equal(f.api.enabled(s),false);
 assert.ok(f.api.setEnabled(s,true,{save:()=>({ok:true})}).ok);assert.ok(f.api.enabled(s));assert.deepEqual(copy(s.shipEquipment),equipment);
 const loaded=await setup(copy(s));assert.ok(loaded.api.enabled(loaded.state));assert.ok(loaded.api.setEnabled(loaded.state,false).ok);assert.equal(loaded.api.enabled(loaded.state),false);
});

test('automatic collection waits for a completed player cut, consumes each pickup once and preserves discovery',async()=>{
 const f=await setup(),s=f.state;f.api.install(s);f.api.setEnabled(s,true);const rock=start(f);
 assert.equal(tick(f,1.77),null);assert.equal(s.minerals?.deuranium||0,0);assert.equal(f.combat.targetLabel(rock,s),'Unknown asteroid');
 const result=tick(f,.23);assert.ok(result?.ok);assert.equal(result.count,4);assert.equal(s.minerals.deuranium,4);assert.equal(s.asteroidOreDrops[rock.slotId],0);
 assert.equal(f.combat.targetLabel(rock,s),'Deuranium asteroid');assert.deepEqual(copy(s.miningTransport.pending),[]);
 assert.equal(f.combat.takeOre(s,rock,[0,1,2,3]).ok,false);assert.equal(tick(f,1),null);assert.equal(s.minerals.deuranium,4);
});

test('OFF retains player ore through reload; the normal range, pause, hull and landed gates all apply',async()=>{
 let f=await setup(),s=f.state;f.api.install(s);const rock=start(f);tick(f,2.3);
 assert.equal(s.asteroidOreDrops[rock.slotId],15);assert.equal(s.minerals?.deuranium||0,0);assert.equal(s.miningTransport.pending.length,1);
 f=await setup(copy(s));s=f.state;f.api.setEnabled(s,true);s.x=rock.x-361;
 assert.equal(tick(f,.3),null);assert.equal(s.asteroidOreDrops[rock.slotId],15);s.x=rock.x-100;
 s.landed=true;assert.equal(tick(f,.3),null);s.landed=false;
 s.hull=0;assert.equal(tick(f,.3),null);s.hull=100;
 f.window.nativePause.active=true;assert.equal(f.api.advance(s,.3),null);f.window.nativePause.active=false;
 assert.equal(tick(f,.3)?.count,4);assert.equal(s.asteroidOreDrops[rock.slotId],0);
});

test('partial cargo capacity leaves overflow in space and resumes after space is freed',async()=>{
 const f=await setup(),s=f.state;f.api.install(s);f.api.setEnabled(s,true);s.minerals={tritanium:49};const rock=start(f);
 assert.equal(tick(f,2.3)?.count,1);assert.equal(s.minerals.deuranium,1);assert.equal(s.asteroidOreDrops[rock.slotId],14);assert.equal(f.window.nativeShipEquipment.cargoUsed(s),50);
 assert.equal(tick(f,.3),null);assert.equal(s.minerals.deuranium,1);s.minerals.tritanium-=3;
 assert.equal(tick(f,.3)?.count,3);assert.equal(s.minerals.deuranium,4);assert.equal(s.asteroidOreDrops[rock.slotId],0);
});

test('NPC ore is left alone and dilithium uses the existing strategic reserve rules',async()=>{
 const f=await setup(),s=f.state;f.api.install(s);f.api.setEnabled(s,true);const npcRock=rockFor(f,'trellium');
 assert.ok(f.combat.completeMining(s,npcRock).ok);assert.equal(tick(f,.3),null);assert.equal(s.asteroidOreDrops[npcRock.slotId],15);assert.equal(s.minerals?.trellium||0,0);
 const rock=rockFor(f,'dilithium');s.minerals={tritanium:50};s.dilithium=20;f.window.nativeShipEquipment.grant(s,'mining-laser-focused',{location:'slot',slot:0});assert.ok(f.combat.completeMining(s,rock,null,{player:true}).ok);
 assert.equal(tick(f,.3)?.count,4);assert.equal(s.dilithium,24);assert.equal(f.window.nativeShipEquipment.cargoUsed(s),50);
 assert.equal(s.asteroidOreDrops[npcRock.slotId],15);
});

test('a saved fast cut queues and collects its ore on completion after reload',async()=>{
 let f=await setup();f.api.install(f.state);f.api.setEnabled(f.state,true);const rock=start(f);tick(f,.8);
 f=await setup(copy(f.state));assert.equal(f.state.miningTransport.pending.length,0);assert.equal(tick(f,1.2)?.count,4);
 assert.equal(f.state.asteroidOreDrops[rock.slotId],0);assert.equal(f.state.minerals.deuranium,4);
});
