const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const root='html-games/broken-mirror-port/',source=file=>fs.readFileSync(root+file,'utf8');
const options={regional:true,access:true,repairs:true,population:true,factions:true,solTraffic:true};
const copy=value=>JSON.parse(JSON.stringify(value));
const possessions=s=>JSON.stringify(s.civilianTraffic.ships.map(h=>({id:h.id,type:h.shipType,credits:h.credits,cargo:h.cargo,ore:h.oreHold,supplies:h.repairDeuranium,equipment:h.shipEquipment,weapons:h.weaponLoadout})).sort((a,b)=>a.id-b.id));
const balances=s=>JSON.stringify(Object.entries(s.civilianTraffic.life.markets).map(([id,m])=>({id,credits:m.credits,stock:m.stock})));
const based=h=>h.operatingBase??h.stationSystem;
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,`${a} != ${b}`);
function install(f){vm.runInContext(source('sol-traffic.js'),f.context);return f.window.nativeSolTraffic;}

test('fresh Sol has six common purchasable residents plus nine company tugs',async()=>{
 const f=await fixture(options),{state:s,window:w}=f,p=w.nativeSolTraffic;
 assert.equal(s.civilianTraffic.ships.length,840);assert.equal(s.civilianTraffic.ships.filter(h=>h.shipType===58).length,70);
 assert.deepEqual(copy(w.nativeCivilianPopulation.plan(s).find(r=>r.system===1)),{system:1,total:6,medical:1,ordinary:5});
 p.reconcile(s,{force:true});
 const local=s.civilianTraffic.ships.filter(h=>based(h)===1);
 assert.equal(local.length,6);assert.equal(local.filter(h=>h.shipType===58).length,1);
 assert.ok(local.every(h=>p.resident(h)&&p.allows(h.shipType)));
 assert.equal(s.solEconomy.freighters.length,9);
 vm.runInContext(source('ship-construction.js'),f.context);
 const yard=w.nativeShipConstruction;
 for(const id of p.common){assert.ok(yard.catalog(s).some(h=>h.id===id),`Sol does not sell ${id}`);assert.ok(yard.requiredLevel(id)<=3);}
 for(const id of [4,33,34,35,36,37,38,49,60,416,433,440,441,442,443,444,445,450,52,55])assert.equal(p.allows(id),false,`Rare/foreign ${id} allowed`);
 assert.equal(p.permits(s,{shipType:60,playerOwned:true},1),true);
 assert.equal(p.permitsRescue({shipType:58,solFleetResident:true},4),false);
 assert.equal(p.permitsRescue({shipType:58},1),true);
 assert.equal(p.permitsRescue({shipType:60},1),false);
 for(const row of w.nativeCivilianPopulation.plan(s))assert.ok(s.civilianTraffic.ships.some(h=>h.shipType===58&&h.medicalRegion===row.system));
});

test('old crowded saves move excess crews through real journeys without changing their ships or possessions',async()=>{
 const f=await fixture({...options,solTraffic:false}),{state:s,lives}=f;
 assert.ok(s.civilianTraffic.ships.filter(h=>based(h)===1).length>30);
 const p=install(f),before=possessions(s),money=balances(s),ids=s.civilianTraffic.ships.map(h=>h.id),points=new Map(s.civilianTraffic.ships.map(h=>[h.id,lives.galaxyPosition(s,h)]));
 const result=p.reconcile(s,{force:true});assert.ok(result.moved>20);
 assert.equal(s.civilianTraffic.ships.filter(h=>based(h)===1).length,6);
 assert.deepEqual(s.civilianTraffic.ships.map(h=>h.id),ids);assert.equal(possessions(s),before);assert.equal(balances(s),money);
 const leaving=s.civilianTraffic.ships.filter(h=>h.task?.requirements?.solTransfer);
 for(const h of leaving){assert.ok(h.journey);assert.notEqual(h.journey.destination,1);const a=points.get(h.id),b=lives.galaxyPosition(s,h);near(a.x,b.x);near(a.y,b.y);}
 const chosen=copy(s.civilianTraffic.solFleet.residents);
 p.reconcile(s,{force:true});assert.deepEqual(copy(s.civilianTraffic.solFleet.residents),chosen);assert.equal(possessions(s),before);
 const r=await fixture({...options,saved:copy(s)});r.window.nativeSolTraffic.reconcile(r.state,{force:true});
 assert.deepEqual(copy(r.state.civilianTraffic.solFleet.residents),chosen);assert.equal(possessions(r.state),before);
});

