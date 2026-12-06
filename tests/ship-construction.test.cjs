const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const plain=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
 const f=await fixture({saved,full:false,economic:false,regional:true,access:true,corridors:true,factions:true,orion:true,shipyards:true});
 for(const path of ['flashtrek-broken-mirror/ship-construction.js','broken-mirror-port/ship-construction.js','broken-mirror-port/fleet-missions.js','broken-mirror-port/ship-looting.js'])vm.runInContext(fs.readFileSync('html-games/'+path,'utf8'),f.context);
 const {state:s,window:w}=f;f.owner=w.nativeShipConstruction;
 if(!saved){Object.assign(s,{latinum:1000000,devMode:false});Object.assign(s,f.owner.position(s));}
 return f;
}

test('Federation construction only offers its own hulls and rejects foreign builds at every facility level, including in Dev',async()=>{
 const {state:s,owner:o,window:w}=await setup(),federation=new Set(w.nativeFederationShips.ids);
 const excluded=new Set([47,426,433,435,438,439,440,441,442,443,444]);
 const expected=w.VexedMirrorWorld.ships.filter(h=>federation.has(h.id)&&!h.devOnly&&!excluded.has(h.id)).map(h=>h.id);
 assert.deepEqual(plain(o.catalog(s).map(h=>h.id)),plain(expected));
 for(let level=1;level<=6;level++){
  for(const dev of [false,true]){
   s.devMode=dev;const before=JSON.stringify(s);
   for(const type of [16,17,18,26]){
    assert.equal(o.quote(s,type).ok,false);assert.equal(o.order(s,{shipType:type},()=>({ok:true})).ok,false);
    assert.equal(JSON.stringify(s),before,'A foreign order cannot spend or mutate state');
   }
  }
  if(level<6)assert.equal(o.upgradeFacility(s,{level:level+1},()=>({ok:true})).ok,true);
 }
 assert.ok(o.quote(s,58).unlocked,'Federation medical hulls remain available despite their separate NPC role');
});

test('excluded hulls cannot be ordered or unlocked at any rank, in Dev or through legacy blueprint grants',async()=>{
 const {state:s,owner:o}=await setup(),excluded=[47,426,433,435,438,439,440,441,442,443,444];
 for(let level=1;level<=6;level++){
  assert.ok(o.facilityUpgrade(s).unlocks.every(h=>!excluded.includes(h.id)));
  for(const dev of [false,true]){
   s.devMode=dev;const before=JSON.stringify(s);
   for(const shipType of excluded){
    assert.equal(o.blueprint(shipType),null);assert.equal(o.quote(s,shipType).ok,false);
    assert.equal(o.order(s,{shipType},()=>{throw Error('Rejected designs must not save');}).ok,false);
   }
   assert.equal(JSON.stringify(s),before);
  }
  s.devMode=false;if(level<6)assert.ok(o.upgradeFacility(s,{level:level+1},()=>({ok:true})).ok);
 }
 for(const id of [10,34,36])assert.equal(o.quote(s,id).unlocked,true);
 s.shipConstruction.facility.legacyBlueprints=[34,...excluded];const before=JSON.stringify(s);
 assert.deepEqual(plain(o.facility(s).legacyBlueprints),[34]);
 for(const shipType of excluded)assert.equal(o.order(s,{shipType},()=>({ok:true})).ok,false);
 assert.equal(JSON.stringify(s),before);
});

test('ship purchases follow the facility level, including in Dev, without spending money on locked orders',async()=>{
 const {state:s,owner:o}=await setup();
 assert.equal(o.facility(s).level,1);const before=JSON.stringify(s);
 for(const h of o.catalog(s)){
  const q=o.quote(s,h.id);assert.equal(q.requiredLevel,o.blueprint(h).level);assert.equal(q.unlocked,q.requiredLevel===1);
  if(q.requiredLevel>1){assert.equal(o.order(s,{shipType:h.id},()=>({ok:true})).ok,false);assert.equal(JSON.stringify(s),before);}
 }
 s.devMode=true;assert.equal(o.order(s,{shipType:35},()=>({ok:true})).ok,false,'Dev commissions still require the facility upgrade');
 assert.equal(o.facility(s).level,1);
 const money=s.latinum;assert.equal(o.upgradeFacility(s,{level:2},()=>({ok:true})).ok,true);assert.equal(s.latinum,money);assert.equal(o.facility(s).level,2);
 assert.equal(o.order(s,{shipType:5},()=>({ok:true})).order.price,0,'Dev purchases use the same unlocked rows without charging');
});

