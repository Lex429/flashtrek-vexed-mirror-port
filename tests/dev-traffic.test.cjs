const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const code=fs.readFileSync('html-games/broken-mirror-port/dev-traffic.js','utf8');
function policy(port='7790',search='',hostname='127.0.0.1'){const window={location:{hostname,port,search}};vm.runInNewContext(code,{window,URLSearchParams});return window.nativeDevTraffic;}
test('local Dev defaults to normal traffic; isolation requires an explicit URL option',()=>{
 assert.equal(policy().active({devMode:true}),false);assert.equal(policy().limited({devMode:true}),false);assert.equal(policy().active({devMode:false}),false);
 assert.equal(policy().allowsCategory({devMode:true},'civilian'),true);assert.equal(policy().allowsCategory({devMode:true},'tug'),true);
 assert.equal(policy().excludes({devMode:true},{shipType:47},'civilian'),false);
 assert.equal(policy('7790','','example.com').active({devMode:true}),false);
 assert.equal(policy('7790','','localhost').active({devMode:true}),false);
 assert.equal(policy('7790','','[::1]').active({devMode:true}),false);
 assert.equal(policy('7790','?devTraffic=reduced').limited({devMode:true}),true);
 assert.equal(policy('7790','?devTraffic=reduced').active({devMode:false}),false);
 assert.equal(policy('7791','?devTraffic=off').active({devMode:true}),false);assert.equal(policy('7790','?devTraffic=on').active({devMode:true}),false);
 const api=policy('7790','?devTraffic=off'),s={devMode:true,shipType:7};assert.equal(api.active(s),true);assert.equal(api.excludes(s,s,'player'),false);
 assert.equal(api.excludes(s,{shipType:47},'civilian'),true);assert.equal(api.excludes(s,{shipType:10},'tug'),true);
 assert.equal(api.excludes(s,{slotId:42,size:20},'asteroid'),false);
 assert.equal(api.excludes(s,{id:'dot:player:1',carrier:{category:'player'}},'repair-drone'),false);
 assert.equal(api.excludes(s,{id:'dot:civilian:1',carrier:{category:'civilian'}},'repair-drone'),true);
});

test('default Dev retains regular ships, physical queries and NPC weapons across save reload',async()=>{
 const f=await fixture({full:true,economic:false}),w=f.window,s=f.state;
 const before=w.nativeShipSystems.collectShips(s).map(d=>({id:d.id,category:d.category}));
 assert.ok(before.some(d=>d.category==='civilian'));assert.ok(before.some(d=>d.category==='tug'));
 w.location={hostname:'127.0.0.1',port:'7790',search:''};f.context.URLSearchParams=URLSearchParams;vm.runInContext(code,f.context);s.devMode=true;
 const saved=JSON.stringify(s),api=w.nativeDevTraffic;
 for(const state of [s,JSON.parse(saved)]){
  assert.equal(JSON.stringify(w.nativeShipSystems.collectShips(state).map(d=>({id:d.id,category:d.category}))),JSON.stringify(before));
  assert.ok(w.nativeCivilianTraffic.localShips(state).length>0);
  assert.ok(w.nativeShipSystems.resolve(state,f.ship.id));assert.equal(api.allowsSource(state,f.ship.id),true);
 }
 assert.equal(JSON.stringify(s),saved);
});

