const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {tacticalFixture}=require('./helpers/tactical-fixture.cjs');
const {fixture}=require('./npc-economy-fixture.cjs');
const source=file=>fs.readFileSync('html-games/broken-mirror-port/'+file,'utf8'),copy=x=>JSON.parse(JSON.stringify(x));
async function setup(saved){
 const f=await tacticalFixture({state:saved}),{window:w,state:s}=f;
 vm.runInContext(source('ship-cloak.js'),f.context);
 if(!saved){
  const spec=w.nativeShipDefinitions.forEntity(s);Object.assign(s,{x:1000000,y:0,angle:0,hull:spec.hull,shields:spec.shields,phase:'flight',antimatter:80});
  Object.assign(f.ships[0],{x:s.x+200,y:0,heading:Math.PI,phase:'flight',antimatter:80});Object.assign(f.ships[1],{x:s.x+1400,y:0,phase:'flight',antimatter:80});
 }
 w.nativeShipEquipment.ensure(s);w.nativeShipCloak.initialize(s);
 f.fit=(id,h=s,slot=0)=>{const result=w.nativeShipEquipment.grant(s,id,{holder:h,location:'slot',slot});assert.equal(result.ok,true,result.error);return result.instance;};
 f.pose=(h=s)=>w.nativeShipDefinitions.describe(s,h,{category:h===s?'player':'civilian'});
 f.tick=dt=>{w.nativeSimulation.advance(s,dt);w.nativeShipCloak.advance(s,dt);};
 return f;
}

test('cloak tools are paid shipyard ability purchases with verified-save rollback and persistent identity',async()=>{
 const f=await fixture({regional:true,full:false,economic:false}),{window:w,state:s}=f;
 for(const file of ['ship-cloak.js','shipyard-refits.js'])vm.runInContext(source(file),f.context);
 w.nativeShipEquipment.ensure(s);s.latinum=100000;assert.equal(w.nativeShipEquipment.purchase(s,22).ok,false);assert.equal(w.nativeShipEquipment.purchase(s,'phase-cloak').ok,false);
 let before=copy(s);assert.equal(w.nativeShipyardRefits.buy(s,'22',()=>({ok:true})).ok,false);assert.deepEqual(copy(s),before);
 s.shipyardDock={station:'mars-earth-shipyard-01',phase:'docked'};before=copy(s);
 assert.equal(w.nativeShipyardRefits.buy(s,'22',()=>({ok:false,error:'Storage failure'})).ok,false);assert.deepEqual(copy(s),before);
 for(const [id,price]of [[22,13500],[24,8000],['phase-cloak',48000]]){
  const wallet=s.latinum,result=w.nativeShipyardRefits.buy(s,String(id),()=>({ok:true}));assert.equal(result.ok,true,result.error);assert.equal(s.latinum,wallet-price);
  const item=Object.values(s.shipEquipment.instances).find(i=>String(i.modelId)===String(id));assert.ok(item);assert.ok(s.shipEquipment.locker.includes(item.id));assert.equal(item.category,'ability');
 }
 assert.equal(w.nativeShipCloak.status(s).fitted,false);
});

test('cloaking consumes real fuel and suppresses locks, while immutable descriptors and physical hull queries retain the ship',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.fit(22);const before=f.pose(),positions={x:s.x,y:s.y},shield=s.shields;
 assert.equal(w.nativeShipCloak.toggle(s).ok,true);assert.equal(s.antimatter,75);assert.equal(s.shields,0);assert.deepEqual({x:s.x,y:s.y},positions);
 const after=f.pose();assert.equal(before.cloaked,false);assert.equal(after.cloaked,true);assert.equal(after.targetable,true);assert.equal(after.phased,false);
 const scene=w.nativeShipSystems.query(s,{system:1,minX:s.x-50,maxX:s.x+50,minY:-50,maxY:50});assert.ok(scene.bystanders.some(h=>h.id==='player'));
 assert.equal(w.nativeCombatShots.firingStatus(s,f.pose(f.ships[0]),after).reason,'cloaked');
 assert.equal(w.nativeCombatShots.fireFor({state:s,shooter:f.pose(f.ships[0]),target:after}).reason,'cloaked');
 s.x+=150;const hidden=w.nativeShipCloak.perceivedTarget(s,f.pose(f.ships[0]),f.pose());assert.equal(hidden.x,positions.x);assert.equal(f.pose().x,positions.x+150);
 assert.equal(w.nativeShipCloak.deactivate(s).ok,true);assert.equal(s.shields,shield);assert.equal(f.pose().cloaked,false);
});

