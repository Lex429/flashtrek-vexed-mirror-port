const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const plain=value=>JSON.parse(JSON.stringify(value));
async function setup(){
  const f=await fixture({full:false,economic:false,regional:true,corridors:true,access:true,orion:true,shipyards:true,federation:true});
  f.window.vexedSolFlight.bodyPosition=body=>({x:body.x-220,y:body.y+75});
  for(const name of ['ship-construction','station-navigation','asteroid-survey','population-simulation','native-navigation','map-selection','collectable-sites','collectables','collectable-motion','collectible-navigation'])vm.runInContext(fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8'),f.context);
  f.window.nativeNavigation.initialize(f.state);
  f.window.nativeNavigation.attach({getGame:()=>f.state,isBusy:()=>true});
  return {...f,selection:f.window.nativeMapSelection};
}
test('one shared visual selection preserves every flight order, save field and resource',async()=>{
  const {state:s,window:w,selection:api}=await setup();
  s.localCruise={version:1,system:1,from:3,to:5,startDistance:100};s.stationNavTarget='earth-heavy-shipyard';
  const before=JSON.stringify(s);assert.ok(w.nativeNavigation.call('map-select',{system:1,body:4}).ok);
  const point=w.nativeNavigation.call('map-selection').point,target=w.nativeNavigation.destination(s,{system:1,body:4});
  assert.deepEqual(plain(point.reference),{system:1,body:4});assert.equal(point.x,target.point.x);assert.equal(point.y,target.point.y);
  assert.equal(JSON.stringify(s),before);assert.equal(s.localCruise.to,5);assert.equal(s.stationNavTarget,'earth-heavy-shipyard');
  assert.ok(api.select(s,{system:1,station:'earth-heavy-shipyard'}).ok);assert.equal(api.resolve(s).icon,'construction');assert.equal(JSON.stringify(s),before);
  const ref=api.get(s);ref.station='missing';assert.equal(api.resolve(s).name,'Earth Heavy Shipyard','A consumer must not mutate the shared reference');
});
test('scanned slot zero can be highlighted without tracking, mining, discovery or distant field activation',async()=>{
  const {state:s,window:w,selection:api}=await setup(),rock=w.nativeSolAsteroids.find(0,1);
  Object.assign(s,{system:1,x:rock.x,y:rock.y});s.asteroidKnowledge={version:1,knownTypes:[]};w.nativeAsteroidSurvey.scan(s);
  const before=JSON.stringify(s),metrics=w.nativeSolAsteroids.metrics();
  assert.ok(api.select(s,{system:1,asteroid:0}).ok);const point=api.resolve(s);
  assert.equal(point.reference.asteroid,0);assert.equal(point.name,'Unknown asteroid');assert.equal(point.type,'unknown');
  assert.equal(s.asteroidSurvey.target,null);assert.equal(JSON.stringify(s),before);
  assert.equal(w.nativeSolAsteroids.metrics().builtSystems,metrics.builtSystems);assert.equal(w.nativeSolAsteroids.metrics().images,metrics.images);
  assert.equal(api.select(s,{asteroid:999999999}).ok,false);assert.equal(api.select(s,{asteroid:null}).ok,false);
  (s.minedAsteroids||=[]).push(0);assert.notEqual(api.resolve(s)?.kind,'asteroid');
});
test('unknown systems keep their fog labels while undiscovered body and facility selections are rejected',async()=>{
  const {state:s,window:w,selection:api}=await setup();Object.assign(s,{devMode:false,discovered:[1]});
  const before=JSON.stringify(s),fields=w.nativeSolAsteroids.metrics().builtSystems;
  assert.ok(api.select(s,{system:31}).ok);assert.match(api.resolve(s).name,/Unknown system/);
  assert.equal(api.select(s,{system:31,body:1}).ok,false);assert.equal(api.select(s,{station:'yard:romulus-naval-yard'}).ok,false);
  assert.equal(api.select(s,{system:99999}).ok,false);assert.equal(JSON.stringify(s),before);
  assert.equal(w.nativeSolAsteroids.metrics().builtSystems,fields);
});
test('Romulus and Remus use one world point and retain the highlight through coordinate rebasing',async()=>{
  const {state:s,window:w,selection:api}=await setup();Object.assign(s,{system:30,discovered:[30],x:100,y:200});
  assert.ok(api.select(s,{system:30,body:1}).ok);const point=api.resolve(s),global=w.nativeManualFlight.position(s),frame=w.nativeManualFlight.anchor(31);
  assert.equal(point.reference.system,w.nativeSystemCatalog.physicalId(30));
  Object.assign(s,{system:31,x:global.x-frame.x,y:global.y-frame.y});const rebased=api.resolve(s);
  assert.ok(Math.abs(rebased.x-point.x)<1e-8&&Math.abs(rebased.y-point.y)<1e-8);
});
test('state replacement resumes the saved navigation target and independent games keep separate visual selections',async()=>{
  const {state:s,selection:api}=await setup();assert.ok(api.select(s,{system:1,body:4}).ok);
  const other={...plain(s),stationNavTarget:'earth-heavy-shipyard'};assert.equal(api.resolve(other).name,'Earth Heavy Shipyard');
  assert.equal(api.resolve(s).reference.body,4);assert.ok(api.select(other,{system:1,body:5}).ok);
  assert.equal(api.resolve(other).reference.body,5);assert.equal(api.resolve(s).reference.body,4);
  assert.ok(api.select(s,null).ok);assert.equal(api.resolve(s),null);
});

test('collectible leads honor sequential clues without revealing identities or changing the world',async()=>{
  const {state:s,window:w,selection:api}=await setup();s.devMode=false;s.discovered=[1];
  const before=JSON.stringify(s),metrics=w.nativeSolAsteroids.metrics(),rows=w.nativeNavigation.call('collectible-state').contacts;
  assert.equal(rows.length,6);assert.equal(rows[0].name,'Artifact lead 01');
  for(const row of rows){
    const item=w.nativeCollectables.get(row.id);assert.notEqual(row.name,item.name);
    for(const key of ['icon','description','history','physics','year','kind'])assert.equal(key in row,false,key);
    assert.equal(row.clue,w.nativeCollectables.clues(s,row.id).text);
    assert.ok(api.select(s,{collectible:row.id}).ok);const point=api.resolve(s);
    assert.equal(point.icon,'collectible');assert.equal(point.x,row.x);assert.equal(point.y,row.y);
  }
  assert.equal(api.select(s,{collectible:w.nativeCollectables.catalog[6].id}).ok,false);
  assert.equal(api.select(s,{collectible:'missing'}).ok,false);assert.equal(JSON.stringify(s),before);
  assert.equal(w.nativeSolAsteroids.metrics().builtSystems,metrics.builtSystems);assert.equal(w.nativeSolAsteroids.metrics().images,metrics.images);
});

test('collectible markers follow the motion owner, and only verified recovery replaces a lead',async()=>{
  const {state:s,window:w,selection:api}=await setup(),owner=w.nativeCollectables;
  w.nativeCollectableMotion.initialize(s);const item=owner.catalog[0];
  assert.ok(api.select(s,{collectible:item.id}).ok);const first=api.resolve(s);
  s.shipSimulation={...s.shipSimulation,seconds:10000};const before=JSON.stringify(s),moved=api.resolve(s);
  const physical=owner.available(s).find(row=>row.id===item.id);
  assert.ok(Math.hypot(first.x-moved.x,first.y-moved.y)>1);assert.equal(moved.x,physical.gx);assert.equal(moved.y,physical.gy);assert.equal(JSON.stringify(s),before);
  s.system=item.site.system;Object.assign(s,{x:physical.gx-w.nativeManualFlight.anchor(s.system).x,y:physical.gy-w.nativeManualFlight.anchor(s.system).y,hull:100,landed:false});
  assert.equal(owner.collect(s,item.id,{save:()=>({ok:false,error:'Test write failure'})}).ok,false);
  assert.equal(api.resolve(s).reference.collectible,item.id);assert.equal(w.nativeCollectibleNavigation.resolve(s,owner.catalog[6].id).ok,false);
  assert.ok(owner.collect(s,item.id,{save:()=>({ok:true})}).ok);
  const leads=w.nativeCollectibleNavigation.snapshot(s);assert.equal(leads.found,1);assert.equal(leads.contacts.length,6);
  assert.equal(leads.contacts.some(row=>row.id===item.id),false);assert.ok(leads.contacts.some(row=>row.id===owner.catalog[6].id));
  assert.notEqual(api.resolve(s)?.kind,'collectible');assert.equal(api.select(s,{collectible:item.id}).ok,false);
});

test('every collectible landmark permits normal warp from Sol with zero navigation experience',async()=>{
  const {state:s,window:w}=await setup();Object.assign(s,{devMode:false,nav:0,system:1,antimatter:1000000,repairing:false});
  const before=JSON.stringify(s);
  for(const item of w.nativeCollectables.catalog){
    const site=item.site,system=w.VexedMirrorWorld.systems.find(row=>row.id===site.system);
    assert.ok(system.charted,`${item.name} is in an uncharted system`);
    assert.notEqual(site.system,52,'No collectibles belong in Pirates Haven');
    const quote=w.nativeNavigation.call('state',{system:site.system,body:site.body});
    assert.ok(quote.ok,item.name);assert.equal(quote.selected.canTravel,true,`${item.name}: ${quote.selected.error}`);
  }
  assert.equal(JSON.stringify(s),before);
});
