const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const directory=path.join(__dirname,'../html-games/broken-mirror-port'),copy=v=>JSON.parse(JSON.stringify(v));
async function setup({model=15,physics=false,saved}={}){
 const f=await fixture({full:false,economic:false,traffic:true,physics,repairs:true,saved}),w=f.window,s=f.state;
 for(const name of ['ship-scale-settings','prometheus-artwork','prometheus-definitions','prometheus-loadouts','prometheus-tactics','prometheus-effects','prometheus-mvam','player-combat'])vm.runInContext(fs.readFileSync(path.join(directory,name+'.js'),'utf8'),f.context,{filename:name+'.js'});
 w.nativeCombatShots.onPlayerHit=(state,amount,impact)=>w.nativePlayerCombat.hit(state,amount,impact);
 if(!saved){
  assert.equal(w.nativeShipEquipment.changeHull(s,37).ok,true);w.nativeWeaponLoadout.refit(s,[model,model,model]);
  Object.assign(s,{system:2,x:3000,y:-3000,angle:0,vx:0,vy:0,speed:0,hull:400,shields:0,phase:'flight',landed:false,localCruise:null,arrivalApproach:null,shipyardDock:null,pendingTransit:null});
  w.nativeShipRepairs.setRepairMode(s,'manual');assert.equal(w.nativePrometheus.activate(s).ok,true);
 }else w.nativePrometheus.initialize(s);
 f.tick=(command={brake:true,manualFlight:true})=>{
  if(w.nativeSimulation.blocked())return;const dt=1/60;w.nativeSimulation.advance(s,dt);
  if(physics)w.nativeAsteroidMotion.advance(s,dt);
  w.nativeShipTraffic.advance(s,dt);w.nativeCombatShots.advance(s,dt);
  w.nativeShipSystems.move(s,s,'player',command,undefined,dt);w.nativePrometheus.advance(s,dt);
  if(physics)w.nativeAsteroidMotion.collide(s,dt);w.nativeShipTraffic.collide(s,dt);
 };
 f.steps=n=>{for(let i=0;i<n;i++)f.tick();};
 f.actors=()=>[w.nativeShipDefinitions.describe(s),...w.nativePrometheus.descriptors(s)];
 return f;
}

test('every owned section rejects direct fire and direct damage from every other section without spending charge',async()=>{
 const f=await setup(),{window:w,state:s}=f,actors=f.actors();
 for(const source of actors)for(const target of actors){
  const holder=source.entity,before=copy(holder.shipEquipment),hp=target.entity.hull,shields=target.entity.shields;
  assert.equal(w.nativeCombatShots.firingStatus(s,source,target,{holder}).ok,false,`${source.id} must not aim at ${target.id}`);
  assert.equal(w.nativeCombatShots.fireFor({state:s,shooter:source,target,holder}).ok,false);
  assert.deepEqual(copy(holder.shipEquipment),before,'Rejected self-fire cannot consume charge or change equipment');
  assert.equal(w.nativeShipSystems.applyDamage(s,target,100,{kind:'torpedo',sourceId:source.id}).ok,false);
  assert.equal(w.nativeShipDamage.apply(target,100,{kind:'beam',sourceId:source.id}).ok,false);
  assert.equal(target.entity.hull,hp);assert.equal(target.entity.shields,shields);
 }
 const enemy={id:'external-enemy',x:s.x-100,y:s.y,system:s.system};
 assert.equal(w.nativeShipSystems.applyDamage(s,f.actors()[0],1,{kind:'beam',sourceId:enemy.id}).ok,true,'Enemy damage remains real');
});

test('beam and projectile contacts pass over owned sections and still hit enemies and asteroids',async()=>{
 const f=await setup(),{window:w,state:s}=f,source=f.actors()[0],own={...f.actors()[1],x:source.x+100,y:source.y,previousX:source.x+100,previousY:source.y},enemy={...own,id:'enemy',category:'civilian',x:source.x+300,previousX:source.x+300};
 const from={x:source.x,y:source.y},to={x:source.x+500,y:source.y},scene={state:s,bystanders:[own,enemy],rocks:[]};
 for(const instant of [false,true]){
  const result=w.nativeWeaponRules.firstContact(from,to,source,enemy,scene,enemy.radii,enemy.dimensions,0,{instant});
  assert.equal(result.target.id,enemy.id,'An owned hull cannot intercept a weapon');
  const rock={slotId:123,x:source.x+200,y:source.y,size:30};
  const blocked=w.nativeWeaponRules.firstContact(from,to,source,enemy,{...scene,rocks:[rock]},enemy.radii,enemy.dimensions,0,{instant});
  assert.equal(blocked.target.rockId,rock.slotId,'Asteroids still intercept the same shots');
 }
});