test('Tug II replaces Oberth at rank two, charges its own price and unlocks only once; only the main Intrepid is sold',async()=>{
 const {state:s,owner:o}=await setup();
 assert.deepEqual(plain(o.catalog(s).filter(h=>h.name==='Intrepid Class').map(h=>h.id)),[36]);
 assert.equal(o.quote(s,10).unlocked,false);assert.equal(o.requiredLevel(10),2);
 assert.ok(o.facilityUpgrade(s).unlocks.some(h=>h.id===10));assert.equal(o.quote(s,47).ok,false);
 assert.ok(o.upgradeFacility(s,{level:2},()=>({ok:true})).ok);
 const q=o.quote(s,10),money=s.latinum;assert.equal(q.price,14800);assert.equal(q.hull.cargo,2400);
 const purchase=o.order(s,{shipType:10},()=>({ok:true}));assert.equal(purchase.ok,true);assert.equal(purchase.order.shipType,10);assert.equal(s.latinum,money-14800);
 for(let level=3;level<=6;level++){
  assert.ok(o.facilityUpgrade(s).unlocks.every(h=>![10,47,438].includes(h.id)));
  assert.ok(o.upgradeFacility(s,{level},()=>({ok:true})).ok);
 }
 assert.equal(o.catalog(s).filter(h=>h.id===10).length,1);assert.equal(o.quote(s,36).unlocked,true);
});

test('facility upgrades are sequential, charged once, verified and persistent independently of the flagship',async()=>{
 let f=await setup(),{state:s,owner:o}=f;const initial=s.latinum,prices=[];
 assert.equal(o.upgradeFacility(s,{level:3},()=>({ok:true})).ok,false);
 for(let level=2;level<=6;level++){
  const q=o.facilityUpgrade(s);assert.equal(q.next.level,level);prices.push(q.price);
  const result=o.upgradeFacility(s,{level,requestId:'facility-'+level},()=>({ok:true}));assert.equal(result.ok,true);assert.equal(o.facility(s).level,level);
  const money=s.latinum;assert.equal(o.upgradeFacility(s,{level,requestId:'facility-'+level},()=>({ok:true})).repeated,true);assert.equal(s.latinum,money);
  assert.equal(o.upgradeFacility(s,{level},()=>({ok:true})).ok,false,'A stale request cannot buy the next upgrade');
 }
 assert.equal(s.latinum,initial-prices.reduce((a,b)=>a+b,0));assert.equal(s.shipConstruction.facility.spent,prices.reduce((a,b)=>a+b,0));
 assert.equal(o.facilityUpgrade(s).next,null);assert.equal(o.upgradeFacility(s,{},()=>({ok:true})).ok,false);
 assert.ok(o.catalog(s).every(h=>o.quote(s,h.id).unlocked));
 s.shipType=6;f=await setup(plain(s));assert.equal(f.owner.facility(f.state).level,6);assert.equal(f.state.shipConstruction.facility.history.length,5);
});