test('collisions and unguided rays still strike a cloaked hull; damage reveals it without absorbing the hit into stored shields',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.fit(22);const hull=s.hull,shield=s.shields;w.nativeShipCloak.toggle(s);
 const pose=f.pose(),source=f.pose(f.ships[0]);
 const hit=w.nativeWeaponRules.firstContact({x:s.x-150,y:0},{x:s.x+150,y:0},source,null,{bystanders:[pose]});assert.equal(hit.target.id,'player');
 const damage=w.nativeShipDamage.apply(pose,3,{physicalContact:true});assert.equal(damage.absorbed,0);assert.equal(s.hull,hull-3);assert.equal(w.nativeShipCloak.active(s),false);assert.equal(s.shields,shield);
});

test('a real weapons launch reveals the firing ship and retains the owned device cooldown',async()=>{
 const f=await setup(),{window:w,state:s}=f,item=f.fit(22);w.nativeShipCloak.toggle(s);
 const result=w.nativeCombatShots.fire({state:s,target:f.pose(f.ships[0])});assert.equal(result.ok,true,result.error);
 assert.equal(w.nativeShipCloak.active(s),false);assert.equal(item.readyAt,w.nativeSimulation.seconds(s)+50/13);
 assert.equal(w.nativeShipCloak.toggle(s).ok,false);
});

test('simulation fuel drain, pause and a cloaked save resume without a second activation charge or shield refill',async()=>{
 let f=await setup(),{window:w,state:s}=f;f.fit(22);const shield=s.shields;w.nativeShipCloak.toggle(s);f.tick(5);assert.equal(s.antimatter,70);
 const saved=copy(s);f=await setup(saved);w=f.window;s=f.state;assert.equal(s.antimatter,70);assert.equal(w.nativeShipCloak.active(s),true);assert.equal(s.shields,0);
 f.tick(3);assert.equal(s.antimatter,67);w.nativePause.active=true;const before=JSON.stringify(s);f.tick(30);assert.equal(w.nativeShipCloak.toggle(s).ok,false);assert.equal(JSON.stringify(s),before);
 w.nativePause.active=false;s.antimatter=.4;f.tick(1);assert.equal(s.antimatter,0);assert.equal(w.nativeShipCloak.active(s),false);assert.equal(s.shields,shield);
});

test('stowing a cloak and changing hulls preserve equipment and cooldown without moving stored shields onto a new hull',async()=>{
 const f=await setup(),{window:w,state:s}=f,item=f.fit(22);w.nativeShipCloak.toggle(s);const ids=Object.keys(s.shipEquipment.instances);
 assert.equal(w.nativeShipEquipment.move(s,{category:'ability',fromType:'slot',fromIndex:0,toType:'locker',toIndex:s.shipEquipment.locker.length}).ok,true);
 assert.equal(w.nativeShipCloak.active(s),false);assert.ok(item.readyAt>0);assert.deepEqual(Object.keys(s.shipEquipment.instances),ids);assert.ok(s.shipEquipment.locker.includes(item.id));
 f.tick(4);w.nativeShipEquipment.move(s,{category:'ability',fromType:'locker',fromIndex:s.shipEquipment.locker.indexOf(item.id),toType:'slot',toIndex:0});w.nativeShipCloak.toggle(s);
 assert.equal(w.nativeShipEquipment.changeHull(s,58).ok,true);assert.equal(w.nativeShipCloak.active(s),false);assert.equal(s.shields,0);assert.ok(s.shipEquipment.instances[item.id]);
});

test('a fitted tachyon field reveals nearby cloaks with real fuel, range and cooldown; distant ships remain cloaked',async()=>{
 const f=await setup(),{window:w,state:s}=f;const pulse=f.fit(24,s,1);f.fit(22,f.ships[0]);f.fit(22,f.ships[1]);
 assert.equal(w.nativeShipCloak.toggle(s,f.ships[0]).ok,true);assert.equal(w.nativeShipCloak.toggle(s,f.ships[1]).ok,true);
 const result=w.nativeShipCloak.pulse(s);assert.equal(result.ok,true,result.error);assert.equal(result.revealed,1);assert.equal(s.antimatter,70);
 assert.equal(w.nativeShipCloak.active(f.ships[0]),false);assert.equal(w.nativeShipCloak.active(f.ships[1]),true);assert.equal(w.nativeShipCloak.status(s,f.ships[0]).remaining,8);
 assert.equal(pulse.readyAt,150/13);const before=JSON.stringify(s);assert.equal(w.nativeShipCloak.pulse(s).ok,false);assert.equal(JSON.stringify(s),before);
});

