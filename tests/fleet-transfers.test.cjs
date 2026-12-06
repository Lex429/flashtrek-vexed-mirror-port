const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=v=>JSON.parse(JSON.stringify(v)),saved=()=>({ok:true});
async function setup(){
 const f=await fixture({full:false,regional:true,repairs:true,economic:false}),s=f.state,w=f.window;
 for(const name of ['shipyard-refits','fleet-missions','fleet-outfitting','fleet-transfers'])vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/'+name+'.js','utf8'),f.context);
 Object.assign(s,{latinum:1000,deuranium:10,antimatter:80,food:10,minerals:{tritanium:20,trellium:5},solFreightHold:{5:8},localContracts:[]});
 const h=f.ship,p=w.nativeShipDefinitions.describe(s,s);Object.assign(h,{playerOwned:true,role:'player-fleet',shipType:7,system:s.system,x:p.x+100,y:p.y,hull:40,shields:25,phase:'holding',cargo:null,oreHold:0,repairDeuranium:0,credits:0});
 for(const key of ['shipEquipment','weaponLoadout','repairBay','task','journey','localLeg','navigationRequest'])delete h[key];
 w.nativeShipEquipment.ensure(s);w.nativeShipEquipment.ensure(s,h);f.api=w.nativeFleetTransfers;f.holder=h;return f;
}
test('transfers preserve the actual equipment copy, its upgrade, condition and recharge across both holders',async()=>{
 const {window:w,state:s,holder:h,api}=await setup(),owner=w.nativeShipEquipment;
 const item=owner.grant(s,1002).instance;owner.advanceWeaponGrade(s,item.id);item.readyAt=777;item.condition=63;
 const other=owner.grant(s,1002).instance,original=copy(item),name=owner.forInstance(item).name;
 assert.ok(api.move(s,h.id,{key:'equipment:'+item.id,direction:'to-fleet',quantity:1},saved).ok);
 assert.equal(s.shipEquipment.instances[item.id],undefined);assert.deepEqual(copy(h.shipEquipment.instances[item.id]),original);assert.ok(s.shipEquipment.instances[other.id]);
 const result=api.move(s,h.id,{key:'equipment:'+item.id,direction:'to-player',quantity:1},saved);
 assert.ok(result.ok);assert.deepEqual(copy(s.shipEquipment.instances[item.id]),original);assert.equal(owner.forInstance(s.shipEquipment.instances[item.id]).name,name);
 assert.equal(api.move(s,h.id,{key:'equipment:'+item.id,direction:'to-player',quantity:1},saved).ok,false);
 assert.ok(owner.inventoryLayout(s).cells.includes('equipment:'+item.id));assert.ok(!owner.inventoryLayout(s,h).cells.includes('equipment:'+item.id));
});
test('mixed materials, freight, funds and real repair supplies move conservatively and survive saved reload',async()=>{
 const {window:w,state:s,holder:h,api}=await setup();h.cargo={good:5,tons:3};
 for(const [key,quantity]of [['mineral:tritanium',4],['mineral:trellium',2],['supply:deuranium',3],['freight:5',2.5],['supply:antimatter',4],['supply:latinum',80]])assert.ok(api.move(s,h.id,{key,quantity,direction:'to-fleet'},saved).ok,key);
 assert.equal(h.repairDeuranium,3);assert.equal(s.deuranium,7);assert.equal(h.credits,80);assert.equal(s.latinum,920);
 assert.equal(w.nativeShipEquipment.cargoUsed(s,h),14.5);assert.equal(h.fleetStores.stacks['mineral:tritanium'],4);assert.equal(h.fleetStores.stacks['mineral:trellium'],2);
 assert.equal(h.fleetStores.stacks['supply:antimatter'],4);assert.equal(s.antimatter,76);
 assert.ok(api.move(s,h.id,{key:'freight:hold',quantity:1.25,direction:'to-player'},saved).ok);assert.equal(h.cargo.tons,1.75);assert.equal(s.solFreightHold[5],6.75);
 const restored=copy(h);s.civilianTraffic.ships[s.civilianTraffic.ships.indexOf(h)]=restored;
 assert.ok(api.items(s,restored).some(row=>row.key==='mineral:tritanium'&&row.amount===4));
 for(const [key,quantity]of [['mineral:tritanium',4],['mineral:trellium',2],['supply:deuranium',3],['freight:5',2.5],['supply:antimatter',4],['supply:latinum',80]])assert.ok(api.move(s,restored.id,{key,quantity,direction:'to-player'},saved).ok,key);
 assert.equal(s.minerals.tritanium,20);assert.equal(s.minerals.trellium,5);assert.equal(s.deuranium,10);assert.equal(s.latinum,1000);assert.equal(s.antimatter,80);assert.equal(s.solFreightHold[5],9.25);
});
test('an existing destination ID cannot overwrite another copy when transporting equipment',async()=>{
 const {window:w,state:s,holder:h,api}=await setup(),owner=w.nativeShipEquipment,item=owner.grant(s,1002).instance;
 item.readyAt=222;const oldId=item.id,duplicate=copy(item);duplicate.readyAt=333;
 h.shipEquipment.instances[item.id]=duplicate;h.shipEquipment.locker.push(item.id);
 const result=api.move(s,h.id,{key:'equipment:'+item.id,quantity:1},saved);assert.ok(result.ok);
 const received=h.shipEquipment.instances[result.destinationKey.slice(10)];assert.notEqual(received.id,oldId);assert.equal(received.readyAt,222);assert.equal(h.shipEquipment.instances[duplicate.id].readyAt,333);
});
test('capacity and stale quantities reject before charging; shared hull limits include stored fleet materials',async()=>{
 const {window:w,state:s,holder:h,api}=await setup();h.repairDeuranium=48;
 let before=copy(s);let q=api.quote(s,h.id,{key:'mineral:tritanium',quantity:3});assert.equal(q.maximum,2);assert.equal(q.ok,false);
 assert.equal(api.move(s,h.id,{key:'mineral:tritanium',quantity:3},saved).ok,false);assert.deepEqual(copy(s),before);
 assert.ok(api.move(s,h.id,{key:'mineral:tritanium',quantity:2},saved).ok);assert.equal(w.nativeShipEquipment.cargoUsed(s,h),50);
 assert.equal(api.move(s,h.id,{key:'supply:deuranium',quantity:1},saved).ok,false);
 for(const n of [0,-1,NaN,Infinity,10000])assert.equal(api.move(s,h.id,{key:'mineral:tritanium',quantity:n},saved).ok,false);
 assert.ok(api.move(s,h.id,{key:'mineral:tritanium',quantity:2,direction:'to-player'},saved).ok);
 assert.equal(w.nativeShipEquipment.cargoUsed(s,h),48);
});
test('fractional cargo dust remains owned, and tiny overdraw cannot manufacture a remainder',async()=>{
 const {state:s,holder:h,api}=await setup();s.minerals={};s.solFreightHold={};s.deuranium=0;
 h.cargo={good:5,tons:1.00000000001};h.fleetStores={version:1,stacks:{'mineral:tritanium':1.00000000001}};
 for(const key of ['freight:hold','mineral:tritanium']){
  assert.ok(api.move(s,h.id,{key,quantity:1,direction:'to-player'},saved).ok);
  const remaining=api.items(s,h).find(row=>row.key===key).amount;assert.ok(remaining>0&&remaining<1e-9);
  const before=copy(s);assert.equal(api.move(s,h.id,{key,quantity:remaining+1e-12,direction:'to-player'},saved).ok,false);assert.deepEqual(copy(s),before);
  assert.ok(api.move(s,h.id,{key,quantity:remaining,direction:'to-player'},saved).ok);
 }
 assert.equal(s.solFreightHold[5],1.00000000001);assert.equal(s.minerals.tritanium,1.00000000001);assert.equal(h.cargo,null);assert.deepEqual(copy(h.fleetStores.stacks),{});
});
test('fitted items, deployed DOTs, contract cargo, remote ships and funded jobs remain protected',async()=>{
 const {window:w,state:s,holder:h,api}=await setup(),owner=w.nativeShipEquipment,key='equipment:'+s.shipEquipment.slots.weapon[0];
 assert.match(api.quote(s,h.id,{key}).error,/Unequip/);
 s.localContracts=[{id:1,good:5,tons:2}];assert.match(api.quote(s,h.id,{key:'contract:1'}).error,/Contract/);
 const drone=owner.grant(s,'basic-dot').instance;drone.phase='launched';assert.match(api.quote(s,h.id,{key:'equipment:'+drone.id}).error,/DOT/);
 h.task={kind:'fleet-haul',status:'active'};assert.match(api.status(s,h.id).error,/finish/);delete h.task;
 h.task={kind:'freight',status:'active',id:'paid:1'};const reserved=copy(s);assert.equal(api.move(s,h.id,{key:'supply:latinum',quantity:10},saved).ok,false);assert.deepEqual(copy(s),reserved);delete h.task;
 h.x+=5000;assert.match(api.status(s,h.id).error,/range/);h.x-=5000;h.system=99;assert.match(api.status(s,h.id).error,/same system/);
 h.system=s.system;h.playerOwned=false;assert.equal(api.status(s,h.id).ok,false);
});
test('failed and throwing verified saves restore both real inventories and their saved presentation positions',async()=>{
 const {window:w,state:s,holder:h,api}=await setup(),item=w.nativeShipEquipment.grant(s,1003).instance;
 w.nativeShipEquipment.inventoryLayout(s);w.nativeShipEquipment.inventoryLayout(s,h);
 for(const key of ['mineral:tritanium','equipment:'+item.id])for(const save of [()=>({ok:false,error:'Disk full'}),()=>{throw Error('Storage denied');}]){
  const before=copy(s);const result=api.move(s,h.id,{key,quantity:1},save);assert.equal(result.ok,false);assert.deepEqual(copy(s),before);
 }
});
