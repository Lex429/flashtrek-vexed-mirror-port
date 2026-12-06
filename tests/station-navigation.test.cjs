const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const read=name=>fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
  const f=await fixture({saved,full:false,economic:false,regional:true,access:true,corridors:true,orion:true,shipyards:true,federation:true});
  f.window.vexedSolFlight.bodyPosition=b=>({x:b.x-220,y:b.y+75});
  vm.runInContext(read('ship-construction'),f.context);vm.runInContext(read('station-navigation'),f.context);
  return {...f,api:f.window.nativeStationNavigation};
}
async function navigation(){
  const f=await setup(),w=f.window;
  for(const file of ['population-simulation','native-navigation','player-cruise','travel-events'])vm.runInContext(read(file),f.context);
  w.nativeNavigation.initialize(f.state);
  let journey;
  w.nativeNavigation.attach({getGame:()=>f.state,isBusy:()=>false,travel:value=>{journey=value;return {ok:true};},cruise:(_id,selection)=>w.nativePlayerCruise.start(f.state,selection)});
  return {...f,get journey(){return journey;}};
}
test('station directory reuses all 17 service yards, the construction yard and three authored station bodies without changing the world',async()=>{
  const f=await setup(),s=f.state,w=f.window;s.devMode=true;
  const before=JSON.stringify(s),fields=w.nativeSolAsteroids.metrics().builtSystems;
  const result=f.api.snapshot(s);assert.ok(result.ok);assert.equal(result.stations.length,21);
  assert.equal(result.stations.filter(row=>row.type==='shipyard').length,17);assert.equal(result.stations.filter(row=>row.type==='construction').length,1);assert.equal(result.stations.filter(row=>row.type==='station').length,3);
  assert.equal(new Set(result.stations.map(row=>row.id)).size,21);assert.equal(JSON.stringify(s),before);
  assert.equal(w.nativeSolAsteroids.metrics().builtSystems,fields);assert.equal(w.nativeSolAsteroids.metrics().images,0);
  for(const yard of w.nativeFactionShipyards.definitions){const row=result.stations.find(row=>row.id==='yard:'+yard.id),p=w.nativeFactionShipyards.position({system:yard.system}),a=w.nativeManualFlight.anchor(yard.system);assert.equal(row.x,a.x+p.x);assert.equal(row.y,a.y+p.y);}
  const heavy=result.stations.find(row=>row.id==='earth-heavy-shipyard'),point=w.nativeShipConstruction.position({system:1});assert.equal(heavy.x,point.x);assert.equal(heavy.y,point.y);
  assert.ok(result.stations.every((row,i,rows)=>!i||row.distance>=rows[i-1].distance));
});
test('normal games show only discovered facilities and reject unknown station tracking',async()=>{
  const f=await setup();Object.assign(f.state,{devMode:false,discovered:[1]});
  const before=JSON.stringify(f.state),result=f.api.snapshot(f.state);
  assert.deepEqual(copy(result.stations.map(row=>row.id)).sort(),['earth-heavy-shipyard','yard:mars-earth-shipyard-01']);
  assert.ok(!JSON.stringify(result).includes('Romulus'));assert.equal(f.api.track(f.state,'yard:romulus-naval-yard').ok,false);
  assert.equal(JSON.stringify(f.state),before);f.api.track(f.state,null);assert.equal(JSON.stringify(f.state),before);
});
test('Remus discovery resolves one Romulus yard and its absolute position survives coordinate rebasing',async()=>{
  const f=await setup(),s=f.state,w=f.window;Object.assign(s,{devMode:false,discovered:[30],system:30,x:100,y:200,manualTargetSystem:0,localCruise:null});
  const result=f.api.snapshot(s),row=result.stations[0];assert.equal(result.stations.length,1);assert.equal(row.id,'yard:romulus-naval-yard');
  const local=w.nativeFactionShipyards.position({system:30}),anchor=w.nativeManualFlight.anchor(30);assert.ok(Math.abs(row.x-anchor.x-local.x)<1e-8);assert.ok(Math.abs(row.y-anchor.y-local.y)<1e-8);
  assert.ok(f.api.track(s,row.id).ok);const guide=w.nativeManualFlight.guidance(s),ship=w.nativeManualFlight.position(s),frame=w.nativeManualFlight.anchor(31);
  Object.assign(s,{system:31,x:ship.x-frame.x,y:ship.y-frame.y});const next=w.nativeManualFlight.guidance(s);
  assert.equal(next.kind,'station');assert.equal(next.name,'Romulus Naval Yard');assert.ok(Math.abs(next.dx-guide.dx)<1e-8&&Math.abs(next.dy-guide.dy)<1e-8);
  assert.equal(f.api.snapshot(s).stations.filter(row=>row.id==='yard:romulus-naval-yard').length,1);
});
test('station services reflect actual population and shared standing without creating markets',async()=>{
  const f=await setup(),s=f.state;Object.assign(s,{devMode:false,discovered:[72],planetPopulationCounts:{...s.planetPopulationCounts,72:0},localPrestige:{...s.localPrestige,72:-5}});
  let before=JSON.stringify(s),row=f.api.snapshot(s).stations[0];assert.equal(row.name,'Gorlan Station');assert.equal(row.services,'No inhabited port services');assert.equal(row.standing,'Hostile');assert.equal(JSON.stringify(s),before);
  s.planetPopulationCounts[72]=1000;s.localPrestige[72]=100;before=JSON.stringify(s);row=f.api.snapshot(s).stations[0];assert.equal(row.services,'Trade goods, ores and refinery');assert.equal(row.standing,'Allied');assert.equal(JSON.stringify(s),before);
});
test('manual station tracking changes only its saved ID and follows the real station point',async()=>{
  const f=await setup(),s=f.state;Object.assign(s,{devMode:false,discovered:[1],manualTargetSystem:0,localCruise:null});delete s.arrivalApproach;
  const before=copy(s);assert.ok(f.api.track(s,'earth-heavy-shipyard').ok);
  const guide=f.window.nativeManualFlight.guidance(s);assert.equal(guide.kind,'station');assert.equal(guide.name,'Earth Heavy Shipyard');
  const point=f.window.nativeShipConstruction.position(s);assert.equal(guide.dx,point.x-s.x);assert.equal(guide.dy,point.y-s.y);
  const {stationNavTarget,...rest}=copy(s);assert.deepEqual(rest,before);assert.equal(stationNavTarget,'earth-heavy-shipyard');
  assert.ok(f.api.track(s,null).ok);assert.equal(f.api.guidance(s),null);assert.equal(f.api.track(s,'missing').ok,false);
});
test('normal and Dev saves preserve separate station targets, while new games have no target',async()=>{
  const f=await setup();Object.assign(f.state,{devMode:false,discovered:[1]});assert.ok(f.api.track(f.state,'earth-heavy-shipyard').ok);
  vm.runInContext(read('save-storage'),f.context);const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
  const normal=copy(f.state),dev={...copy(f.state),devMode:true,stationNavTarget:null};assert.ok(f.window.nativeSaveStorage.write(normal,storage).ok);assert.ok(f.window.nativeSaveStorage.write(dev,storage).ok);
  assert.equal(f.api.guidance(f.window.nativeSaveStorage.read('normal',storage)).id,'earth-heavy-shipyard');assert.equal(f.api.guidance(f.window.nativeSaveStorage.read('dev',storage)),null);
  const fresh=await setup();assert.equal(fresh.api.guidance(fresh.state),null);
});