test('passive deflector recharge stays down, while a genuine shield repair reveals the ship without losing its charge',async()=>{
 const f=await setup(),{window:w,state:s}=f;
 vm.runInContext(source('shipyard-refits.js'),f.context);
 const shield=w.nativeShipyardRefits.shields[0];assert.ok(w.nativeShipEquipment.grant(s,shield.id,{location:'slot',slot:0}).ok);
 s.shields=12;f.fit(22);assert.equal(w.nativeShipCloak.toggle(s).ok,true);
 w.nativeShipyardRefits.advance(s,30);assert.equal(s.shields,0);
 s.shields=20;f.tick(.1);assert.equal(w.nativeShipCloak.active(s),false);assert.equal(s.shields,20);
});

test('calendar transit ends the player cloak before time advances and preserves its stored shield charge',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.fit(22);const shields=s.shields;w.nativeShipCloak.toggle(s);const fuel=s.antimatter;
 vm.runInContext(source('world-time.js'),f.context);
 assert.equal(w.nativeWorldTime.advanceDays(s,1),120);assert.equal(w.nativeShipCloak.active(s),false);assert.equal(s.antimatter,fuel);assert.equal(s.shields,shields);assert.equal(w.nativeShipCloak.status(s).remaining,0);
});

test('a running mining cutter cannot be hidden by engaging cloak after the beam has started',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.fit(22);s.miningOperation={version:4,finished:false};
 const before=copy(s);assert.equal(w.nativeShipCloak.toggle(s).ok,false);assert.deepEqual(copy(s),before);
 s.miningOperation.finished=true;assert.equal(w.nativeShipCloak.toggle(s).ok,true);
 s.miningOperation.finished=false;f.tick(.1);assert.equal(w.nativeShipCloak.active(s),false);assert.match(s.cloak.reason,/Mining/);
});

test('a copied transit world discovers saved cloaked NPCs even when the player cloak is cleared before catch-up',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.fit(22);f.fit(22,f.ships[0]);w.nativeShipCloak.toggle(s);w.nativeShipCloak.toggle(s,f.ships[0]);
 const world=copy(s);vm.runInContext(source('ship-cloak.js'),f.context);vm.runInContext(source('world-time.js'),f.context);
 w.nativeWorldTime.advanceDays(world,1);assert.equal(w.nativeShipCloak.active(world),false);
 const ship=world.civilianTraffic.ships.find(h=>h.id===f.ships[0].id);assert.equal(w.nativeShipCloak.active(ship),false);assert.equal(ship.antimatter,0);
});

test('showcase cloak timing uses the actual hull profile, preserves reversals and old saved transitions, and reads health as a percentage',async()=>{
 const f=await setup(),{window:w,state:s}=f;
 for(const name of ['cloak-signatures.js','cinematic-cloak.js'])vm.runInContext(fs.readFileSync('html-games/flashtrek-broken-mirror/'+name,'utf8'),f.context);
 const renderer=w.CinematicCloakRenderer,profile=w.CloakSignatures.forShip(7);f.fit(22);w.nativeShipCloak.toggle(s);
 assert.equal(s.cloak.change.duration,profile.duration/1000);assert.equal(w.nativeShipCloak.presentation(s).hull,100);assert.equal(renderer.snapshot(w.nativeShipCloak.presentation(s),0).damageStage,0);
 f.tick(s.cloak.change.duration/2);assert.ok(Math.abs(w.nativeShipCloak.amount(s,s)-.5)<1e-10);
 w.nativeShipCloak.deactivate(s);assert.ok(Math.abs(s.cloak.change.from-.5)<1e-10);assert.ok(Math.abs(s.cloak.change.duration-profile.decloakDuration/2000)<1e-10);
 f.tick(s.cloak.change.duration/2);assert.ok(Math.abs(w.nativeShipCloak.amount(s,s)-.25)<1e-10);
 const saved=copy(s),restored=await setup(saved);assert.ok(Math.abs(restored.window.nativeShipCloak.amount(restored.state,restored.state)-.25)<1e-10);
 const before=JSON.stringify(s);w.nativeShipCloak.presentation(s);assert.equal(JSON.stringify(s),before,'Painting may not mutate saved cloak state');
 delete s.cloak.change.duration;const legacy=w.nativeShipCloak.presentation(s);assert.equal(legacy.cloakTransition.duration,1400);
 s.hull=w.nativeShipDefinitions.forEntity(s).hull*.4;assert.equal(renderer.snapshot(w.nativeShipCloak.presentation(s),0).damageStage,2);
 w.nativePause.active=true;const amount=w.nativeShipCloak.amount(s,s);f.tick(30);assert.equal(w.nativeShipCloak.amount(s,s),amount);
});