test('owned-section immunity also works with the lightweight worker definitions and no Prometheus controller',async()=>{
 const f=await setup(),w=f.window,actors=f.actors();delete w.nativePrometheus;
 for(const source of actors)for(const target of actors)assert.equal(w.nativeWeaponRules.canHit(source,target),false);
 assert.equal(w.nativeWeaponRules.canHit(actors[1],{id:'enemy'}),true);
});

for(const model of [1,10,15])test(`weapon ${model} crossing an owned section applies only enemy damage, including after shot reload and pilot change`,async()=>{
 const f=await setup({model}),{window:w,state:s}=f;
 const own=s.prometheus.sections[0],other=s.prometheus.sections[1],enemy=f.ship;
 Object.assign(own,{x:s.x+150,y:s.y,previousX:s.x+150,previousY:s.y,heading:0,vx:0,vy:0});
 Object.assign(other,{x:s.x-100,y:s.y+300,previousX:s.x-100,previousY:s.y+300,heading:0,vx:0,vy:0});
 Object.assign(enemy,{system:s.system,x:s.x+450,y:s.y,previousX:s.x+450,previousY:s.y,heading:0,hull:1000,shields:0,phase:'flight',vx:0,vy:0});
 w.nativeShipSystems.invalidate(s);const before=f.actors().reduce((n,d)=>n+d.entity.hull+d.entity.shields,0);
 const fired=w.nativeCombatShots.fireFor({state:s,shooter:f.actors()[0],target:w.nativeShipDefinitions.describe(s,enemy,{category:'civilian'})});assert.equal(fired.ok,true);
 const saved=copy(s);w.nativeCombatShots.restore(saved);w.nativePrometheus.initialize(saved);
 assert.equal(w.nativePrometheus.pilotSection(saved,own.shipType).ok,true);
 for(let i=0;i<100;i++){w.nativeSimulation.advance(saved,1/60);w.nativeCombatShots.advance(saved,1/60);}
 const after=[w.nativeShipDefinitions.describe(saved),...w.nativePrometheus.descriptors(saved)].reduce((n,d)=>n+d.entity.hull+d.entity.shields,0);
 assert.equal(after,before,'An in-flight owned weapon cannot damage the newly piloted section');
 assert.ok(saved.civilianTraffic.ships.find(e=>e.id===enemy.id).hull<1000,'The actual enemy still receives the hit');
});

for(const type of [3701,3702,3703])for(const mode of ['separating','deployed','recalling'])test(`sole surviving ${type} settles automatically from ${mode} and remains the sole hull after reload`,async()=>{
 const f=await setup(),{window:w,state:s}=f;s.prometheus.mode=mode;
 for(const e of s.prometheus.sections)if(e.shipType!==type)w.nativeShipSystems.applyDamage(s,w.nativeShipDefinitions.describe(s,e,{category:'prometheus'}),10000,{kind:'beam',sourceId:'enemy'});
 if(type!==3702)w.nativePlayerCombat.hit(s,10000,{kind:'beam',sourceId:'enemy'});
 const ids=Object.keys(s.shipEquipment.instances).sort();f.tick();
 assert.equal(s.prometheus.mode,'joined','A lone survivor requires no recall command');
 assert.ok(s.prometheus.assembly);assert.equal(s.prometheus.assembly.anchor,type);
 assert.deepEqual(Array.from(s.prometheus.assembly.parts.filter(p=>p.build>0),p=>p.type),[type]);
 assert.ok(s.hull>0&&s.phase!=='destroyed');assert.equal(w.nativePrometheus.active(s),false);
 const saved=copy(s);w.nativePrometheus.initialize(saved);assert.deepEqual(copy(saved.prometheus),copy(s.prometheus));
 assert.deepEqual(Object.keys(saved.shipEquipment.instances).sort(),ids);
 const definition=w.nativeShipDefinitions.forEntity(saved);
 assert.ok(definition.hull*definition.capabilities.disableRatio<=w.nativeShipDefinitions.get(type).hull*.25+1e-7,'Disable threshold belongs to the remaining hull');
});

