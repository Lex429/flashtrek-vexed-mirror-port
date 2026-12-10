const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../html-games/broken-mirror-port');
function fixture(extra={}){
 const data=new Map(),window={localStorage:{getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}};
 const context=vm.createContext({window,document:{hidden:false},console,performance,URL,TextEncoder,TextDecoder,setTimeout,clearTimeout});
 const load=file=>vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 for(const file of ['save-codec.js','save-storage.js','simulation-clock.js','ship-motion.js','world-data.js','system-catalog-data.js','system-catalog.js'])load(file);
 window.nativeSystemHub={sol:window.nativeSystemCatalog.bodies(1)};window.vexedFlightAssets={};
 for(const file of ['sol-flight.js','manual-flight.js','collectable-sites.js','collectables.js','collectable-motion.js'])load(file);
 const api=window.nativeCollectables,state={devMode:true,system:1,localBody:3,x:-220,y:75,hull:100,day:8,latinum:500,minerals:{iron:12},localContracts:[{id:81,tons:5}],shipEquipment:{instances:{}},...extra};
 const approach=(id,frame=api.get(id).site.system)=>{state.system=frame;state.localBody=3;const item=api.available(state).find(i=>i.id===id),offset=frame===1?window.vexedSolFlight.shipPosition({...state,x:0,y:0}):{x:0,y:0};state.x=item.x-offset.x;state.y=item.y-offset.y;return item;};
 return {api,state,approach,window,motion:window.nativeCollectableMotion,storage:window.nativeSaveStorage};
}
test('all 25 artifacts have fixed galactic sites in ordinary and Dev play, with all real spacecraft far from Sol',()=>{
 const {api,state:s}=fixture(),before=JSON.stringify(s),items=api.available(s);
 assert.equal(items.length,25);assert.equal(new Set(items.map(item=>item.id)).size,items.length);
 for(const item of items){assert.ok(fs.existsSync(path.join(root,item.icon)));assert.notEqual(item.site.system,1);assert.ok(item.site.recovery.length>100);if(item.site.realWorld)assert.ok(Math.hypot(item.gx,item.gy)>=100000,item.id);}
 assert.equal(JSON.stringify(s),before);
 for(const devMode of [false,true])for(const faction of [0,1,2,3,4,5,6,7])for(const system of [1,2,31]){
  const other=api.available({...s,devMode,faction,system});assert.deepEqual(Array.from(other,i=>[i.id,i.gx,i.gy]),Array.from(items,i=>[i.id,i.gx,i.gy]));
 }
});

test('old galactic saves relocate only revised uncollected sites, preserving ownership and unrelated motion',()=>{
 const oldSites=[['earth-vanguard-1',52,304,380,-340],['earth-voyager',51,1,-520,-300],['earth-ares-iv',34,304,620,340],['earth-friendship-1',33,303,420,360]];
 for(const devMode of [false,true])for(const collected of [false,true]){
  const {api,state:s,window:w,motion,storage}=fixture({devMode,shipSimulation:{version:1,seconds:456}});
  if(collected)s.collectables=[{id:'earth-vanguard-1',name:'Original Vanguard record',collectedAt:{system:52,day:3}}];
  motion.initialize(s);s.collectableMotion.layout=1;
  for(const [id,system,body,dx,dy] of oldSites){
   if(collected&&id==='earth-vanguard-1')continue;
   const anchor=w.nativeManualFlight.anchor(system),local=w.vexedSolFlight.bodyPosition(w.nativeSystemCatalog.bodies(system).find(row=>row.id===body));
   Object.assign(s.collectableMotion.items[id],{x:anchor.x+local.x+dx,y:anchor.y+local.y+dy,vx:7,vy:9,at:456});
  }
  const untouched=s.collectableMotion.items['earth-roadster'];Object.assign(untouched,{x:178000.25,y:-94000.5,vx:4,vy:3,angularVelocity:.6,settling:true});
  const oldPose=JSON.stringify(untouched),manifest=JSON.stringify(s.collectables),cargo=JSON.stringify(s.minerals),before=JSON.stringify(s);
  const inspected=api.available(s);assert.equal(JSON.stringify(s),before,'Reading a legacy save cannot commit a migration');
  for(const [id] of oldSites){const item=inspected.find(row=>row.id===id);if(item){const seed=api.spawn(id);assert.equal(item.gx,seed.x);assert.equal(item.gy,seed.y);}}
  motion.initialize(s);assert.equal(s.collectableMotion.layout,w.nativeCollectableSites.version);assert.equal(JSON.stringify(s.collectables),manifest);assert.equal(JSON.stringify(s.minerals),cargo);
  assert.equal(JSON.stringify(s.collectableMotion.items['earth-roadster']),oldPose);
  for(const [id] of oldSites){
   const pose=s.collectableMotion.items[id];if(collected&&id==='earth-vanguard-1'){assert.equal(pose,undefined);continue;}
   const seed=api.spawn(id);assert.equal(pose.x,seed.x);assert.equal(pose.y,seed.y);assert.equal(pose.at,456);assert.equal(pose.settling,false);
  }
  const migrated=JSON.stringify(s);motion.initialize(s);assert.equal(JSON.stringify(s),migrated,'The relocation must run only once');
  s.collectableMotion.items['earth-voyager'].x+=50;s.collectableMotion.items['earth-voyager'].settling=true;
  assert.ok(storage.write(s).ok);const restored=storage.read(devMode?'dev':'normal');motion.initialize(restored);assert.deepEqual(restored.collectableMotion,s.collectableMotion);
  assert.equal(JSON.stringify(restored.collectables),manifest);
 }
});
test('transport commits once through verified mode-separated storage and survives the real codec',()=>{
 const {api,storage,state:s,approach}=fixture(),normal={system:1,latinum:23};assert.equal(storage.write(normal).ok,true);
 const first=approach(api.catalog[0].id),before=JSON.stringify(s);
 assert.equal(api.collect(s,first.id).ok,true);assert.equal(api.collect(s,first.id).ok,false);assert.equal(s.collectables.length,1);
 assert.equal(api.available(s).length,api.catalog.length-1);const saved=storage.read('dev');assert.equal(saved.collectables[0].id,first.id);assert.equal(api.available(saved).length,api.catalog.length-1);
 assert.equal(storage.read('normal').latinum,23);delete s.collectables;assert.equal(JSON.stringify(s),before);
});