test('role paths cover the selected roster, give stronger combat choices at each rank, and never require owning the preceding hull',async()=>{
 const {state:s,owner:o}=await setup(),ships=o.catalog(s);let defence=0;
 for(let rank=1;rank<=6;rank++){
  const cargoShips=ships.filter(h=>o.blueprint(h).branch==='cargo'&&o.requiredLevel(h)===rank),combat=ships.filter(h=>o.blueprint(h).branch==='combat'&&o.requiredLevel(h)===rank);
  assert.equal(cargoShips.length>0,rank<6);const fighting=Math.max(...combat.map(h=>h.hull+h.shields));assert.ok(fighting>defence);defence=fighting;
 }
 for(const h of ships){const p=o.blueprint(h);assert.ok(o.branches.some(b=>b.id===p.branch));if(p.parent){assert.equal(o.blueprint(p.parent).branch,p.branch);assert.ok(o.requiredLevel(p.parent)<p.level);const change=o.comparison(h);assert.ok(change.deltas.some(d=>d.value>0));}}
 assert.equal(o.blueprint(58).role,'Medical response');assert.equal(o.blueprint(10).level,2);assert.equal(o.blueprint(34).level,4);assert.equal(o.blueprint(36).level,4);
 s.devMode=true;for(let level=2;level<=6;level++)assert.ok(o.upgradeFacility(s,{level},()=>({ok:true})).ok);assert.equal(o.fleet(s).length,0);assert.ok(o.order(s,{shipType:10},()=>({ok:true})).ok);
});

test('legacy facility ranks preserve their already unlocked blueprints through pure inspection, upgrades and Continue',async()=>{
 let {state:s,owner:o}=await setup();s.shipConstruction={version:1,nextId:1,orders:[],revenue:0,refunded:0,facility:{version:1,level:3,spent:35000,history:[]}};
 const before=JSON.stringify(s);assert.ok(o.quote(s,10).unlocked);assert.ok(o.quote(s,36).unlocked);assert.ok(o.quote(s,37).unlocked);assert.equal(JSON.stringify(s),before);
 assert.ok(o.upgradeFacility(s,{level:4},()=>({ok:true})).ok);assert.equal(s.shipConstruction.facility.version,2);assert.ok(o.quote(s,10).unlocked);const resumed=await setup(plain(s));assert.ok(resumed.owner.quote(resumed.state,10).unlocked);assert.equal(resumed.owner.requiredLevel(10),2);
});

