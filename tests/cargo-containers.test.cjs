const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value)),save=()=>({ok:true});
async function setup(saved){
  const f=await fixture({full:false,economic:false,regional:true,saved}),w=f.window,s=f.state;
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/cargo-containers.js'),'utf8'),f.context);
  if(!saved)Object.assign(s,{shipType:7,system:1,x:90000,y:90000,hull:50,phase:'flight',landed:false,localCruise:null,arrivalApproach:null,antimatter:60,food:12,deuranium:0,dilithium:20,minerals:{iron:10},solFreightHold:{5:8},localContracts:[]});
  w.nativeShipEquipment.ensure(s);w.nativeShipEquipment.inventoryLayout(s);
  return {...f,cargo:w.nativeCargoContainers};
}
test('every ordinary inventory stack transports into a sealed saved container and back exactly once',async()=>{
  const {state:s,cargo,window:w}=await setup();
  for(const key of ['supply:antimatter','supply:food','supply:dilithium','mineral:iron','freight:5']){
    const original=cargo.quote(s,key).amount,used=w.nativeShipEquipment.cargoUsed(s),result=cargo.drop(s,key,2.5,{save});
    assert.equal(result.ok,true);assert.equal(cargo.quote(s,key).amount,original-2.5);
    assert.equal(cargo.available(s)[0].art,cargo.art.cargo);assert.equal(cargo.available(s)[0].amount,2.5);
    if(/^(mineral|freight):/.test(key))assert.equal(w.nativeShipEquipment.cargoUsed(s),used-2.5);
    assert.equal(cargo.recover(s,result.id,{save}).quantity,2.5);assert.equal(cargo.quote(s,key).amount,original);
    assert.equal(cargo.recover(s,result.id,{save}).ok,false);assert.equal(s.cargoContainers.items.length,0);
  }
});
test('normal holds recover only what fits and retain the remainder, including tiny quantities',async()=>{
  const {state:s,cargo,window:w}=await setup(),out=cargo.drop(s,'mineral:iron',10,{save});
  s.deuranium=w.nativeShipDefinitions.forEntity(s).cargo-w.nativeShipEquipment.cargoUsed(s)-3;
  assert.equal(cargo.recover(s,out.id,{save}).quantity,3);assert.equal(s.cargoContainers.items[0].amount,7);
  assert.equal(cargo.recover(s,out.id,{save}).ok,false);s.deuranium-=7;
  assert.equal(cargo.recover(s,out.id,{save}).quantity,7);assert.equal(s.minerals.iron,10);
  const tiny=cargo.drop(s,'supply:food',1e-10,{save});assert.equal(cargo.recover(s,tiny.id,{save}).quantity,1e-10);
});
test('stored hardware retains its identity, damage, upgrades and recharge; fitting is protected',async()=>{
  const {state:s,cargo,window:w}=await setup(),eq=w.nativeShipEquipment.ensure(s),engine=eq.slots.engineering[0];
  assert.equal(cargo.drop(s,'equipment:'+engine,1,{save}).ok,false);
  assert.equal(w.nativeShipEquipment.move(s,{category:'engineering',fromType:'slot',fromIndex:0,toType:'locker',toIndex:eq.locker.length}).ok,true);
  const item=eq.instances[engine];item.condition=27;item.upgrades={level:3};item.readyAt=123.75;
  const count=Object.keys(eq.instances).length,out=cargo.drop(s,'equipment:'+engine,1,{save});assert.equal(out.ok,true);
  const pod=s.cargoContainers.items[0];assert.equal(pod.holder.shipEquipment.instances[engine],item);
  assert.equal(Object.keys(pod.holder.shipEquipment.instances).length,1);assert.equal(cargo.available(s)[0].art,cargo.art.equipment);
  assert.equal(eq.instances[engine],undefined);assert.equal(cargo.recover(s,out.id,{save}).ok,true);
  assert.equal(eq.instances[engine],item);assert.equal(item.condition,27);assert.deepEqual(item.upgrades,{level:3});assert.equal(item.readyAt,123.75);
  assert.equal(Object.keys(eq.instances).length,count);assert.equal(eq.locker.includes(engine),true);
});
test('a destroyed stored DOT can be stored and recovered without being repaired or cloned',async()=>{
  const {state:s,cargo,window:w}=await setup(),eq=w.nativeShipEquipment.ensure(s),id=eq.slots.repairDrone[0],dot=eq.instances[id];
  assert.ok(dot);dot.phase='destroyed';dot.hull=0;
  w.nativeShipEquipment.move(s,{category:'repairDrone',fromType:'slot',fromIndex:0,toType:'locker',toIndex:eq.locker.length});
  const out=cargo.drop(s,'equipment:'+id,1,{save});assert.equal(out.ok,true);assert.equal(cargo.recover(s,out.id,{save}).ok,true);
  assert.equal(eq.instances[id],dot);assert.equal(dot.hull,0);assert.equal(dot.phase,'destroyed');
});
test('failed verified writes roll back the inventory, world container, arrangement and equipment owners',async()=>{
  const {state:s,cargo,window:w}=await setup(),eq=w.nativeShipEquipment.ensure(s);
  const item=w.nativeShipEquipment.grant(s,1).instance;w.nativeShipEquipment.inventoryLayout(s);
  for(const key of ['mineral:iron','equipment:'+item.id]){
    const before=copy(s),failed=cargo.drop(s,key,1,{save:()=>({ok:false,error:'Quota exhausted'})});
    assert.equal(failed.ok,false);assert.match(failed.error,/Quota/);assert.deepEqual(copy(s),before);
    const out=cargo.drop(s,key,1,{save});assert.equal(out.ok,true);const dropped=copy(s);
    assert.equal(cargo.recover(s,out.id,{save:()=>{throw Error('Denied');}}).ok,false);assert.deepEqual(copy(s),dropped);
    assert.equal(cargo.recover(s,out.id,{save}).ok,true);
  }
});
test('containers keep global locations across systems, coast on shared paused time and survive reload',async()=>{
  let {state:s,cargo,window:w}=await setup();const out=cargo.drop(s,'freight:5',8,{save}),pose=cargo.available(s)[0];
  const before=JSON.stringify(s);cargo.available(s);cargo.status(s,out.id);assert.equal(JSON.stringify(s),before);
  w.nativeSimulation.advance(s,10);const moved=cargo.available(s)[0];assert.ok(Math.hypot(moved.gx-pose.gx,moved.gy-pose.gy)>1);
  w.nativeShipInventory.active=true;w.nativeSimulation.advance(s,30);assert.equal(cargo.available(s)[0].gx,moved.gx);w.nativeShipInventory.active=false;
  s.system=2;const elsewhere=cargo.available(s)[0];assert.equal(elsewhere.gx,moved.gx);assert.equal(elsewhere.gy,moved.gy);assert.equal(cargo.status(s,out.id).ok,false);
  ({state:s,cargo,window:w}=await setup(copy(s)));assert.equal(cargo.available(s)[0].gx,moved.gx);
  s.system=1;assert.equal(cargo.recover(s,out.id,{save}).ok,true);assert.equal(s.solFreightHold[5],8);
});
test('delivery cargo, assigned section weapons, landed ships and invalid quantities cannot be dropped',async()=>{
  const {state:s,cargo,window:w}=await setup(),item=w.nativeShipEquipment.grant(s,1).instance;
  s.prometheusLoadouts={plans:{top:{weapon:[item.id]}}};assert.equal(cargo.quote(s,'equipment:'+item.id).ok,false);
  delete s.prometheusLoadouts;assert.equal(cargo.drop(s,'contract:paid',1,{save}).ok,false);
  for(const amount of [NaN,Infinity,0,-1,11])assert.equal(cargo.drop(s,'mineral:iron',amount,{save}).ok,false);
  const before=copy(s);s.landed=true;assert.equal(cargo.drop(s,'mineral:iron',1,{save}).ok,false);s.landed=false;assert.deepEqual(copy(s),before);
});
test('Dev kit allowances and weightless reserves follow the existing cargo policy',async()=>{
  const {state:s,cargo,window:w}=await setup();s.devMode=true;s.devCargoKit={version:1,freight:{5:8},minerals:{iron:10}};
  const out=cargo.drop(s,'mineral:iron',10,{save});s.deuranium=1000;s.solFreightHold[4]=w.nativeShipDefinitions.forEntity(s).cargo;
  assert.equal(cargo.recover(s,out.id,{save}).quantity,10);assert.equal(s.minerals.iron,10);
  const reserve=cargo.drop(s,'supply:deuranium',50,{save});assert.equal(cargo.recover(s,reserve.id,{save}).quantity,50);
});
test('enabled automatic mining transport leaves manual storage containers alone',async()=>{
  const {state:s,cargo,window:w,context}=await setup();
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/mining-transport.js'),'utf8'),context);
  const out=cargo.drop(s,'mineral:iron',4,{save}),before=copy(s.cargoContainers);
  assert.equal(w.nativeMiningTransport.install(s).ok,true);assert.equal(w.nativeMiningTransport.setEnabled(s,true).ok,true);
  for(let i=0;i<10;i++){w.nativeSimulation.advance(s,.25);w.nativeMiningTransport.advance(s,.25);}
  assert.deepEqual(copy(s.cargoContainers),before);assert.equal(s.minerals.iron,6);
  assert.equal(cargo.recover(s,out.id,{save}).ok,true);assert.equal(s.minerals.iron,10);
});