test('reduced Dev keeps only two saved escorts and their drones eligible for shared simulation',async()=>{
 const f=await fixture({full:true,economic:false}),w=f.window,s=f.state;
 w.location={hostname:'127.0.0.1',port:'7790',search:'?devTraffic=reduced'};f.context.URLSearchParams=URLSearchParams;vm.runInContext(code,f.context);s.devMode=true;
 const ships=s.civilianTraffic.ships.filter(h=>h.system===1&&!['warp','arriving','destroyed'].includes(h.phase));assert.ok(ships.length>=3);
 s.devFleet={version:1,ships:ships.map(h=>h.id)};
 const before=JSON.stringify({ships:s.civilianTraffic.ships,tugs:s.solEconomy.freighters});
 const api=w.nativeDevTraffic;
 for(const [i,h]of ships.entries()){
  assert.equal(api.excludes(s,h,'civilian'),i>=2);assert.equal(api.allowsSource(s,h.id),i<2);
  assert.equal(api.excludes(s,{id:`dot:civilian:${h.id}:1`,carrier:{category:'civilian',id:h.id}},'repair-drone'),i>=2);
  assert.equal(api.excludes(s,{id:`prometheus:npc:${h.id}:top`,shipType:451,carrier:{category:'civilian',id:h.id}},'prometheus'),i>=2);
 }
 w.nativePrometheus={isSource:id=>id==='prometheus:top'};
 w.nativeNpcPrometheus={sourceOwner:id=>id==='prometheus:npc:test:top'?ships[0].id:null};
 assert.equal(api.allowsSource(s,'prometheus:top'),true);assert.equal(api.allowsSource(s,'prometheus:npc:test:top'),true);
 assert.equal(api.excludes(s,{id:'prometheus:top',shipType:451,carrier:{category:'player',id:'player'}},'prometheus'),false);
 delete w.nativeNpcPrometheus;delete w.nativePrometheus;
 const visible=w.nativeShipSystems.collectShips(s).filter(h=>h.category==='civilian');assert.equal(visible.length,2);
 assert.equal(w.nativeCivilianTraffic.localShips(s).length,2);assert.equal(w.nativeShipSystems.resolve(s,ships[2].id),null);
 assert.equal(w.nativeShipDetail.isDetailed(s,ships[2],{category:'civilian'}),false);
 assert.equal(JSON.stringify({ships:s.civilianTraffic.ships,tugs:s.solEconomy.freighters}),before);
 const restored=JSON.parse(JSON.stringify(s));assert.equal(w.nativeShipSystems.collectShips(restored).filter(h=>h.category==='civilian').length,2);
});
test('Dev isolation removes NPCs from shared physical queries, targets and detail without changing fleet saves',async()=>{
 const f=await fixture({full:false,economic:false}),w=f.window,s=f.state;
 assert.ok(w.nativeShipSystems.collectShips(s).some(d=>d.category==='civilian'));
 w.location={hostname:'127.0.0.1',port:'7790',search:'?devTraffic=off'};f.context.URLSearchParams=URLSearchParams;vm.runInContext(code,f.context);s.devMode=true;
 const before=JSON.stringify({ships:s.civilianTraffic.ships,tugs:s.solEconomy.freighters});
 assert.ok(w.nativeShipSystems.collectShips(s).every(d=>d.category==='player'));
 assert.equal(w.nativeCivilianTraffic.localShips(s).length,0);assert.equal(w.nativeShipSystems.resolve(s,f.ship.id),null);
 assert.equal(w.nativeShipDetail.isDetailed(s,f.ship,{category:'civilian'}),false);assert.equal(w.nativeShipDetail.contains(s,f.ship,1),false);
 assert.ok(w.nativeShipSystems.inspectAll(s).every(d=>d.category==='player'));
 assert.equal(JSON.stringify({ships:s.civilianTraffic.ships,tugs:s.solEconomy.freighters}),before);
 const restored=JSON.parse(JSON.stringify(s));assert.ok(w.nativeShipSystems.collectShips(restored).every(d=>d.category==='player'));
 s.devMode=false;assert.ok(w.nativeShipSystems.collectShips(s).some(d=>d.category==='civilian'));
});
test('NPC weapons and resumed NPC projectiles cannot interfere with the local Dev test',async()=>{
 const f=await fixture({full:false,economic:false}),w=f.window,s=f.state;
 w.location={hostname:'127.0.0.1',port:'7790',search:'?devTraffic=off'};f.context.URLSearchParams=URLSearchParams;vm.runInContext(code,f.context);s.devMode=true;
 const shooter=w.nativeShipDefinitions.describe(s,f.ship,{category:'civilian'});
 const fired=w.nativeCombatShots.fireFor({state:s,shooter,target:w.nativeShipDefinitions.describe(s)});assert.equal(fired.reason,'quiet-dev');
 const combat=w.nativeCombatShots.migrate(s);combat.events.push({id:'old-npc-shot',sourceId:f.ship.id,system:1,kind:'beam',alive:true,projectile:true});
 const before={hull:s.hull,shields:s.shields};w.nativeSimulation.advance(s,1/60);w.nativeCombatShots.advance(s,1/60);
 assert.equal(combat.events.length,0);assert.deepEqual({hull:s.hull,shields:s.shields},before);
});
