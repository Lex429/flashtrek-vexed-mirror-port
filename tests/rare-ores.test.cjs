const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const lasers=['mining-laser','mining-laser-focused','mining-laser-industrial','mining-laser-plasma','mining-laser-quantum'];
const rare=['iridium','void-crystal','aetherium','stellarium'];
const hardness={benamite:1.5,iridium:2,'void-crystal':3,aetherium:5,stellarium:8};
async function setup(saved){const f=await fixture({saved,regional:true,full:false,economic:false});f.ship.phase='disabled';f.ship.nextActionAt=null;return {...f,api:f.window.nativeAsteroidCombat,rocks:f.window.nativeSolAsteroids,geology:f.window.nativeRegionalMinerals};}
function fit(f,tier,holder=f.state){assert.ok(f.window.nativeShipEquipment.grant(f.state,lasers[tier-1],{holder,location:'slot',slot:0}).ok);}
function aim(f,type){const rock=f.rocks.forSystem(34).find(r=>r.oreType===type);assert.ok(rock,type);Object.assign(f.state,{system:34,x:rock.x-100,y:rock.y,landed:false});f.api.select(rock);return rock;}
function tick(f,dt){f.window.nativeSimulation.advance(f.state,dt);f.api.advance(f.state,dt);}

test('all historical regional rocks remain byte-for-byte identical while rare deposits append stable reserved IDs',async()=>{
 const f=await setup(),baseline=JSON.parse(fs.readFileSync('tests/fixtures/system-geology-v1.json','utf8')),ids=new Set();
 for(const [id,hash] of Object.entries(baseline)){
  const old=f.rocks.forSystem(+id).filter(r=>!r.rareDepositVersion).map(r=>r.slotId<262?(({width,height,...row})=>row)(r):r);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(old)).digest('hex'),hash);
 }
 for(const system of f.window.VexedMirrorWorld.systems){
  const field=f.rocks.forSystem(system.id),deposits=field.filter(r=>r.rareDepositVersion);
  for(const rock of deposits){assert.ok(rock.slotId%100000>=92000&&rock.slotId%100000<92400);assert.ok(!ids.has(rock.slotId));ids.add(rock.slotId);assert.equal(f.rocks.find(rock.slotId),rock);assert.equal(f.rocks.frame(rock,rock.maxHull),rock.file);}
  for(const type of rare)assert.equal(deposits.filter(r=>r.oreType===type).length,f.geology.profile(system.id).rareDeposits[type]||0);
 }
 assert.ok(ids.size>100);assert.equal(f.rocks.forSystem(1).filter(r=>['aetherium','stellarium'].includes(r.oreType)).length,0);
 assert.ok(f.rocks.forSystem(34).some(r=>r.oreType==='stellarium'));assert.equal(f.rocks.metrics().images,0);
 const rock=aim(f,'stellarium');f.state.minedAsteroids=[rock.slotId];f.state.asteroidOreDrops={[rock.slotId]:3};
 const loaded=await setup(copy(f.state));assert.equal(loaded.rocks.find(rock.slotId).file,rock.file);assert.equal(loaded.state.asteroidOreDrops[rock.slotId],3);
});