test('a phased hull cannot transport an artifact or consume its recoverable entitlement',()=>{
 const {api,state,approach,window}=fixture(),item=approach(api.catalog[0].id),before=JSON.stringify(state);
 window.nativeShipDefinitions={isPhased:()=>true};assert.equal(api.collect(state,item.id).ok,false);assert.equal(JSON.stringify(state),before);
 assert.ok(api.available(state).some(i=>i.id===item.id));window.nativeShipDefinitions.isPhased=()=>false;assert.equal(api.collect(state,item.id).ok,true);
});
test('failed and throwing saves leave both the pickup and any legacy manifest intact',()=>{
 for(const withManifest of [false,true])for(const throws of [false,true]){
  const {api,state:s,approach}=fixture();approach(api.catalog[0].id);if(withManifest)s.collectables=[{id:'legacy',name:'Old artifact'}];
  const before=JSON.stringify(s),previous=s.collectables,id=api.available(s)[0].id;
  const result=api.collect(s,id,{save:()=>{if(throws)throw Error('Storage denied');return {ok:false,error:'Quota exceeded'};}});
  assert.equal(result.ok,false);assert.equal(JSON.stringify(s),before);assert.equal(s.collectables,previous);assert.equal(api.available(s).length,api.catalog.length);
 }
});
test('distant, docked, destroyed and unknown-location transport requests cannot grant artifacts',()=>{
 const {api,state:s,approach}=fixture(),id=api.catalog[0].id;approach(id);
 for(const extra of [{x:s.x+99999},{landed:true},{hull:0},{system:999}]){
  const state={...s,...extra},before=JSON.stringify(state);let saves=0;
  assert.equal(api.collect(state,id,{save:()=>{saves++;return {ok:true};}}).ok,false);assert.equal(saves,0);assert.equal(JSON.stringify(state),before);
 }
 assert.equal(api.collect(s,'missing',{save:()=>({ok:true})}).ok,false);
});
test('all recoveries retain legacy items, do not alter cargo, and remain absent after reload',()=>{
 const {api,storage,state:s,approach}=fixture();s.collectables=[{id:'old-keepsake',name:'Old keepsake'}];
 for(const item of api.catalog){approach(item.id);const before=JSON.stringify({...s,collectables:null});assert.equal(api.collect(s,item.id).ok,true,item.id);assert.equal(JSON.stringify({...s,collectables:null}),before);}
 const saved=storage.read('dev');assert.equal(saved.collectables.length,api.catalog.length+1);assert.equal(api.available(saved).length,0);assert.equal(saved.collectables[0].name,'Old keepsake');
 assert.ok(saved.collectables.slice(1).every(i=>Number.isFinite(i.collectedAt.galaxy.x)));
});
test('a completed original seven-item save keeps its slots and leaves later artifacts available',()=>{
 const {api,storage,state:s}=fixture(),oldIds=['earth-roadster','earth-vanguard-1','earth-voyager','earth-lageos-1','earth-pioneer-10','earth-pioneer-11','earth-snoopy'];
 assert.deepEqual(Array.from(api.catalog.slice(0,7),item=>item.id),oldIds);
 s.collectables=api.catalog.slice(0,7).map(item=>({id:item.id,name:item.name,icon:item.icon,description:item.description}));
 const before=JSON.stringify(s.collectables);assert.equal(storage.write(s).ok,true);const restored=storage.read('dev');
 assert.equal(JSON.stringify(restored.collectables),before);assert.equal(api.available(restored).length,api.catalog.length-oldIds.length);assert.ok(api.available(restored).every(item=>!oldIds.includes(item.id)));
});

