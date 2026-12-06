const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
  const f=await fixture({saved,regional:true,full:false,economic:false,corridors:true});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/asteroid-survey.js'),'utf8'),f.context);
  f.window.nativeAsteroidCombat.initializeKnowledge(f.state);
  return {...f,survey:f.window.nativeAsteroidSurvey,rocks:f.window.nativeSolAsteroids};
}
test('opening a survey is read-only and does not seed distant fields, reveal minerals, or prepare artwork',async()=>{
  const f=await setup(),before=JSON.stringify(f.state),metrics=f.rocks.metrics();
  const result=f.survey.snapshot(f.state);assert.ok(result.ok);assert.equal(result.range,2500);assert.equal(result.contacts.length,0);assert.equal(result.minerals.length,0);
  assert.equal(JSON.stringify(f.state),before);assert.equal(f.rocks.metrics().builtSystems,metrics.builtSystems);assert.equal(f.rocks.metrics().images,0);
});
test('a scan uses ship coordinates and the existing local index, retains slot zero, and gives only in-range contacts',async()=>{
  const f=await setup(),rock=f.rocks.find(0);Object.assign(f.state,{x:rock.x,y:rock.y,system:1});
  const before=copy(f.state),fields=f.rocks.metrics().builtSystems;
  const result=f.survey.scan(f.state),snapshot=f.survey.snapshot(f.state);
  assert.ok(result.ok&&result.detected>0);assert.ok(snapshot.contacts.some(row=>row.id===0));
  assert.ok(snapshot.contacts.every(row=>row.distance<=2500&&row.type==='unknown'&&row.name==='Unknown asteroid'));
  assert.equal(snapshot.minerals.length,0);assert.equal(f.rocks.metrics().images,0);assert.equal(f.rocks.metrics().builtSystems,fields);
  const {asteroidSurvey,...after}=copy(f.state);assert.deepEqual(after,before,'Scanning may only write survey observations');
  const readBefore=JSON.stringify(f.state);f.survey.snapshot(f.state);assert.equal(JSON.stringify(f.state),readBefore);
  assert.ok(snapshot.contacts.every((row,i,rows)=>!i||row.distance>=rows[i-1].distance));
});
test('unknown scans cannot discover ore; completing a player sample reclassifies saved observations',async()=>{
  const f=await setup(),rock=f.rocks.forSystem(43).find(row=>row.oreType==='dilithium');
  Object.assign(f.state,{system:43,x:rock.x,y:rock.y});assert.ok(f.survey.scan(f.state).ok);
  assert.ok(f.survey.snapshot(f.state).contacts.every(row=>row.type==='unknown'));
  f.window.nativeShipEquipment.grant(f.state,'mining-laser-focused',{location:'slot',slot:0});
  assert.ok(f.window.nativeAsteroidCombat.completeMining(f.state,rock,null,{player:true}).ok);
  const result=f.survey.snapshot(f.state);assert.equal(result.contacts.find(row=>row.id===rock.slotId).depleted,true);
  assert.deepEqual(copy(result.minerals.map(row=>row.type)),['dilithium']);
  const another=result.contacts.find(row=>row.id!==rock.slotId&&f.rocks.find(row.id).oreType==='dilithium');assert.equal(another.name,'Dilithium asteroid');
});
test('depletion, claims and moving local rock poses reflect their existing owners without mutating survey history',async()=>{
  const f=await setup(),rock=f.rocks.find(0);Object.assign(f.state,{x:rock.x,y:rock.y});f.survey.scan(f.state);
  f.window.nativeCivilianTraffic={...f.window.nativeCivilianTraffic,isMiningRock:(_state,id)=>id===rock.slotId};
  assert.equal(f.survey.snapshot(f.state).contacts.find(row=>row.id===0).status,'Being mined');
  f.rocks.relocate(rock,{x:rock.x+75,y:rock.y,angle:rock.angle});const before=JSON.stringify(f.state);
  assert.equal(f.survey.snapshot(f.state).contacts.find(row=>row.id===0).distance,75);assert.equal(JSON.stringify(f.state),before);
  f.state.destroyedAsteroids=[0];assert.equal(f.survey.track(f.state,0).ok,false);assert.equal(f.survey.snapshot(f.state).contacts.find(row=>row.id===0).status,'Depleted');
});
test('saved contacts keep last known distant coordinates without generating those systems',async()=>{
  let f=await setup(),rock=f.rocks.forSystem(43)[0];Object.assign(f.state,{system:43,x:rock.x,y:rock.y});f.survey.scan(f.state);
  const saved=copy(f.state);saved.system=1;saved.x=0;saved.y=0;f=await setup(saved);
  const before=JSON.stringify(f.state),fields=f.rocks.metrics().builtSystems;
  const contact=f.survey.snapshot(f.state).contacts.find(row=>row.id===rock.slotId);
  assert.equal(contact.status,'Last known position');assert.equal(f.rocks.metrics().builtSystems,fields);assert.equal(JSON.stringify(f.state),before);
  assert.ok(f.survey.track(f.state,contact.id).ok);const guide=f.window.nativeManualFlight.guidance(f.state);
  assert.equal(guide.kind,'asteroid');assert.equal(guide.name,'Unknown asteroid');assert.ok(guide.distance>2500);
  assert.equal(f.rocks.metrics().builtSystems,fields);assert.ok(f.survey.track(f.state,null).ok);assert.equal(f.survey.guidance(f.state),null);
});
test('tracking must reference a scanned live asteroid and cannot mine, collect or teleport',async()=>{
  const f=await setup();assert.equal(f.survey.track(f.state,999).ok,false);f.survey.scan(f.state);
  const row=f.survey.snapshot(f.state).contacts[0],before=copy(f.state);assert.ok(f.survey.track(f.state,row.id).ok);
  assert.equal(f.survey.guidance(f.state).id,row.id);assert.equal(f.state.x,before.x);assert.equal(f.state.y,before.y);
  const after=copy(f.state);after.asteroidSurvey.target=before.asteroidSurvey.target;assert.deepEqual(after,before);
  f.state.minedAsteroids=[row.id];assert.equal(f.survey.guidance(f.state),null);
});
test('normal and Dev storage retain separate surveys and new games start without observations',async()=>{
  const f=await setup();f.survey.scan(f.state);const normal=copy(f.state),dev={...copy(f.state),devMode:true};delete dev.asteroidSurvey;
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/save-storage.js'),'utf8'),f.context);
  const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
  assert.ok(f.window.nativeSaveStorage.write(normal,storage).ok);assert.ok(f.window.nativeSaveStorage.write(dev,storage).ok);
  assert.ok(f.survey.snapshot(f.window.nativeSaveStorage.read('normal',storage)).contacts.length>0);
  assert.equal(f.survey.snapshot(f.window.nativeSaveStorage.read('dev',storage)).contacts.length,0);
  const fresh=await setup();assert.equal(fresh.survey.snapshot(fresh.state).contacts.length,0);
});
test('interstellar scan and tracking keep one physical asteroid across coordinate frame changes',async()=>{
  const f=await setup(),site=f.window.nativeTravelCorridors.sites(1)[0];assert.ok(site);
  Object.assign(f.state,{system:1,x:site.x,y:site.y});assert.ok(f.survey.scan(f.state).ok);
  const row=f.survey.snapshot(f.state).contacts.find(row=>row.id>=1_000_000_000);assert.ok(row);
  assert.ok(f.survey.track(f.state,row.id).ok);const before=f.survey.guidance(f.state),position=f.window.nativeManualFlight.position(f.state),anchor=f.window.nativeManualFlight.anchor(4);
  Object.assign(f.state,{system:4,x:position.x-anchor.x,y:position.y-anchor.y});
  const after=f.survey.guidance(f.state);assert.equal(after.id,before.id);assert.ok(Math.abs(after.dx-before.dx)<1e-8&&Math.abs(after.dy-before.dy)<1e-8);
  assert.ok(f.survey.scan(f.state).ok);const contacts=f.survey.snapshot(f.state).contacts;
  assert.equal(contacts.filter(contact=>contact.id===row.id).length,1);assert.equal(f.rocks.metrics().images,0);
});