test('a disabled but surviving section can finish release and return using its real remaining propulsion',async()=>{
 for(const mode of ['separating','recalling']){
  const f=await setup(),{window:w,state:s}=f;if(mode==='recalling'){f.steps(540);w.nativePrometheus.recall(s);}
  const hurt=s.prometheus.sections[0];hurt.hull=w.nativeShipDefinitions.get(hurt.shipType).hull*.12;hurt.phase='disabled';w.nativeShipSystems.refreshShip(s,hurt,'prometheus');
  const hull=s.hull+s.prometheus.sections.reduce((n,e)=>n+e.hull,0);
  for(let i=0;i<5400&&(mode==='separating'?s.prometheus.mode!=='deployed':s.prometheus.mode!=='joined');i++)f.tick();
  assert.equal(s.prometheus.mode,mode==='separating'?'deployed':'joined',mode+' must not strand a living disabled section');
  const after=s.hull+(s.prometheus.sections||[]).reduce((n,e)=>n+Math.max(0,e.hull),0);assert.ok(Math.abs(after-hull)<1e-6,'Recovery must not repair or recreate a section');
 }
});

for(const distance of [1500,7500,25000])test(`recall from ${distance} units converges physically and survives a saved interrupted approach`,async()=>{
 let f=await setup(),w=f.window,s=f.state;f.steps(540);
 for(const [i,e]of s.prometheus.sections.entries())Object.assign(e,{x:s.x+(i?1:-1)*distance,y:s.y+distance*.3,previousX:s.x+(i?1:-1)*distance,previousY:s.y+distance*.3,vx:0,vy:0,speed:0});
 w.nativeShipSystems.invalidateShips(s);const ids=Object.keys(s.shipEquipment.instances).sort(),hull=s.hull+s.prometheus.sections.reduce((n,e)=>n+e.hull,0);w.nativePrometheus.recall(s);
 for(let i=0;i<180;i++)f.tick();const saved=copy(s);f=await setup({saved});w=f.window;s=f.state;
 let maxStep=0;for(let i=0;i<15000&&s.prometheus.mode!=='joined';i++){
  const before=new Map(s.prometheus.sections.map(e=>[e.id,{x:e.x,y:e.y}]));f.tick();
  for(const e of s.prometheus.sections){const p=before.get(e.id);if(p)maxStep=Math.max(maxStep,Math.hypot(e.x-p.x,e.y-p.y));}
 }
 assert.equal(s.prometheus.mode,'joined',JSON.stringify({distance,sections:s.prometheus.sections.map(e=>({x:e.x,y:e.y,goal:e.approachTarget,phase:e.phase}))}));
 assert.ok(maxStep<30,'Returning hulls must not teleport');assert.ok(Math.abs(s.hull-hull)<1e-6);assert.deepEqual(Object.keys(s.shipEquipment.instances).sort(),ids);
});

test('a real asteroid contact during separation does not strand the group or disable enemy/asteroid damage',async()=>{
 const f=await setup({physics:true}),{window:w,state:s}=f;s.system=1;for(const e of s.prometheus.sections)e.system=1;w.nativeShipSystems.invalidate(s);
 const e=s.prometheus.sections[0],d=w.nativeShipDefinitions.describe(s,e,{category:'prometheus'}),rock=w.nativeSolAsteroids.forSystem(1)[0];assert.ok(rock);
 w.nativeAsteroidMotion.applyContact(s,rock,{x:e.x-d.hullRadii.rx-rock.size*.43-3,y:e.y,angle:0,vx:220,vy:0,spin:.1});
 for(let i=0;i<120;i++)f.tick();assert.ok(w.nativeAsteroidMotion.snapshot().contacts.length>0,'Fixture must produce an actual shared asteroid collision');
 for(let i=0;i<5400&&s.prometheus.mode==='separating';i++)f.tick();assert.equal(s.prometheus.mode,'deployed');
 w.nativePrometheus.recall(s);for(let i=0;i<5400&&s.prometheus.mode!=='joined';i++)f.tick();assert.equal(s.prometheus.mode,'joined');
});