test('ordinary ship contact immediately reveals both cloaks even when no damage or impact flash occurs',async()=>{
 const f=await setup(),{window:w,state:s}=f,h=f.ships[0];
 vm.runInContext(source('ship-traffic.js'),f.context);
 f.fit(22);f.fit(22,h);Object.assign(h,{x:s.x+1,y:s.y,speed:0,vx:0,vy:0});
 w.nativeShipSystems.invalidate(s);w.nativeShipCloak.toggle(s);w.nativeShipCloak.toggle(s,h);
 const hulls=[s.hull,h.hull];w.nativeShipTraffic.collide(s,1/60);
 assert.equal(w.nativeShipCloak.active(s),false);assert.equal(w.nativeShipCloak.active(h),false);assert.match(s.cloak.reason,/Ship contact/);
 assert.deepEqual([s.hull,h.hull],hulls);assert.equal(w.nativeShipTraffic.snapshot(s).contacts.length,0,'Zero-speed overlap must not need an impact flash to reveal');
});

test('the best fitted cloak uses its own fuel and cooldown and survives reload without becoming the ordinary device',async()=>{
 let f=await setup(),{window:w,state:s}=f;f.fit(22);const advanced=f.fit('phase-cloak',s,1),before=f.pose();
 assert.equal(w.nativeShipCloak.status(s).item.id,advanced.id);assert.equal(w.nativeShipCloak.toggle(s).ok,true);assert.equal(s.antimatter,65);
 assert.equal(before.collisionPhased,false);assert.equal(f.pose().collisionPhased,true);assert.equal(f.pose().phased,false);assert.equal(f.pose().targetable,true);assert.equal(w.nativeShipCloak.canTrack(s,null,s),false);
 f.tick(3);assert.equal(s.antimatter,59);const saved=copy(s);f=await setup(saved);w=f.window;s=f.state;
 assert.equal(w.nativeShipCloak.collisionPhased(s),true);assert.equal(s.antimatter,59);f.tick(2);assert.equal(s.antimatter,55);
 assert.equal(w.nativeShipCloak.toggle(s).ok,true);assert.equal(w.nativeShipCloak.status(s).remaining,10);assert.equal(s.shipEquipment.instances[advanced.id].readyAt,15);
 assert.equal(f.pose().collisionPhased,false);
});

test('phase cloak passes through ships and real rocks without impulses, damage, revelation or displaced rock state',async()=>{
 const f=await fixture({regional:true,full:false,economic:false,physics:true}),{window:w,state:s}=f;
 const center=1000000;
 vm.runInContext(source('ship-cloak.js'),f.context);Object.assign(s,{system:43,x:center-200,y:0,angle:0,hull:100,shields:40,antimatter:80,phase:'flight'});
 s.civilianTraffic.ships=[];s.solEconomy.freighters=[];w.nativeNpcLives.initialize(s);
 const rock=w.nativeSolAsteroids.forSystem(43)[0];w.nativeSolAsteroids.relocate(rock,{x:center,y:0,angle:0});
 w.nativeShipEquipment.grant(s,'phase-cloak',{location:'slot',slot:0});assert.equal(w.nativeShipCloak.toggle(s).ok,true);
 const h={id:900,shipType:47,system:43,x:center+350,y:0,heading:0,phase:'docked',hull:100,shields:40,credits:500};s.civilianTraffic.ships.push(h);w.nativeNpcLives.initialize(s);
 Object.assign(s,{x:center+500,y:0,previousX:center-200,previousY:0,vx:700,vy:0,speed:700});w.nativeShipSystems.invalidate(s);
 const start={x:s.x,y:s.y,vx:s.vx,vy:s.vy},other={x:h.x,y:h.y},rockBefore=copy(s.asteroidMotion),hull=rock.maxHull;
 const pose=w.nativeShipDefinitions.describe(s),obstacle=w.nativeShipDefinitions.describe(s,h,{category:'civilian'});
 assert.equal(w.nativeShipMotion.shipPairContact(pose,obstacle,1),null);assert.equal(w.nativeShipMotion.shipPairContact(obstacle,pose,1),null);
 assert.equal(w.nativeShipMotion.asteroidContact(pose,rock,1),null);
 w.nativeAsteroidMotion.collide(s,1);w.nativeShipTraffic.collide(s,1);
 assert.deepEqual({x:s.x,y:s.y,vx:s.vx,vy:s.vy},start);assert.deepEqual({x:h.x,y:h.y},other);assert.deepEqual(copy(s.asteroidMotion),rockBefore);assert.equal(rock.maxHull,hull);
 assert.equal(w.nativeShipCloak.active(s),true);assert.equal(s.hull,100);assert.equal(w.nativeShipCloak.canTrack(s,{id:h.id,entity:h},w.nativeShipDefinitions.describe(s)),false);
 // Re-emerging from the middle of the same rock and hull is always surface-free.
 Object.assign(s,{x:center,y:0,previousX:center,previousY:0});w.nativeShipSystems.invalidate(s);
 assert.equal(w.nativeShipCloak.toggle(s).ok,true);const emerged=w.nativeShipDefinitions.describe(s);
 assert.ok(Math.hypot(emerged.x-rock.x,emerged.y-rock.y)>rock.size*.5+w.nativeShipMotion.shipRadius(emerged));
 assert.equal(emerged.previousX,emerged.x);assert.equal(emerged.previousY,emerged.y);assert.equal(s.shields,40);
});