test('complete 16-, 21-, 22- and 24-slot saves preserve recoveries and gain the missing artifacts',()=>{
 const original=['earth-roadster','earth-vanguard-1','earth-voyager','earth-lageos-1','earth-pioneer-10','earth-pioneer-11','earth-snoopy','earth-phoenix',
  'earth-les-1','earth-botany-bay','earth-ares-iv','earth-nx-alpha','earth-friendship-1','earth-conestoga','earth-kataan-probe','earth-nomad'];
 const catalogIds=[...original,'crossover-delorean','crossover-ecto-1','crossover-iron-giant-head','crossover-visitor-saucer','crossover-dead-kenny','crossover-planet-express','crossover-r2-upper','crossover-r2-lower','earth-pearl-earring'];
 for(const count of [16,21,22,24])for(const devMode of [false,true]){
  const {api,state:s,storage,motion,approach}=fixture({devMode}),mode=devMode?'dev':'normal';
  assert.deepEqual(Array.from(api.catalog,item=>item.id),catalogIds);
  const additions=catalogIds.slice(count);
  const manifest=catalogIds.slice(0,count).map(id=>({id,name:api.get(id).name,collectedAt:{day:17,system:api.get(id).site.system}}));
  s.collectables=manifest.slice();s.collectableMotion={version:3,layout:2,items:{}};
  assert.ok(storage.write(s).ok);Object.assign(s,storage.read(mode));motion.initialize(s);
  assert.deepEqual(Object.keys(s.collectableMotion.items),additions);
  assert.deepEqual(Array.from(api.available(s),item=>item.id),additions);
  for(const id of additions){
   assert.ok(api.clues(s,id).available);approach(id);assert.ok(api.collect(s,id).ok,id);
  }
  const restored=storage.read(mode);
  assert.equal(JSON.stringify(restored.collectables.slice(0,count)),JSON.stringify(manifest));
  assert.deepEqual(Array.from(restored.collectables,item=>item.id),catalogIds);assert.equal(api.available(restored).length,0);
 }
});

test('either R2-D2 half can be recovered first and the other stays at its own site across Continue',()=>{
 const halves=['crossover-r2-upper','crossover-r2-lower'];
 for(const [first,second] of [halves,[...halves].reverse()]){
  const {api,state,storage,approach}=fixture({devMode:false});
  const firstSite=api.get(first).site,secondSite=api.get(second).site;
  assert.notEqual(firstSite.system,secondSite.system);
  assert.notEqual(api.get(first).icon,api.get(second).icon);
  approach(first);
  assert.equal(api.collect(state,second).ok,false,'The distant half cannot be beamed aboard from this site');
  assert.ok(api.collect(state,first).ok);
  Object.assign(state,storage.read('normal'));
  assert.deepEqual(Array.from(state.collectables,item=>item.id),[first]);
  assert.equal(state.collectables[0].collectedAt.system,firstSite.system);
  assert.equal(api.target(state,first),null);
  assert.ok(api.target(state,second));
  assert.equal(api.collect(state,second).ok,false);
  approach(second);assert.ok(api.collect(state,second).ok);
  const restored=storage.read('normal');
  assert.deepEqual(Array.from(restored.collectables,item=>item.id),[first,second]);
  assert.equal(restored.collectables[1].collectedAt.system,secondSite.system);
  for(const id of halves)assert.equal(api.target(restored,id),null);
 }
});