test('station destinations resolve exact facility geometry without moving or discovering anything',async()=>{
  const f=await navigation(),s=f.state,w=f.window;s.devMode=true;
  const before=JSON.stringify(s);
  for(const row of f.api.snapshot(s).stations){
    const facility=f.api.resolve(s,row.id),target=w.nativeNavigation.destination(s,{station:row.id});
    assert.ok(target.ok,row.id);assert.equal(target.stationId,row.id);assert.equal(target.name,row.name);
    assert.equal(target.point.x,row.x);assert.equal(target.point.y,row.y);assert.equal(target.bodyId,row.bodyId);
    const dimensions=w.nativeShipDefinitions.dimensions(s,'player');
    assert.equal(target.clearance,facility.size/2+Math.hypot(dimensions.width,dimensions.height)/2+24);
  }
  assert.equal(JSON.stringify(s),before);
  s.devMode=false;s.discovered=[1];assert.equal(w.nativeNavigation.call('course',{system:30,station:'yard:romulus-naval-yard'}).ok,false);
  assert.equal(w.nativeNavigation.call('cruise',{station:'missing'}).ok,false);
});

test('a local station cruise retains its stable endpoint through save reload and shared steering',async()=>{
  const f=await navigation(),s=f.state,w=f.window,selection={system:1,station:'earth-heavy-shipyard'};
  const facility=f.api.resolve(s,selection.station);Object.assign(s,{system:1,x:facility.local.x-800,y:facility.local.y-400,localCruise:null});w.nativeManualFlight.initializeRegion(s);
  const beforeFuel=s.antimatter;assert.ok(w.nativeNavigation.call('cruise',selection).ok);
  assert.equal(s.localCruise.station,selection.station);assert.equal(s.localCruise.to,3);
  const restored=copy(s),controls={command:()=>({}),reset(){}};
  const intent=w.nativePlayerCruise.command(restored,()=>false,controls,1/60),destination=intent.destination;
  assert.equal(w.nativePlayerCruise.snapshot(restored).name,'Earth Heavy Shipyard');
  assert.ok(Math.abs(Math.hypot(intent.command.goal.x-facility.local.x,intent.command.goal.y-facility.local.y)-destination.clearance)<1e-7);
  const motion=w.nativeShipDefinitions.forEntity(restored).movement;
  let moved;for(let i=0;i<20000;i++){moved=w.nativeShipMotion.step(restored,intent.command,motion,1/60);if(moved.arrived)break;}
  assert.ok(moved.arrived);assert.equal(restored.antimatter,beforeFuel);
  const view=w.nativeNavigation.call('state');assert.equal(view.cruiseTarget.station,selection.station);assert.equal(view.cruiseTarget.point.x,facility.point.x);
});

test('station warp quotes use ordinary distance and fuel rules and preserve the facility in transit receipts',async()=>{
  const f=await navigation(),s=f.state,w=f.window;Object.assign(s,{devMode:false,discovered:[1,30],antimatter:10000});
  const choice={system:30,station:'yard:romulus-naval-yard'},before=JSON.stringify(s),quote=w.nativeNavigation.call('state',choice).selected;
  assert.ok(quote.canTravel);assert.equal(quote.canCruise,false);assert.equal(JSON.stringify(s),before);
  assert.ok(w.nativeNavigation.call('course',choice).ok);assert.equal(f.journey.stationId,choice.station);assert.equal(f.journey.bodyName,'Romulus Naval Yard');assert.equal(f.journey.name,'Romulus Naval Yard');
  const result=w.vexedTravelEvents.plan(s,f.journey,()=>.99);
  assert.equal(result.report.destinationStationId,choice.station);assert.equal(result.report.destinationName,'Romulus Naval Yard');
  assert.equal(result.next.antimatter,s.antimatter-quote.fuel);assert.equal(result.next.day,s.day+quote.travelDays);
  s.antimatter=0;assert.equal(w.nativeNavigation.call('course',choice).ok,false);
});