test('tachyon and weapon damage reveal phase cloaks; fuel exhaustion and stowing inside another ship reappear in clear space',async()=>{
 for(const reason of ['tachyon','damage','fuel','stow']){
  const f=await setup(),{window:w,state:s}=f,h=f.ships[0];f.fit('phase-cloak');f.fit(24,h,1);w.nativeShipCloak.toggle(s);
  Object.assign(s,{x:h.x,y:h.y,previousX:h.x,previousY:h.y});w.nativeShipSystems.invalidate(s);
  if(reason==='tachyon')assert.equal(w.nativeShipCloak.pulse(s,h).revealed,1);
  if(reason==='damage')assert.equal(w.nativeShipDamage.apply(f.pose(),3,{kind:'beam'}).hullDamage,3);
  if(reason==='fuel'){s.antimatter=.1;f.tick(1);assert.equal(s.antimatter,0);}
  if(reason==='stow')assert.equal(w.nativeShipEquipment.move(s,{category:'ability',fromType:'slot',fromIndex:0,toType:'locker',toIndex:s.shipEquipment.locker.length}).ok,true);
  assert.equal(w.nativeShipCloak.active(s),false,reason);assert.equal(f.pose().collisionPhased,false,reason);
  assert.ok(Math.hypot(s.x-h.x,s.y-h.y)>w.nativeShipMotion.shipRadius(f.pose())+w.nativeShipMotion.shipRadius(f.pose(h)),reason);
  assert.equal(s.previousX,s.x);assert.equal(s.previousY,s.y);
 }
});

test('decloaking immediately after Continue restores saved displaced rocks before the first physics step',async()=>{
 const f=await fixture({regional:true,full:false,economic:false}),{window:w,state:s}=f;
 for(const file of ['ship-cloak.js','asteroid-motion.js'])vm.runInContext(source(file),f.context);
 Object.assign(s,{system:43,x:2000000,y:2000000,shipType:7,hull:100,shields:40,antimatter:80,phase:'flight'});
 s.civilianTraffic.ships=[];s.solEconomy.freighters=[];w.nativeNpcLives.initialize(s);
 const rock=w.nativeSolAsteroids.forSystem(43)[0];assert.notEqual(rock.x,s.x);
 s.asteroidMotion={version:1,rocks:{[rock.slotId]:{system:43,x:s.x,y:s.y,angle:0,vx:0,vy:0,spin:0,at:w.nativeSimulation.seconds(s)}}};
 w.nativeShipEquipment.grant(s,'phase-cloak',{location:'slot',slot:0});assert.equal(w.nativeShipCloak.toggle(s).ok,true);
 const at=w.nativeSimulation.seconds(s);assert.equal(w.nativeShipCloak.toggle(s).ok,true);
 assert.equal(w.nativeSimulation.seconds(s),at);assert.equal(rock.x,2000000);assert.equal(rock.y,2000000);
 const emerged=w.nativeShipDefinitions.describe(s);assert.ok(Math.hypot(emerged.x-rock.x,emerged.y-rock.y)>rock.size*.5+w.nativeShipMotion.shipRadius(emerged));
});