test('physical coasting samples the saved clock without mutation, automatic reversal or reload jumps',()=>{
 const {api,motion,storage,state:s}=fixture(),anchors=api.available(s);motion.initialize(s);
 s.shipSimulation={version:1,seconds:37.25};const before=JSON.stringify(s),moving=api.available(s);
 assert.equal(JSON.stringify(s),before);assert.deepEqual(api.available(s),moving);
 for(let i=0;i<moving.length;i++){
  assert.ok(Math.hypot(moving[i].x-anchors[i].x,moving[i].y-anchors[i].y)>.1);
  assert.notEqual(moving[i].roll,anchors[i].roll);
 }
 assert.equal(storage.write(s).ok,true);assert.deepEqual(api.available(storage.read('dev')),moving);
 const rolling=api.catalog.map(item=>Math.abs(item.physics.spin));
 assert.ok(rolling[1]>rolling[13],'the small satellite tumbles more quickly than the colony ship');
 for(const seconds of [0,1,40,1000000,1000000000]){
  s.shipSimulation.seconds=seconds;
  for(const item of api.available(s)){
   const anchor=anchors[item.index];assert.ok(Number.isFinite(item.roll));
   assert.ok(Math.abs(item.x-anchor.x-item.physics.vx*seconds)<1e-6);
   assert.ok(Math.abs(item.y-anchor.y-item.physics.vy*seconds)<1e-6);
  }
 }
});

test('transporter range follows the drifting world target rather than its original anchor',()=>{
 const {api,motion,state:s}=fixture(),anchor=api.available(s)[0];motion.initialize(s);s.shipSimulation={version:1,seconds:90};
 const moving=api.available(s)[0];assert.ok(moving.x>anchor.x+5);
 s.x=anchor.x-api.range;s.y=anchor.y;let saves=0;
 const save=()=>{saves++;return {ok:true};};
 assert.equal(api.collect(s,anchor.id,{save}).ok,false);assert.equal(saves,0);
 s.x=moving.x-api.range+1;s.y=moving.y;
 assert.equal(api.collect(s,anchor.id,{save}).ok,true);assert.equal(saves,1);
});

test('ordinary-game recovery uses global range across retained system frames and saves in the normal slot',()=>{
 const {api,motion,storage,state:s,approach}=fixture({devMode:false});motion.initialize(s);
 const id=api.catalog[0].id,item=approach(id,2);assert.ok(Math.hypot(item.x,item.y)>700);
 assert.equal(api.collect(s,id).ok,true);assert.equal(storage.read('normal').collectables[0].id,id);assert.equal(storage.read('dev'),null);
 assert.equal(api.available(storage.read('normal')).some(i=>i.id===id),false);
});

test('the first six single clues are available, and each unique recovery reveals only the next clue',()=>{
 const {api,state:s}=fixture();
 for(const devMode of [false,true])for(const count of [0,1,4,6,7,10,15,16,api.catalog.length]){
  s.devMode=devMode;s.collectables=[...api.catalog.slice(0,count).map(i=>({id:i.id})),{id:'old-keepsake'},...(count?[{id:api.catalog[0].id}]:[])];
  const before=JSON.stringify(s),progress=api.clueProgress(s);
  assert.equal(progress.found,count);assert.equal(progress.unlocked,Math.min(api.catalog.length,6+count));
  for(const item of api.catalog){
   const clue=api.clues(s,item.id),available=item.index<Math.min(api.catalog.length,6+count);
   assert.equal(clue.available,available);assert.equal(Object.hasOwn(clue,'text'),available);assert.equal(Object.hasOwn(clue,'reference'),available);
   assert.equal(Object.hasOwn(clue,'layers'),false);
   if(available)assert.equal(clue.text,item.site.clue);
  }
  assert.equal(JSON.stringify(s),before);
 }
 assert.equal(api.clues(s,'missing'),null);
});

test('unlocked clues retain the original single rumour and existing landmark artwork without additional search bearings',()=>{
 const {api,state:s}=fixture();s.collectables=api.catalog.slice(0,api.catalog.length-6).map(i=>({id:i.id}));
 for(const item of api.catalog){
  const clue=api.clues(s,item.id);assert.equal(clue.text,item.site.clue);assert.ok(!clue.text.includes(item.name));
  assert.ok(fs.existsSync(path.resolve(root,decodeURIComponent(clue.reference.art))),clue.reference.art);
 }
});

test('failed transport keeps the next clue locked; actual finds and Continue open later clues one at a time in each save mode',()=>{
 for(const devMode of [false,true]){
  const {api,state:s,approach,storage}=fixture({devMode});
  approach(api.catalog[0].id);assert.equal(api.collect(s,api.catalog[0].id,{save:()=>({ok:false})}).ok,false);
  assert.equal(api.clues(s,api.catalog[6].id).available,false);
  for(let index=0;index<api.catalog.length-6;index++){
   const id=api.catalog[index].id;approach(id);assert.equal(api.collect(s,id).ok,true);
   const restored=storage.read(devMode?'dev':'normal'),last=6+index;
   assert.equal(api.clues(restored,api.catalog[last].id).available,true);
   if(last+1<api.catalog.length)assert.equal(api.clues(restored,api.catalog[last+1].id).available,false);
  }
 }
});
