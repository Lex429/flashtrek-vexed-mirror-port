const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const policy=fs.readFileSync('html-games/broken-mirror-port/civilian-population.js','utf8');
const oldPolicy=fs.readFileSync('tests/fixtures/civilian-population-v1.js','utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
const options={regional:true,access:true,repairs:true,population:true,economic:false};
async function legacy(){return fixture({...options,populationSource:oldPolicy});}
function current(f){vm.runInContext(policy,f.context);f.window.nativeCivilianTraffic.initialize(f.state);return f.window.nativeCivilianPopulation;}
const crews=s=>[...s.civilianTraffic.ships,...(s.civilianTraffic.retiredShips||[])];
const belongings=s=>JSON.stringify(crews(s).map(h=>({id:h.id,credits:h.credits,cargo:h.cargo,ore:h.oreHold,supplies:h.repairDeuranium,equipment:h.shipEquipment})).sort((a,b)=>a.id-b.id));
const markets=f=>JSON.stringify(Object.entries(f.lives.initialize(f.state).markets).map(([id,m])=>({id,credits:m.credits,stock:m.stock})));

test('the production population is reduced by exactly 30% with medical coverage at every inhabited base',async()=>{
 const f=await fixture(options),s=f.state,p=f.window.nativeCivilianPopulation;
 assert.equal(p.total,1200*.7);assert.equal(p.medicalTotal,100*.7);assert.equal(s.civilianTraffic.ships.length,840);
 assert.equal(s.civilianTraffic.ships.filter(h=>h.shipType===58).length,70);
 for(const row of p.plan(s))assert.ok(row.medical>=1);
 assert.equal(s.solEconomy.freighters.length,9);
 assert.equal(p.reconcile(s).retired,0);assert.equal(s.civilianTraffic.retiredShips,undefined);
});

test('a played 1200-crew save retires 360 crews while retaining every wallet, cargo hold and owned item',async()=>{
 const f=await legacy(),s=f.state;assert.equal(s.civilianTraffic.ships.length,1200);
 const ids=crews(s).map(h=>h.id).sort((a,b)=>a-b),before=belongings(s),stock=markets(f),capital=s.civilianTraffic.population.ledger.initialCapital;
 const p=current(f),result=p.reconcile(s);
 assert.equal(result.retired,360);assert.equal(s.civilianTraffic.ships.length,840);assert.equal(s.civilianTraffic.retiredShips.length,360);
 assert.equal(s.civilianTraffic.ships.filter(h=>h.shipType===58).length,70);
 assert.deepEqual(crews(s).map(h=>h.id).sort((a,b)=>a-b),ids);assert.equal(belongings(s),before);assert.equal(markets(f),stock);
 assert.equal(s.civilianTraffic.population.ledger.initialCapital,capital);assert.equal(s.civilianTraffic.population.reductionPending,false);
 for(const h of s.civilianTraffic.retiredShips){assert.equal(h.phase,'retired');assert.equal(h.nextActionAt,null);assert.equal(f.lives.find(s,h.id),null);}
 for(const row of p.plan(s))assert.ok(s.civilianTraffic.ships.some(h=>h.shipType===58&&h.medicalRegion===row.system));
 const retired=JSON.stringify(s.civilianTraffic.retiredShips),saved=copy(s),r=await fixture({...options,saved});
 assert.equal(r.window.nativeCivilianPopulation.reconcile(r.state).retired,0);
 assert.equal(JSON.stringify(r.state.civilianTraffic.retiredShips),retired);assert.equal(belongings(r.state),before);
 assert.equal(r.window.nativeCivilianPopulation.nextId(r.state),1200);
 for(let i=0;i<60;i++)r.step(.25);
 assert.equal(JSON.stringify(r.state.civilianTraffic.retiredShips),retired);assert.equal(r.state.civilianTraffic.ships.length,840);
});

test('retirement cancels funded agreements through the life owner and retains already purchased goods',async()=>{
 const f=await legacy(),s=f.state,w=f.window,a=f.lives.find(s,2),b=f.lives.find(s,3);
 assert.equal(f.lives.startDelivery(s,a.id,{fromSystem:1,fromPort:3,toSystem:4,good:5,tons:4}).ok,true);
 f.lives.interrupt(s,b,'Retirement fixture');
 const m=f.lives.market(s,1,3),bought=f.lives.exchange(s,m,b,{good:5,tons:4,payment:64,buy:true,capacity:100});assert.equal(bought.ok,true);
 const before=belongings(s),stock=markets(f),ids=[a.id,b.id];
 assert.equal(f.lives.retire(s,ids,'Retirement fixture').retired,2);
 assert.equal(belongings(s),before);assert.equal(markets(f),stock);assert.equal(b.cargo.tons,4);assert.equal(a.task.status,'failed');
 assert.ok(!Object.values(s.civilianTraffic.life.reservations).some(r=>ids.includes(r.owner)));
 for(const market of Object.values(s.civilianTraffic.life.markets))assert.ok(market.fundsReserved<=market.credits+1e-6);
 assert.equal(w.nativeShipSystems.collectShips(s).some(h=>h.category==='civilian'&&ids.includes(h.entity?.id)),false);
});

test('player fleets and active repairs survive the reduction and protected medics retire only after becoming free',async()=>{
 const f=await legacy(),s=f.state,w=f.window,owned=f.lives.find(s,2);
 owned.playerOwned=true;owned.constructionOrder=123;owned.fleetOrder={mode:'hold'};
 const target=f.lives.find(s,3);f.lives.interrupt(s,target,'disabled');target.hull=10;target.repairDeuranium=20;
 const ref=w.nativeShipRepairs.ref('civilian',target),mission=w.nativeShipRepairs.launch(s,ref,ref);assert.ok(mission);
 const before=JSON.stringify(owned),medics=s.civilianTraffic.ships.filter(h=>h.shipType===58);
 for(const h of medics)h.phase='disabled';
 const p=current(f);p.reconcile(s);
 assert.equal(JSON.stringify(owned),before);assert.equal(s.civilianTraffic.ships.filter(h=>h.shipType===58).length,100);
 assert.equal(f.lives.find(s,target.id),target);assert.equal(mission.status,'active');
 assert.equal(s.civilianTraffic.population.reductionPending,true);
 for(const h of medics)h.phase='docked';
 w.nativeSimulation.advance(s,5);f.lives.advance(s,.25);
 assert.equal(s.civilianTraffic.ships.filter(h=>!h.playerOwned).length,840);assert.equal(s.civilianTraffic.ships.filter(h=>h.shipType===58).length,70);
 assert.equal(owned.playerOwned,true);assert.equal(owned.constructionOrder,123);assert.equal(s.civilianTraffic.population.reductionPending,false);
});