test('an inbound unsupported ship turns around at its actual position and releases its purchasing escrow',async()=>{
 const f=await fixture({...options,solTraffic:false}),{state:s,lives,window:w}=f;
 const h=s.civilianTraffic.ships.find(h=>h.shipType!==58&&based(h)!==1&&w.nativeShipDefinitions.forEntity(s,h,{category:'civilian'}).cargo>=4);
 assert.ok(h);lives.interrupt(s,h,'Inbound fixture');h.credits=5000;
 const start=lives.startDelivery(s,h.id,{fromSystem:h.system,fromPort:0,toSystem:1,toPort:3,good:5,tons:4});assert.equal(start.ok,true);
 // Stop at a legitimate checkpoint after the owner has bought and loaded goods.
 let elapsed=0;while(!h.journey&&elapsed<600){f.step(.25);elapsed+=.25;}
 assert.ok(h.journey);assert.equal(h.journey.destination,1);assert.ok(h.cargo?.tons>0);
 w.nativeSimulation.advance(s,Math.min(1,h.journey.duration/4));
 const point=lives.galaxyPosition(s,h),before=possessions(s),money=balances(s),oldJob=h.task.id,p=install(f);
 p.reconcile(s,{force:true});
 assert.equal(possessions(s),before);assert.equal(balances(s),money);assert.ok(h.journey);assert.notEqual(h.journey.destination,1);
 assert.equal(s.civilianTraffic.life.reservations[oldJob],undefined);
 const after=lives.galaxyPosition(s,h);near(point.x,after.x);near(point.y,after.y);
 for(const m of Object.values(s.civilianTraffic.life.markets))assert.ok(m.fundsReserved>=0&&m.fundsReserved<=m.credits+.00001);
});

test('Sol traffic restrictions reject new visitor contracts before reserving stock or money',async()=>{
 const f=await fixture(options),{state:s,lives,window:w}=f;w.nativeSolTraffic.reconcile(s,{force:true});
 const h=s.civilianTraffic.ships.find(h=>based(h)!==1&&h.shipType!==58);
 const before=balances(s),reservations=JSON.stringify(s.civilianTraffic.life.reservations);
 const result=lives.startDelivery(s,h.id,{fromSystem:h.system,fromPort:0,toSystem:1,toPort:3,good:5,tons:4});
 assert.equal(result.ok,false);assert.match(result.error,/permitted/);assert.equal(balances(s),before);assert.equal(JSON.stringify(s.civilianTraffic.life.reservations),reservations);
 const resident=s.civilianTraffic.ships.find(h=>h.shipType===12&&based(h)===1);
 assert.equal(lives.startDelivery(s,resident.id,{fromSystem:1,fromPort:resident.port,toSystem:1,toPort:resident.port===3?4:3,good:5,tons:4}).ok,true);
 h.playerOwned=true;assert.equal(w.nativeSolTraffic.permits(s,h,1),true);
});

test('a legacy mining expedition inbound to Sol is not mistaken for an outbound trip to its refinery',async()=>{
 const f=await fixture({...options,solTraffic:false}),{state:s,lives,window:w}=f;
 const h=s.civilianTraffic.ships.find(h=>based(h)!==1&&h.shipType!==58),home=based(h);
 assert.equal(lives.transfer(s,h,1,'Legacy expedition fixture'),true);assert.equal(h.journey.destination,1);
 h.task.kind='mining';h.task.destination={system:home,port:0};h.task.requirements={miningSystem:1,rockId:0};
 s.civilianTraffic.life.reservations['rock:0']={owner:h.id,taskId:h.task.id};h.miningReservation=0;
 w.nativeSimulation.advance(s,1);const before=lives.galaxyPosition(s,h),p=install(f);
 p.reconcile(s,{force:true});assert.notEqual(h.journey.destination,1);assert.equal(h.task.kind,'reposition');
 assert.equal(s.civilianTraffic.life.reservations['rock:0'],undefined);
 const after=lives.galaxyPosition(s,h);near(before.x,after.x);near(before.y,after.y);
});

test('player ships and crews under active repair retain their state during migration',async()=>{
 const f=await fixture({...options,solTraffic:false}),{state:s,lives,window:w}=f,owned=lives.find(s,2),target=lives.find(s,3);
 owned.playerOwned=true;owned.fleetOrder={mode:'hold'};owned.shipType=60;
 lives.interrupt(s,target,'disabled');target.hull=10;target.repairDeuranium=20;
 const ref=w.nativeShipRepairs.ref('civilian',target),mission=w.nativeShipRepairs.launch(s,ref,ref);assert.ok(mission);
 const a=JSON.stringify(owned),point=lives.galaxyPosition(s,target),p=install(f);
 p.reconcile(s,{force:true});assert.equal(JSON.stringify(owned),a);assert.equal(mission.status,'active');assert.equal(target.journey,undefined);
 assert.deepEqual(copy(lives.galaxyPosition(s,target)),copy(point));assert.equal(target.hull,10);
});

test('ordinary ongoing work keeps the Sol roster stable and does not refill Sol with visiting fleets',async()=>{
 const f=await fixture({...options,corridors:true}),{state:s,window:w}=f,p=w.nativeSolTraffic;p.reconcile(s,{force:true});
 const ids=copy(s.civilianTraffic.solFleet.residents),seen=new Set();
 for(let i=0;i<1200;i++){
  f.step(.25);
  if(i%20===0){
   assert.deepEqual(copy(s.civilianTraffic.solFleet.residents),ids);
   for(const h of s.civilianTraffic.ships){
    if(h.system===1&&!h.journey){seen.add(h.id);assert.ok(p.resident(h),`Visitor ${h.id}/${h.shipType} in Sol`);assert.ok(p.allows(h.shipType));}
    if(h.journey?.destination===1)assert.ok(p.resident(h),`Inbound visitor ${h.id}`);
   }
  }
 }
 assert.ok(seen.size>0);assert.ok(seen.size<=6);assert.equal(s.civilianTraffic.ships.length,840);
});
