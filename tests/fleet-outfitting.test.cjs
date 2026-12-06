const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs'),copy=v=>JSON.parse(JSON.stringify(v));
async function setup(){
 const f=await fixture({full:false,regional:true,repairs:true,economic:false}),s=f.state,w=f.window;
 for(const name of ['shipyard-refits','fleet-missions','fleet-outfitting'])vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/'+name+'.js','utf8'),f.context);
 Object.assign(s,{latinum:1000000,dilithium:1000,minerals:{trellium:1000,tritanium:1000,gallicite:1000,benamite:1000,deuranium:1000},shipyardDock:{station:'mars-earth-shipyard-01',phase:'docked'}});
 const holder=f.ship;Object.assign(holder,{playerOwned:true,role:'player-fleet',shipType:7,x:s.x+150,y:s.y,hull:40,shields:25,cargo:{good:5,tons:3},repairDeuranium:4});
 delete holder.shipEquipment;delete holder.weaponLoadout;delete holder.repairBay;delete holder.task;delete holder.journey;
 const eq=w.nativeShipEquipment.ensure(s,holder);w.nativeShipEquipment.ensure(s);
 const first=w.nativeShipEquipment.grant(s,1002,{holder}).instance,second=w.nativeShipEquipment.grant(s,1002,{holder}).instance;first.readyAt=111;
 f.api=w.nativeFleetOutfitting;f.holder=holder;f.first=first;f.second=second;return f;
}
test('fleet fitting and saved item positions operate on the selected holder without changing the flagship or duplicate',async()=>{
 const {window:w,state:s,holder:h,api,first}=await setup(),player=copy(s.shipEquipment),eq=h.shipEquipment,layout=w.nativeShipEquipment.inventoryLayout(s,h);
 assert.ok(layout.cells.includes('freight:hold')&&layout.cells.includes('supply:deuranium'));
 const from={type:'cell',index:layout.cells.indexOf('equipment:'+first.id),key:'equipment:'+first.id};
 assert.ok(api.move(s,h.id,{from,to:{type:'slot',category:'weapon',index:1}},()=>({ok:true})).ok);
 assert.equal(eq.slots.weapon[1],first.id);assert.equal(eq.instances[first.id].readyAt,111);assert.deepEqual(copy(s.shipEquipment),player);assert.equal(h.cargo.tons,3);
 const before=copy(s);assert.equal(api.move(s,h.id,{from:{type:'slot',category:'weapon',index:1},to:{type:'cell',index:8}},()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(copy(s),before);
});
test('weapon, engine and shield refits charge the commander and improve only the selected real hull',async()=>{
 const {window:w,state:s,holder:h,api,first,second}=await setup(),player=copy(s.shipEquipment),playerHull=s.hull,playerShields=s.shields,base=w.nativeShipDefinitions.forEntity(s,h);
 const q=w.nativeShipyardRefits.weaponQuote(s,first.id,{holder:h}),money=s.latinum;
 assert.ok(api.upgrade(s,h.id,'equipment:'+first.id,()=>({ok:true})).ok);assert.equal(s.latinum,money-q.price);
 assert.equal(w.nativeShipEquipment.weaponGrade(first),1);assert.equal(w.nativeShipEquipment.weaponGrade(second),0);assert.equal(first.readyAt,111);
 for(const kind of ['engine','shield','hull'])assert.ok(api.upgrade(s,h.id,kind,()=>({ok:true})).ok,kind);
 const after=w.nativeShipDefinitions.forEntity(s,h);assert.ok(after.movement.maxSpeed>base.movement.maxSpeed&&after.shields>base.shields&&after.hull>base.hull);
 assert.ok(Math.abs(h.hull/after.hull-40/base.hull)<1e-9);assert.equal(s.hull,playerHull);assert.equal(s.shields,playerShields);assert.deepEqual(copy(s.shipEquipment),player);
 const before=copy(s);assert.equal(api.upgrade(s,h.id,'equipment:'+first.id,()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(copy(s),before);
});
test('device repairs consume command materials but restore only the selected fleet engine or shield',async()=>{
 const {window:w,state:s,holder:h,api}=await setup(),eq=h.shipEquipment,engine=eq.instances[eq.slots.engineering[0]],shield=eq.instances[eq.slots.shield[0]];
 engine.condition=40;shield.condition=30;h.shields=0;const hp=s.shields;
 for(const item of [engine,shield]){const q=w.nativeShipRepairs.deviceRepairQuote(s,item.id,{holder:h}),held=s.minerals[q.currency];assert.ok(api.repair(s,h.id,item.id,()=>({ok:true})).ok);assert.equal(s.minerals[q.currency],held-q.cost);assert.equal(item.condition,100);}
 assert.ok(h.shields>0);assert.equal(s.shields,hp);
 engine.condition=50;const before=copy(s);assert.equal(api.repair(s,h.id,engine.id,()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(copy(s),before);
});
test('remote hulls, foreign holders and paid work cannot be refitted through the fleet screen',async()=>{
 const {state:s,holder:h,api,first}=await setup();h.system=2;let before=copy(s);assert.equal(api.upgrade(s,h.id,'engine',()=>({ok:true})).ok,false);assert.deepEqual(copy(s),before);
 h.system=1;h.task={kind:'fleet-haul',status:'active'};before=copy(s);assert.equal(api.upgrade(s,h.id,'equipment:'+first.id,()=>({ok:true})).ok,false);assert.deepEqual(copy(s),before);
 delete h.task;h.playerOwned=false;before=copy(s);assert.equal(api.move(s,h.id,{from:{type:'cell',index:0},to:{type:'cell',index:1}},()=>({ok:true})).ok,false);assert.deepEqual(copy(s),before);
});