test('every laser rejects harder ore without changing it, while its tier and all higher tiers can mine each mineral',async()=>{
 for(let tier=1;tier<=5;tier++)for(const type of ['deuranium','trellium','tritanium','dilithium','gallicite','benamite',...rare]){
  const f=await setup(),rock=aim(f,type);fit(f,tier);f.api.initializeKnowledge(f.state);
  const required=f.geology.requirement(type),before=copy(f.state),result=f.api.mine(f.state,f.state);
  assert.equal(result.ok,tier>=required.tier,`${lasers[tier-1]} vs ${type}`);
  if(tier<required.tier){assert.match(result.error,new RegExp(required.laser));assert.equal(f.state.miningOperation,undefined);assert.deepEqual(copy(f.state),before);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');continue;}
  assert.equal(f.state.miningOperation.tierRules,1);assert.equal(f.state.miningOperation.version,4);
  tick(f,7.15*(hardness[type]||1)/f.window.nativeShipEquipment.miningProfile(f.state).speed+.01);assert.equal(f.state.asteroidOreDrops[rock.slotId],15);
  assert.ok(f.state.asteroidKnowledge.knownTypes.includes(type));assert.equal(f.api.completeMining(f.state,rock).ok,false);
 }
});

test('unknown labels reveal the required laser only, and weapon destruction cannot bypass extraction tiers',async()=>{
 const f=await setup();fit(f,1);f.api.initializeKnowledge(f.state);
 for(const type of rare){const rock=aim(f,type),before=JSON.stringify(f.state);assert.equal(f.api.targetLabel(rock,f.state),'Unknown asteroid');assert.equal(f.api.targetKind(rock),'ASTEROID T'+f.geology.requirement(type).tier);assert.equal(JSON.stringify(f.state),before);assert.ok(f.api.weaponHit(f.state,rock.slotId,99999).destroyed);assert.equal(f.state.asteroidOreDrops?.[rock.slotId],undefined);assert.ok(!f.state.asteroidKnowledge.knownTypes.includes(type));}
 assert.equal(f.rocks.metrics().images,0);
});

test('old saved cuts finish with their original tool, but starting the next cut uses the new ore requirement',async()=>{
 let f=await setup(),rock=aim(f,'dilithium');fit(f,1);
 f.state.miningOperation={version:2,rockId:rock.slotId,source:{x:f.state.x,y:f.state.y},born:0,system:34,finished:false,tool:f.window.nativeShipEquipment.miningProfile(f.state)};
 f=await setup(copy(f.state));tick(f,7.2);assert.equal(f.state.asteroidOreDrops[rock.slotId],15);tick(f,1.4);
 const next=f.rocks.forSystem(34).find(r=>r.oreType==='dilithium'&&r.slotId!==rock.slotId);f.state.x=next.x-100;f.state.y=next.y;f.api.select(next);assert.equal(f.api.mine(f.state,f.state).ok,false);
});

test('Mining Transport collects rare ore once with its proper cargo type, and planet sales conserve money and stock',async()=>{
 const f=await setup(),s=f.state;vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/mining-transport.js','utf8'),f.context);const transport=f.window.nativeMiningTransport;
 transport.install(s);transport.setEnabled(s,true);fit(f,5);s.latinum=0;s.minerals={};
 for(const type of rare){const rock=aim(f,type);assert.ok(f.api.mine(s,s).ok);tick(f,7.15*hardness[type]/4+.01);assert.equal(transport.advance(s,.1).count,4);assert.equal(s.minerals[type],4);assert.equal(s.asteroidOreDrops[rock.slotId],0);tick(f,1.35*hardness[type]/4+.02);assert.equal(transport.advance(s,.1),null);}
 assert.equal(f.window.nativeShipEquipment.cargoUsed(s),16);
 s.system=1;const m=f.lives.market(s,1,3);
 for(const type of rare){const quote=f.lives.mineralQuote(s,type,3),credits=s.latinum+m.credits,stock=m.stock[0],wallet=s.latinum;
  assert.ok(quote.unit>=270);assert.ok(f.lives.sellMineral(s,type,3).ok);assert.equal(s.minerals[type],3);assert.equal(m.stock[0],stock+1);assert.equal(s.latinum-wallet,quote.unit);assert.equal(s.latinum+m.credits,credits);
 }
 const quote=f.lives.mineralQuote(s,'stellarium',3);assert.equal(quote.unit,2500);
 m.fundsReserved=m.credits;const before=JSON.stringify(s);assert.equal(f.lives.sellMineral(s,'stellarium',3).ok,false);assert.equal(JSON.stringify(s),before);
 const loaded=await setup(copy(s));assert.deepEqual(copy(loaded.state.minerals),copy(s.minerals));
});

test('all eight generated assets are real transparent PNGs with matching source hashes and catalogue dimensions',()=>{
 const root='html-games/flashtrek-broken-mirror/showcase-assets/',manifest=JSON.parse(fs.readFileSync(root+'rare-ores/provenance.json','utf8')),catalog=JSON.parse(fs.readFileSync(root+'asteroids.json','utf8'));
 assert.equal(manifest.assets.length,8);
 for(const asset of manifest.assets){const png=fs.readFileSync(root+asset.file);assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png[25],6);assert.equal(crypto.createHash('sha256').update(png).digest('hex'),asset.sha256);assert.equal(png.readUInt32BE(16),asset.width);assert.equal(png.readUInt32BE(20),asset.height);const row=catalog.find(r=>r.file===asset.file);if(row){assert.equal(row.width,asset.width);assert.equal(row.height,asset.height);}}
});

test('ordinary NPC miners reject rare claims; an Industrial-fitted existing crew can mine Iridium through save/reload',async()=>{
 let f=await fixture({regional:true,full:false,economic:false}),s=f.state,e=f.ship,w=f.window;
 const field=w.nativeSolAsteroids.forSystem(1),rock=field.find(r=>r.oreType==='iridium');s.system=47;s.asteroidKnowledge={version:1,knownTypes:[]};s.minedAsteroids=field.filter(r=>r!==rock).map(r=>r.slotId);
 Object.assign(e,{role:'mining',regionalResident:true,system:1,operatingBase:1,x:rock.x-100,y:rock.y});
 f.lives.resumeWork(s,e,'test tier requirement');for(let i=0;i<10;i++)f.step(.2);assert.notEqual(e.task?.kind,'mining');assert.equal(s.asteroidOreDrops?.[rock.slotId],undefined);
 w.nativeShipEquipment.grant(s,'mining-laser-industrial',{holder:e,location:'slot',slot:0});
 for(const m of Object.values(f.lives.initialize(s).markets))m.stock[0]=0;
 f.lives.resumeWork(s,e,'proper Industrial cutter');for(let i=0;i<8000&&e.phase!=='mining';i++)f.step(.1);assert.equal(e.phase,'mining');assert.equal(e.task.requirements.oreType,'iridium');assert.equal(e.miningTierVersion,1);
 const started=e.miningStartedAt;f.step(.3);f=await fixture({saved:copy(s),regional:true,full:false,economic:false});s=f.state;e=f.ship;
 for(let i=0;i<100&&!s.minedAsteroids.includes(rock.slotId);i++)f.step(.1);
 assert.ok(s.minedAsteroids.includes(rock.slotId));assert.equal(s.asteroidOreDrops[rock.slotId],15);assert.ok(Math.abs(e.task.cutAt-started-7.15)<1e-7);assert.ok(!s.asteroidKnowledge.knownTypes.includes('iridium'));
});