test('failed, remote, unaffordable and invalid facility upgrades leave the entire saved state unchanged',async()=>{
 const {state:s,owner:o}=await setup();let before=plain(s);
 assert.equal(o.upgradeFacility(s,{level:2},()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(plain(s),before);
 assert.equal(o.upgradeFacility(s,{level:2},()=>{throw Error('Storage denied');}).ok,false);assert.deepEqual(plain(s),before);
 for(const edit of [()=>s.x+=10000,()=>s.latinum=0,()=>s.phase='disabled',()=>s.system=2]){
  Object.assign(s,plain(before));edit();const blocked=plain(s);assert.equal(o.upgradeFacility(s,{level:2},()=>({ok:true})).ok,false);assert.deepEqual(plain(s),blocked);
 }
 Object.assign(s,plain(before));for(const level of [0,1,3,7,NaN,2.5])assert.equal(o.upgradeFacility(s,{level},()=>({ok:true})).ok,false);
 before=JSON.stringify(s);for(let i=0;i<20;i++){o.facility(s);o.facilityUpgrade(s);o.quote(s,35);}assert.equal(JSON.stringify(s),before,'Reading the tree cannot grant progress');
});

test('old paid orders finish at their saved deadline even when the new facility level does not unlock their hull',async()=>{
 const {state:s,owner:o,window:w}=await setup();s.shipConstruction={version:1,nextId:2,revenue:94500,refunded:0,orders:[{id:1,shipType:35,name:'Legacy Galaxy',status:'ordered',orderedAt:0,startAt:0,finishAt:1,duration:1,price:94500,station:o.station.id,system:1}]};
 const funds=s.latinum;assert.equal(o.facility(s).level,1);assert.equal(o.quote(s,35).unlocked,false);
 w.nativeSimulation.advance(s,2);assert.equal(o.advance(s,2,()=>({ok:true})).commissioned,1);assert.equal(o.fleet(s)[0].shipType,35);assert.equal(s.latinum,funds);
 assert.equal(o.facility(s).level,1);assert.equal(o.order(s,{shipType:35},()=>({ok:true})).ok,false);
});

test('a paid foreign hull ordered before the Federation restriction still commissions once at its saved deadline',async()=>{
 const {state:s,owner:o,window:w}=await setup();s.shipConstruction={version:1,nextId:2,revenue:49300,refunded:0,orders:[{id:1,shipType:17,name:'Legacy paid Marauder',status:'ordered',orderedAt:0,startAt:0,finishAt:1,duration:1,price:49300,station:o.station.id,system:1}]};
 const money=s.latinum;w.nativeSimulation.advance(s,2);assert.equal(o.advance(s,2,()=>({ok:true})).commissioned,1);
 assert.equal(o.fleet(s)[0].shipType,17);assert.equal(s.latinum,money);assert.equal(o.advance(s,2,()=>({ok:true})).commissioned,0);
 assert.equal(o.order(s,{shipType:17},()=>({ok:true})).ok,false);
});

test('existing named ships and previously paid duplicate Defiants survive Continue and commission exactly once',async()=>{
 const f=await setup(),s=f.state;s.shipType=439;
 s.shipConstruction={version:1,nextId:2,revenue:94500,refunded:0,orders:[{id:1,shipType:443,name:'Previously paid Defiant',status:'ordered',orderedAt:0,startAt:0,finishAt:1,duration:1,price:94500,station:f.owner.station.id,system:1}]};
 const {state:resumed,owner:o,window:w}=await setup(plain(s)),money=resumed.latinum;
 assert.equal(resumed.shipType,439);assert.equal(o.quote(resumed,439).ok,false);
 w.nativeSimulation.advance(resumed,2);assert.equal(o.advance(resumed,2,()=>({ok:true})).commissioned,1);
 assert.equal(o.fleet(resumed)[0].shipType,443);assert.equal(resumed.shipType,439);assert.equal(resumed.latinum,money);
 assert.equal(o.advance(resumed,2,()=>({ok:true})).commissioned,0);assert.equal(o.order(resumed,{shipType:443},()=>({ok:true})).ok,false);
});
test('every purchasable hull has a pure staged construction plan and distinct anatomy',async()=>{
 const f=await setup(),core=f.window.shipConstruction,ships=f.owner.catalog(f.state);
 assert.equal(ships.length,34);
 for(const ship of ships){const plan=core.profile(ship),before=JSON.stringify(plan);
  assert.ok(plan.seconds>36);assert.equal(plan.parts.length,5);
  for(const progress of [0,.1,.4,.65,.9,.97,1]){const s=core.sample(plan,plan.seconds*progress);assert.ok(Math.abs(s.progress-progress)<1e-12);assert.ok(s.parts.every(p=>p>=0&&p<=1));}
  assert.equal(core.sample(plan,plan.seconds).phase,'complete');assert.equal(JSON.stringify(plan),before);
 }
 assert.notEqual(core.profile({id:1,name:'Galaxy Class'}).family,core.profile({id:2,name:'Borg Cube'}).family);
 const metadata=JSON.parse(fs.readFileSync('html-games/flashtrek-broken-mirror/ship-construction-profiles.json','utf8'));
 for(const ship of ships){const saved=metadata.ships.find(h=>h.id===ship.id);assert.ok(saved,ship.name);assert.equal(core.profile(saved).seconds,core.profile(ship).seconds);assert.ok(fs.existsSync('html-games/flashtrek-broken-mirror/showcase-assets/'+saved.frames[0]));}
});
test('orders charge existing hull prices once, permit multiple same-class vessels, and roll back failed saves',async()=>{
 const f=await setup(),{state:s,owner:o}=f;o.initialize(s);
 const before=plain(s),q=o.quote(s,7);
 assert.equal(o.order(s,{shipType:7},()=>({ok:false,error:'Quota exceeded'})).ok,false);assert.deepEqual(plain(s),before);
 const a=o.order(s,{shipType:7,name:'ISS First',requestId:'first'},()=>({ok:true}));assert.equal(a.ok,true);
 assert.equal(s.latinum,before.latinum-q.price);assert.equal(s.shipType,before.shipType);
 assert.equal(o.order(s,{shipType:7,requestId:'first'},()=>({ok:true})).repeated,true);assert.equal(s.latinum,before.latinum-q.price);
 const b=o.order(s,{shipType:7,name:'ISS Second'},()=>({ok:true}));assert.equal(b.ok,true);assert.equal(b.order.startAt,a.order.finishAt);
 assert.equal(s.shipConstruction.revenue,q.price*2);assert.equal(o.fleet(s).length,0);
});
test('remote, unaffordable and invalid requests create no paid orders; queued cancellations refund exactly once',async()=>{
 const f=await setup(),{state:s,owner:o}=f;const money=s.latinum;
 s.x+=10000;assert.equal(o.order(s,{shipType:7},()=>({ok:true})).ok,false);s.x-=10000;
 assert.equal(o.order(s,{shipType:9999},()=>({ok:true})).ok,false);
 s.latinum=0;assert.equal(o.order(s,{shipType:7},()=>({ok:true})).ok,false);s.latinum=money;
 const a=o.order(s,{shipType:7},()=>({ok:true})),b=o.order(s,{shipType:6},()=>({ok:true}));
 assert.equal(o.cancel(s,a.order.id,()=>({ok:true})).ok,false);
 assert.equal(o.cancel(s,b.order.id,()=>({ok:true})).ok,true);
 assert.equal(o.cancel(s,b.order.id,()=>({ok:true})).ok,false);assert.equal(s.latinum,money-a.order.price);
});
test('mid-build reload and leaving Sol retain progress and commission one equipped vessel without replacing the flagship',async()=>{
 let f=await setup(),{state:s,owner:o,window:w}=f;
 const initial=s.civilianTraffic.ships.map(h=>h.id),hull=s.shipType,order=o.order(s,{shipType:7,name:'ISS Persistent'},()=>({ok:true})).order;
 w.nativeSimulation.advance(s,order.duration*.5);assert.equal(o.advance(s,1,()=>({ok:true})).commissioned,0);
 f=await setup(plain(s));s=f.state;o=f.owner;w=f.window;s.system=2;
 w.nativeSimulation.advance(s,order.duration*.5+1);assert.equal(o.advance(s,1,()=>({ok:false,error:'Disk full'})).ok,false);assert.equal(o.fleet(s).length,0);
 assert.equal(o.advance(s,1,()=>({ok:true})).commissioned,1);assert.equal(o.advance(s,1,()=>({ok:true})).commissioned,0);
 const ship=o.fleet(s)[0];assert.equal(ship.name,'ISS Persistent');assert.equal(ship.system,1);assert.equal(ship.ownerGovernmentId,16);assert.equal(s.shipType,hull);
 assert.equal(w.nativeFactionDefence.friendly(s,ship,{sourceId:'player'}),true);assert.equal(w.nativeFactionDefence.hostileToPlayer(s,ship),false);
 assert.ok(Object.keys(ship.shipEquipment.instances).length>0);assert.deepEqual(s.civilianTraffic.ships.filter(h=>!h.playerOwned).map(h=>h.id),initial);
 assert.equal(w.nativeNpcLives.find(s,ship.id),ship);
 const reloaded=await setup(plain(s));assert.equal(reloaded.owner.advance(reloaded.state,1,()=>({ok:true})).commissioned,0);assert.equal(reloaded.owner.fleet(reloaded.state).length,1);
});
test('fleet follow and interstellar orders use existing routes and survive save/reload without civilian reassignment',async()=>{
 let f=await setup(),{state:s,window:w,owner:o}=f;
 const order=o.order(s,{shipType:7},()=>({ok:true})).order;w.nativeSimulation.advance(s,order.duration+1);o.advance(s,1,()=>({ok:true}));
 const ship=o.fleet(s)[0],start={x:ship.x,y:ship.y};s.x-=1000;
 assert.equal(o.command(s,ship.id,'follow',1,()=>({ok:true})).ok,true);
 for(let i=0;i<400;i++)f.step(.05);
 assert.ok(Math.hypot(ship.x-start.x,ship.y-start.y)>5,'ship physically followed through the shared motion owner');
 assert.equal(ship.role,'player-fleet');assert.equal(ship.cargo,null);
 assert.equal(o.command(s,ship.id,'travel',34,()=>({ok:true})).ok,true);
 for(let i=0;i<20&&!ship.journey;i++)f.step(.1);
 assert.equal(ship.journey.destination,34);const arrival=ship.journey.arrivalAt;
 f=await setup(plain(s));s=f.state;w=f.window;o=f.owner;
 const restored=o.fleet(s)[0];assert.equal(restored.journey.arrivalAt,arrival);
 w.nativeSimulation.advance(s,arrival-w.nativeSimulation.seconds(s)+.1);
 for(let i=0;i<20;i++)f.step(.1);
 assert.equal(restored.system,34);assert.equal(restored.fleetOrder.mode,'hold');assert.equal(restored.role,'player-fleet');assert.equal(restored.cargo,null);
});
test('pausing blocks production; inspection does not advance time, grant ships or charge the account',async()=>{
 const f=await setup(),{state:s,window:w,owner:o}=f;const order=o.order(s,{shipType:7},()=>({ok:true})).order;
 const before=JSON.stringify(s);for(let i=0;i<20;i++){o.orders(s);o.quote(s,7);o.fleet(s);}assert.equal(JSON.stringify(s),before);
 w.nativePause.active=true;assert.equal(w.nativeSimulation.advance(s,order.duration+1),0);assert.equal(o.advance(s,order.duration+1,()=>({ok:true})).commissioned,0);assert.equal(o.fleet(s).length,0);
});
test('command transfer preserves both vessels, owned fittings and identities, rejects excess cargo and rolls back failed saves',async()=>{
 const f=await setup(),{state:s,window:w,owner:o}=f;s.shipName='ISS Original';w.nativeShipEquipment.ensure(s);
 assert.equal(o.upgradeFacility(s,{level:2},()=>({ok:true})).ok,true);
 const original=plain(s.shipEquipment),order=o.order(s,{shipType:6,name:'ISS Purchased'},()=>({ok:true})).order;
 w.nativeSimulation.advance(s,order.duration+1);o.advance(s,1,()=>({ok:true}));const ship=o.fleet(s)[0],fitting=plain(ship.shipEquipment),before=plain(s);
 assert.equal(o.takeCommand(s,ship.id,()=>({ok:false,error:'Quota exceeded'})).ok,false);assert.deepEqual(plain(s),before);
 s.solFreightHold={0:500};assert.equal(o.takeCommand(s,ship.id,()=>({ok:true})).ok,false);delete s.solFreightHold;
 assert.equal(o.takeCommand(s,ship.id,()=>({ok:true})).ok,true);assert.equal(s.shipType,6);assert.equal(s.shipName,'ISS Purchased');
 assert.deepEqual(plain(s.shipEquipment),fitting);assert.equal(s.vesselId,'earth-heavy-shipyard:'+order.id);
 assert.equal(o.facility(s).level,2,'Facility progress belongs to the captain after an actual flagship exchange');
 assert.equal(ship.shipType,7);assert.equal(ship.name,'ISS Original');assert.deepEqual(plain(ship.shipEquipment),original);
 assert.equal(o.takeCommand(s,ship.id,()=>({ok:true})).ok,true);assert.equal(s.shipType,7);assert.deepEqual(plain(s.shipEquipment),original);assert.equal(ship.constructionOrder,order.id);
});
test('the heavy yard and launch points are clear of authored planets and rocks for every offered hull',async()=>{
 const f=await setup(),{state:s,window:w,owner:o}=f,m=w.nativeShipMotion,p=o.position(s);
 assert.ok(m.clearSegment(p,p,m.navigationObstacles(s,1,p,p,260),260));
 for(const hull of o.catalog(s)){const b=o.berth(s,hull.id),point={x:b.launchX,y:b.launchY},d=w.nativeShipDefinitions.dimensions({shipType:hull.id},'civilian'),padding=Math.max(d.width,d.height)/2+24;
  assert.ok(m.clearSegment(point,point,m.navigationObstacles(s,1,point,point,padding),padding),hull.name+' launch obstructed');}
});