test('recall from a distant formation still finishes while the pilot keeps accelerating and turning',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.steps(540);
 for(const [i,e]of s.prometheus.sections.entries())Object.assign(e,{x:s.x+(i?1:-1)*7500,y:s.y+2000,previousX:s.x+(i?1:-1)*7500,previousY:s.y+2000,vx:0,vy:0,speed:0});
 w.nativeShipSystems.invalidateShips(s);w.nativePrometheus.recall(s);
 for(let i=0;i<15000&&s.prometheus.mode!=='joined';i++)f.tick({throttle:1,turn:.4,manualFlight:true});
 assert.equal(s.prometheus.mode,'joined',JSON.stringify(s.prometheus));assert.equal(s.prometheus.lost,0);assert.ok(s.speed>100);
});

test('repeated transition commands finish several cycles without duplicating inventory or health',async()=>{
 const f=await setup(),{window:w,state:s}=f,ids=Object.keys(s.shipEquipment.instances).sort();
 for(const early of [1,30,100,540]){
  for(let i=0;i<early;i++)f.tick();for(let i=0;i<8;i++)assert.equal(w.nativePrometheus.recall(s).ok,true);
  for(let i=0;i<5400&&s.prometheus.mode!=='joined';i++)f.tick();assert.equal(s.prometheus.mode,'joined');assert.equal(s.hull,400);assert.deepEqual(Object.keys(s.shipEquipment.instances).sort(),ids);
  for(let i=0;i<500;i++)f.tick();assert.equal(w.nativePrometheus.activate(s).ok,true);
 }
});

test('an asynchronous separation request cannot activate an old state after a reload',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.steps(540);w.nativePrometheus.recall(s);for(let i=0;i<5400&&s.prometheus.mode!=='joined';i++)f.tick();s.prometheus.cooldownUntil=0;
 let current=s;const pending=[];w.nativeShipEffects={...w.nativeShipEffects,prepare:()=>new Promise(resolve=>pending.push(resolve))};f.context.document.querySelector=()=>null;w.nativePrometheus.attach({getState:()=>current});
 const request=w.nativePrometheus.toggle(s);current=copy(s);for(const resolve of pending)resolve({assets:[]});
 assert.equal((await request).ok,false);assert.equal(s.prometheus.mode,'joined');assert.equal(current.prometheus.mode,'joined');
});

test('distant pilot changes and automatic takeover preserve the selected hull collision sweep',async()=>{
 const f=await setup(),{window:w,state:s}=f;f.steps(540);
 const next=s.prometheus.sections[0];Object.assign(next,{x:s.x+7500,y:s.y+3000,previousX:s.x+7497,previousY:s.y+3002,vx:180,vy:-120,speed:Math.hypot(180,120)});
 const previous={x:next.previousX,y:next.previousY};assert.equal(w.nativePrometheus.pilotSection(s,next.shipType).ok,true);
 assert.equal(s.previousX,previous.x,'A pilot swap must not sweep from the old pilot');assert.equal(s.previousY,previous.y);
 const survivor=s.prometheus.sections.find(e=>e.hull>0),from={x:survivor.previousX,y:survivor.previousY};
 assert.ok(w.nativePlayerCombat.hit(s,s.hull+s.shields+1000,{kind:'beam',sourceId:'enemy'}).transferred);
 assert.equal(s.previousX,from.x);assert.equal(s.previousY,from.y);
});

test('settling a sole outer survivor changes the coordinate origin without inventing physical travel',async()=>{
 const f=await setup(),{window:w,state:s}=f,alpha=s.prometheus.sections.find(e=>e.shipType===3701),gamma=s.prometheus.sections.find(e=>e.shipType===3703);
 Object.assign(alpha,{x:s.x+2000,y:s.y+500,previousX:s.x+1997,previousY:s.y+502,vx:180,vy:-120,speed:Math.hypot(180,120)});
 w.nativeShipSystems.applyDamage(s,w.nativeShipDefinitions.describe(s,gamma,{category:'prometheus'}),10000,{kind:'beam',sourceId:'enemy'});
 assert.ok(w.nativePlayerCombat.hit(s,s.hull+s.shields+1000,{kind:'beam',sourceId:'enemy'}).transferred);
 assert.equal(s.prometheus.assembly.anchor,3701);assert.ok(Math.abs(s.x-s.previousX-3)<1e-7);assert.ok(Math.abs(s.y-s.previousY+2)<1e-7);
});
